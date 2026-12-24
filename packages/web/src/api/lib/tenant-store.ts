import {reviewDeadlinePassed,tenantReviewDueAt} from "./tenant-review-deadline";
import { createHash, randomBytes } from "node:crypto";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { newId } from "./ids";
import { tenantLinkUrl } from "./links";
import { cleanTenantImage } from "./tenant-image";
import { db } from "../database";
import { auditLog, reports, signatures, tenantReports, tenantAssets, tenantRateLimits } from "../database/schema";
import { deleteObject, getObjectBytes, presignGet, putObject, s3 } from "./s3";
import {
  TENANT_DECLARATION,
  tenantCreateSchema,
  tenantResponseSchema,
  tenantTokenSchema,
  type TenantCreate,
  type TenantResponse,
  type TenantSnapshot,
} from "./tenant-contract";

const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const emptyResponse: TenantResponse = {
  name: "",
  comments: [],
  photos: [],
  signatureAssetId: null,
};
const activeDeadline=()=>or(isNull(tenantReports.reviewDueAt),gt(tenantReports.reviewDueAt,sql`clock_timestamp() at time zone 'UTC'`));
const MAX_FILE = 8 * 1024 * 1024;
const limitCounters = new Map<string, number>();

export async function tenantLimit(headers: Headers, action: string, max: number, token?: string) {
  // Never rely on caller-provided X-Forwarded-For to grant extra capacity.
  // A global bucket bounds anonymous ingestion; token buckets isolate reviews.
  const hour = Math.floor(Date.now() / 3600000);
  const identity = token ? digest(token) : "anonymous-global";
  const key = `${action}:${identity}:${hour}`;
  const [rate] = await db
    .insert(tenantRateLimits)
    .values({ key, hits: 1, expiresAt: new Date((hour + 2) * 3600000) })
    .onConflictDoUpdate({
      target: tenantRateLimits.key,
      set: { hits: sql`${tenantRateLimits.hits} + 1` },
    })
    .returning();
  if (rate.hits > max)
    throw new ORPCError("TOO_MANY_REQUESTS", {
      message: "Too many requests. Please try again later.",
    });
  // Small in-memory counter only determines when expired persistent rows are swept.
  const count = (limitCounters.get(action) ?? 0) + 1;
  limitCounters.set(action, count);
  if (count % 100 === 0)
    await db.delete(tenantRateLimits).where(lt(tenantRateLimits.expiresAt, new Date()));
  void headers;
}

export function serialiseSnapshot(input: TenantCreate) {
  const parsed = tenantCreateSchema.parse(input);
  const snapshot = JSON.stringify(parsed.report);
  if (Buffer.byteLength(snapshot) > 2 * 1024 * 1024)
    throw new ORPCError("BAD_REQUEST", { message: "Report exceeds 2 MB JSON limit." });
  return snapshot;
}

export async function createTenantReport(input: TenantCreate, sourceReportId?: string, writer: Pick<typeof db, "insert"> = db) {
  const snapshot = serialiseSnapshot(input);
  const token = randomBytes(32).toString("base64url");
  const dueAt = sourceReportId ? tenantReviewDueAt() : null;
  await writer.insert(tenantReports).values({
    id: randomBytes(16).toString("hex"),
    tokenHash: digest(token),
    sourceReportId,
    snapshot,
    snapshotHash: digest(snapshot),
    response: JSON.stringify(emptyResponse),
    sentTo: null,
    sentAt: null,
    reviewDueAt: dueAt,
  });
  return { token, url: tenantLinkUrl(token), dueAt: dueAt?.toISOString() ?? null };
}

// Test links are deliberately detached from the real report. They cannot be
// submitted, upload evidence, record a real receipt or expose a final signed PDF.
const TEST_PREVIEW_MARKER = "IN360VIEW_TEST_PREVIEW_ONLY";
function isTestPreview(share: Pick<typeof tenantReports.$inferSelect,"id"|"sourceReportId"|"declaration">) {
  return share.sourceReportId === null && share.id.startsWith("test_") && share.declaration === TEST_PREVIEW_MARKER;
}
export async function createTenantTestPreview(input: TenantCreate, recipient: string) {
  const snapshot = serialiseSnapshot(input);
  const token = randomBytes(32).toString("base64url");
  const dueAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await db.transaction(async tx => {
    // Purge only expired dedicated previews. Their tokens can never upload or sign.
    const expiry=and(isNull(tenantReports.sourceReportId),
      eq(tenantReports.declaration,TEST_PREVIEW_MARKER),sql`left(${tenantReports.id},5) = 'test_'`,
      lt(tenantReports.reviewDueAt,new Date()));
    await tx.delete(auditLog).where(and(eq(auditLog.entityType,"tenant_test_receipt"),
      sql`${auditLog.entityId} in (select ${tenantReports.id} from ${tenantReports} where ${expiry})`));
    await tx.delete(tenantReports).where(expiry);
    await tx.insert(tenantReports).values({
      id:"test_"+randomBytes(16).toString("hex"),tokenHash:digest(token),sourceReportId:null,
      snapshot,snapshotHash:digest(snapshot),response:JSON.stringify(emptyResponse),
      declaration:TEST_PREVIEW_MARKER,sentTo:recipient,reviewDueAt:dueAt,
    });
  });
  return {token,url:tenantLinkUrl(token),dueAt:dueAt.toISOString()};
}

export type ReviewReader = Pick<typeof db, "select">;
export const latestShare = async (sourceReportId: string, reader: ReviewReader = db) =>
  (
    await reader
      .select()
      .from(tenantReports)
      .where(eq(tenantReports.sourceReportId, sourceReportId))
      .orderBy(desc(tenantReports.createdAt))
      .limit(1)
  )[0];

/**
 * The link for a report, made or renewed. A report has one review link: sending again gives a
 * NEW address (the old one stops working) and, while the tenant has not started, refreshes the
 * report they see with the inspector's latest changes. Once the tenant has signed it is final.
 */
export async function issueTenantLink(input: TenantCreate, sourceReportId: string, recipient?: string) {
 return db.transaction(async tx => {
  // Same lock as local signing and presence changes. Keep email I/O out of this transaction.
  const [report] = await tx.select().from(reports).where(eq(reports.id,sourceReportId)).for("update");
  if (!report || !["check_in","check_out"].includes(report.type) || report.status!=="completed" || report.lockedAt)
    throw new ORPCError("CONFLICT",{message:"Only an unlocked, completed Check-In or Check-Out can be sent for signing."});
  if (report.tenantPresent)
    throw new ORPCError("CONFLICT",{message:"The tenant was present. Use in-person signing instead."});
  const [localSignature] = await tx.select({id:signatures.id}).from(signatures)
    .where(and(eq(signatures.reportId,sourceReportId),eq(signatures.signerRole,"tenant"))).limit(1);
  if (localSignature) throw new ORPCError("CONFLICT",{message:"The tenant has already signed in person."});
  const existing = await latestShare(sourceReportId,tx);
  if (!existing) return createTenantReport(input, sourceReportId, tx);
  if (existing.submittedAt)
    throw new ORPCError("CONFLICT", {
      message: "The tenant has already signed this report. Add their response to the report instead.",
    });
  if (existing.revision>0 && recipient && existing.sentTo && recipient.trim().toLowerCase()!==existing.sentTo.trim().toLowerCase())
    throw new ORPCError("CONFLICT",{message:"This tenant has started their response. Resend to the same email address."});
  if(reviewDeadlinePassed(existing))throw new ORPCError("CONFLICT",{message:"The review period ended. Re-draft the report to send a new review."});
  const token = randomBytes(32).toString("base64url");
  const fresh = existing.revision === 0 ? serialiseSnapshot(input) : null;
  const dueAt = existing.reviewDueAt ?? tenantReviewDueAt();
  const renewed = await tx
    .update(tenantReports)
    .set({
      tokenHash: digest(token),
      ...(fresh ? { snapshot: fresh, snapshotHash: digest(fresh) } : {}),
      sentTo: existing.revision>0 ? existing.sentTo : null,
      sentAt: null,
      reviewDueAt: dueAt,
    })
    .where(and(eq(tenantReports.id, existing.id), eq(tenantReports.revision, existing.revision), isNull(tenantReports.submittedAt), activeDeadline())).returning({id:tenantReports.id});
  if(!renewed.length) throw new ORPCError("CONFLICT",{message:"The tenant response changed. Refresh before resending."});
  return { token, url: tenantLinkUrl(token), dueAt: dueAt.toISOString() };
 });
}

const invitationEntity="tenant_review_invitation";
const invitationAction="email_accepted";
/** Record provider acceptance for the exact still-current link; not inbox delivery. */
export async function recordTenantInvitationAccepted(sourceReportId: string, token: string, sentTo: string) {
  const timestamp=new Date();
  await db.transaction(async tx=>{
    const [receipt]=await tx.update(tenantReports).set({sentTo,sentAt:timestamp})
      .where(and(eq(tenantReports.sourceReportId,sourceReportId),eq(tenantReports.tokenHash,digest(token)),isNull(tenantReports.sentAt)))
      .returning({id:tenantReports.id});
    if(receipt) await tx.insert(auditLog).values({
      id:newId("aud"),entityType:invitationEntity,entityId:receipt.id,action:invitationAction,detail:timestamp.toISOString(),
    });
  });
}

/** Legacy timestamps were set before provider acceptance. Never treat them as delivery receipts. */
export async function tenantInvitationAcceptedAt(share:{id:string;sentAt:Date|null}, reader:ReviewReader=db) {
  const timestamp=share.sentAt?.toISOString();
  if(!timestamp)return null;
  const [receipt]=await reader.select({id:auditLog.id}).from(auditLog).where(and(
    eq(auditLog.entityType,invitationEntity),eq(auditLog.entityId,share.id),eq(auditLog.action,invitationAction),eq(auditLog.detail,timestamp),
  )).limit(1);
  return receipt?timestamp:null;
}

/** An explicit acknowledgement of the current private link, distinct from email delivery and signature. */
const receiptAction="recipient_acknowledged";
export async function tenantReceiptAt(share:{id:string;tokenHash:string}, reader:ReviewReader=db) {
  const [event]=await reader.select({createdAt:auditLog.createdAt}).from(auditLog).where(and(
    eq(auditLog.entityType,share.id.startsWith("test_")?"tenant_test_receipt":invitationEntity),eq(auditLog.entityId,share.id),eq(auditLog.action,receiptAction),eq(auditLog.detail,share.tokenHash),
  )).limit(1);
  return event?.createdAt.toISOString() ?? null;
}
export async function acknowledgeTenantReceipt(token:string) {
  if (!tenantTokenSchema.safeParse(token).success) throw new ORPCError("NOT_FOUND",{message:"This report link is not valid."});
  return db.transaction(async tx=>{
    const [share]=await tx.select().from(tenantReports).where(eq(tenantReports.tokenHash,digest(token))).for("update");
    if(!share)throw new ORPCError("NOT_FOUND",{message:"This report link is not valid."});
    if(isTestPreview(share)&&(!share.reviewDueAt||reviewDeadlinePassed(share)))throw new ORPCError("NOT_FOUND",{message:"This test preview has expired."});
    const previous=await tenantReceiptAt(share,tx);
    if(previous)return {receivedAt:previous};
    const [event]=await tx.insert(auditLog).values({
      id:newId("aud"),entityType:isTestPreview(share)?"tenant_test_receipt":invitationEntity,entityId:share.id,action:receiptAction,detail:share.tokenHash,
    }).returning({createdAt:auditLog.createdAt});
    return {receivedAt:event.createdAt.toISOString()};
  });
}

/** Only issue final-PDF access for this exact current private share and locked report. */
async function tenantFinalPdfRecord(share:typeof tenantReports.$inferSelect) {
  if(!share.sourceReportId || (!share.submittedAt&&!reviewDeadlinePassed(share))) return null;
  const latest=await latestShare(share.sourceReportId);
  if(latest?.id!==share.id || latest.tokenHash!==share.tokenHash)return null;
  const [report]=await db.select({lockedAt:reports.lockedAt,status:reports.status,pdfKey:reports.pdfKey}).from(reports)
    .where(eq(reports.id,share.sourceReportId)).limit(1);
  if(!report?.lockedAt||!report.pdfKey || (share.submittedAt ? report.status!=="signed" : !["completed","signed"].includes(report.status)))return null;
  const [event]=await db.select({detail:auditLog.detail}).from(auditLog).where(and(
    eq(auditLog.entityType,"tenant_review"),eq(auditLog.entityId,share.id),
    eq(auditLog.action,share.submittedAt?"finalised":"finalised_no_response"),
  )).limit(1);
  if(!event?.detail)return null;
  try{
    const final=JSON.parse(event.detail) as {key?:string;at?:string;dueAt?:string};
    if(final.key!==report.pdfKey||typeof final.at!=="string"||!Number.isFinite(Date.parse(final.at)))return null;
    if(!share.submittedAt&&final.dueAt!==share.reviewDueAt?.toISOString())return null;
    return {key:report.pdfKey,at:final.at};
  }catch{return null;}
}
export async function downloadTenantFinalPdf(token:string) {
  const share=await tenantShare(token);
  const final=await tenantFinalPdfRecord(share);
  if(!final)throw new ORPCError("NOT_FOUND",{message:"The final report is not available yet."});
  return {downloadUrl:await presignGet(final.key,300,true)};
}

/** What the tenant did with the link for a report, for the inspector (never exposes the link). */
export async function getTenantStatusForReport(sourceReportId: string) {
  const share = await latestShare(sourceReportId);
  if (!share) return { status: "none" as const };
  const base = {
    sentTo: share.sentTo,
    sentAt: share.sentAt?.toISOString() ?? null,
    invitationAcceptedAt: await tenantInvitationAcceptedAt(share),
    receiptConfirmedAt: await tenantReceiptAt(share),
    submittedAt: share.submittedAt?.toISOString() ?? null,
    dueAt: share.reviewDueAt?.toISOString() ?? null,
  };
  if (!share.submittedAt) return { status: reviewDeadlinePassed(share) ? "deadline_passed" as const : "open" as const, ...base };
  const response = JSON.parse(share.response) as TenantResponse;
  const snapshot = JSON.parse(share.snapshot) as TenantSnapshot;
  const where = new Map<string, { roomId: string; label: string }>();
  for (const room of snapshot.rooms)
    for (const item of room.items) where.set(item.id, { roomId: room.id, label: `${room.name} - ${item.name}` });
  const assets = await db
    .select()
    .from(tenantAssets)
    .where(and(eq(tenantAssets.shareId, share.id), eq(tenantAssets.ready, true)));
  const asset = new Map(assets.map((a) => [a.id, a]));
  const photos = await Promise.all(
    response.photos.map(async (p) => {
      const a = asset.get(p.assetId);
      return {
        assetId: p.assetId,
        itemId: p.itemId,
        roomId: p.itemId ? (where.get(p.itemId)?.roomId ?? null) : null,
        caption: p.caption,
        url: a ? await presignGet(a.storageKey, 900) : null,
      };
    }),
  );
  const signature = response.signatureAssetId ? asset.get(response.signatureAssetId) : null;
  return {
    status: "submitted" as const,
    ...base,
    name: response.name,
    declaration: share.declaration ?? TENANT_DECLARATION,
    comments: response.comments.map((c) => ({
      itemId: c.itemId,
      label: c.itemId ? (where.get(c.itemId)?.label ?? "") : "",
      text: c.text,
    })),
    photos,
    signatureUrl: signature ? await presignGet(signature.storageKey, 900) : null,
  };
}

export async function tenantShare(token: string, editable = false) {
  if (!tenantTokenSchema.safeParse(token).success)
    throw new ORPCError("NOT_FOUND", { message: "This report link is not valid." });
  const [row] = await db
    .select()
    .from(tenantReports)
    .where(eq(tenantReports.tokenHash, digest(token)));
  if (!row) throw new ORPCError("NOT_FOUND", { message: "This report link is not valid." });
  if (isTestPreview(row)) {
    if (!row.reviewDueAt || reviewDeadlinePassed(row)) throw new ORPCError("NOT_FOUND",{message:"This test preview has expired."});
    if (editable) throw new ORPCError("FORBIDDEN",{message:"Test responses and signatures are simulated only."});
  }
  if (editable && row.submittedAt)
    throw new ORPCError("CONFLICT", {
      message: "This response has already been submitted and is locked.",
    });
  if(editable&&reviewDeadlinePassed(row))throw new ORPCError("CONFLICT",{message:"The seven-day review period has ended. Contact your inspector if you need to raise a concern."});
  return row;
}

export async function getTenantReport(token: string) {
  const share = await tenantShare(token);
  const response = JSON.parse(share.response) as TenantResponse;
  const assets = await db
    .select()
    .from(tenantAssets)
    .where(and(eq(tenantAssets.shareId, share.id), eq(tenantAssets.ready, true)));
  const assetById = new Map(assets.map((a) => [a.id, a]));
  const photoList = await Promise.all(
    response.photos.map(async (p) => ({
      ...p,
      url: assetById.has(p.assetId)
        ? await presignGet(assetById.get(p.assetId)!.storageKey, 900)
        : null,
    })),
  );
  const signature = response.signatureAssetId ? assetById.get(response.signatureAssetId) : null;
  return {
    schemaVersion: 1 as const,
    testMode: isTestPreview(share),
    receiptConfirmedAt: await tenantReceiptAt(share),
    finalisedAt: (await tenantFinalPdfRecord(share))?.at ?? null,
    report: JSON.parse(share.snapshot) as TenantSnapshot,
    tenant: {
      ...response,
      photos: photoList,
      signature: signature
        ? { assetId: signature.id, url: await presignGet(signature.storageKey, 900) }
        : null,
      declaration: isTestPreview(share) ? TENANT_DECLARATION : share.declaration ?? TENANT_DECLARATION,
      submittedAt: share.submittedAt?.toISOString() ?? null,
    },
    revision: share.revision,
    createdAt: share.createdAt.toISOString(),
    snapshotHash: share.snapshotHash,
    dueAt: share.reviewDueAt?.toISOString() ?? null,
    status: share.submittedAt ? "submitted" as const : reviewDeadlinePassed(share) ? "deadline_passed" as const : "open" as const,
  };
}

export async function saveTenantResponse(
  token: string,
  revision: number,
  response: TenantResponse,
  submit = false,
) {
  const share = await tenantShare(token, true);
  const parsed = tenantResponseSchema.parse(response);
  const snapshot = JSON.parse(share.snapshot) as TenantSnapshot;
  const itemIds = new Set(snapshot.rooms.flatMap((r) => r.items.map((i) => i.id)));
  const roomIds = new Set(snapshot.rooms.map(r=>r.id));
  for (const c of [...parsed.comments, ...parsed.photos]) {
    if ((c.itemId && !itemIds.has(c.itemId)) || (c.roomId && !roomIds.has(c.roomId)) || (c.itemId && c.roomId))
      throw new ORPCError("BAD_REQUEST", {
        message: "Comment or photograph references an invalid room or item.",
      });
  }
  if (new Set(parsed.photos.map((p) => p.assetId)).size !== parsed.photos.length)
    throw new ORPCError("BAD_REQUEST", { message: "Duplicate photograph." });
  const assets = await db
    .select()
    .from(tenantAssets)
    .where(and(eq(tenantAssets.shareId, share.id), eq(tenantAssets.ready, true)));
  for (const p of parsed.photos) {
    if (!assets.some((a) => a.id === p.assetId && a.kind === "photo"))
      throw new ORPCError("BAD_REQUEST", {
        message: "Photograph is not verified for this report.",
      });
  }
  if (
    parsed.signatureAssetId &&
    !assets.some((a) => a.id === parsed.signatureAssetId && a.kind === "signature")
  )
    throw new ORPCError("BAD_REQUEST", { message: "Signature is not verified for this report." });
  if (submit && parsed.approval === "approved" && (parsed.comments.length || parsed.photos.length)) throw new ORPCError("BAD_REQUEST", { message: "Choose approval with observations when adding comments or photos." });
  if (submit && (!parsed.name.trim() || !parsed.signatureAssetId))
    throw new ORPCError("BAD_REQUEST", {
      message: "Enter your name and draw your signature before submitting.",
    });
  const [updated] = await db
    .update(tenantReports)
    .set({
      response: JSON.stringify(parsed),
      revision: revision + 1,
      ...(submit ? { submittedAt: new Date(), declaration: TENANT_DECLARATION } : {}),
    })
    .where(
      and(
        eq(tenantReports.id, share.id),
        eq(tenantReports.revision, revision),
        eq(tenantReports.tokenHash, digest(token)),
        isNull(tenantReports.submittedAt),
        activeDeadline(),
      ),
    )
    .returning();
  if (!updated)
    throw new ORPCError("CONFLICT", {
      message: "The response changed in another tab. Reload before saving to avoid overwriting it.",
    });
  return { revision: updated.revision, submittedAt: updated.submittedAt?.toISOString() ?? null, sourceReportId: updated.sourceReportId, shareId: updated.id };
}

export async function reserveTenantUpload(
  token: string,
  kind: "photo" | "signature",
  contentType: string,
  bytes: number,
) {
  const share = await tenantShare(token, true);
  if (bytes < 1 || bytes > MAX_FILE)
    throw new ORPCError("BAD_REQUEST", { message: "Each image must be smaller than 8 MB." });
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(contentType) ||
    (kind === "signature" && contentType !== "image/png")
  )
    throw new ORPCError("BAD_REQUEST", {
      message: "Use JPEG, PNG or WebP photographs and PNG signatures.",
    });
  const id = randomBytes(16).toString("hex");
  const storageKey = `tenant-reports/${share.id}/pending/${id}`;
  // Reserve atomically so concurrent requests cannot bypass the lifetime cap or final lock.
  const result =
    await db.execute(sql`INSERT INTO tenant_assets (id, share_id, kind, content_type, storage_key, ready, created_at)
    SELECT ${id}, ${share.id}, ${kind}, ${contentType}, ${storageKey}, false, ${new Date()}
    WHERE EXISTS (SELECT 1 FROM tenant_reports WHERE id = ${share.id} AND submitted_at IS NULL AND (review_due_at IS NULL OR review_due_at > (clock_timestamp() at time zone 'UTC')))
      AND (SELECT count(*) FROM tenant_assets WHERE share_id = ${share.id}) < 40
    RETURNING id`);
  if (!result.length)
    throw new ORPCError("CONFLICT", {
      message: "The response is locked or its upload limit has been reached.",
    });
  // Sign the exact content length as well as the object key. Oversized uploads
  // are rejected by storage itself, not merely after they have incurred costs.
  const url = await getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: storageKey,
      ContentType: contentType,
      ContentLength: bytes,
    }),
    { expiresIn: 300, signableHeaders: new Set(["content-length"]) },
  );
  return { assetId: id, url, maxBytes: MAX_FILE };
}

export async function verifyTenantUpload(token: string, assetId: string) {
  const share = await tenantShare(token, true);
  const [asset] = await db
    .select()
    .from(tenantAssets)
    .where(and(eq(tenantAssets.id, assetId), eq(tenantAssets.shareId, share.id)));
  if (!asset) throw new ORPCError("NOT_FOUND", { message: "Upload not found." });
  if (asset.ready) return { assetId, url: await presignGet(asset.storageKey, 900) };
  if (Date.now() - asset.createdAt.getTime() > 10 * 60000)
    throw new ORPCError("BAD_REQUEST", { message: "Upload expired. Please upload again." });
  let size = 0;
  try {
    const head = await s3.send(
      new HeadObjectCommand({ Bucket: process.env.S3_BUCKET, Key: asset.storageKey }),
    );
    size = head.ContentLength ?? 0;
  } catch {
    throw new ORPCError("BAD_REQUEST", { message: "The image has not finished uploading." });
  }
  if (size < 1 || size > MAX_FILE) {
    await deleteObject(asset.storageKey);
    throw new ORPCError("BAD_REQUEST", { message: "Image exceeds 8 MB limit." });
  }
  const bytes = await getObjectBytes(asset.storageKey);
  if (!bytes) throw new ORPCError("BAD_REQUEST", { message: "Could not read uploaded image." });
  let cleaned: Buffer;
  try {
    cleaned = await cleanTenantImage(Buffer.from(bytes), asset.kind as "photo" | "signature");
  } catch {
    await deleteObject(asset.storageKey);
    throw new ORPCError("BAD_REQUEST", {
      message: "Upload a valid image; signatures cannot be blank.",
    });
  }
  const key = `tenant-reports/${share.id}/verified/${asset.id}.${asset.kind === "signature" ? "png" : "jpg"}`;
  await putObject(key, cleaned, asset.kind === "signature" ? "image/png" : "image/jpeg");
  await db
    .update(tenantAssets)
    .set({ ready: true, storageKey: key })
    .where(eq(tenantAssets.id, asset.id));
  await deleteObject(asset.storageKey);
  return { assetId, url: await presignGet(key, 900) };
}

const MAX_PROXY_PHOTO_BYTES=3*1024*1024;

async function storeVerifiedTenantAsset(token:string,shareId:string,kind:"signature"|"photo",cleaned:Buffer){
 const id=randomBytes(16).toString("hex");
 const contentType=kind==="signature"?"image/png":"image/jpeg";
 const key=`tenant-reports/${shareId}/verified/${id}.${kind==="signature"?"png":"jpg"}`;
 try{
  // Keep the short database lock independent of storage network timing.
  await putObject(key,cleaned,contentType);
  await db.transaction(async tx=>{
   const [share]=await tx.select({id:tenantReports.id}).from(tenantReports)
    .where(and(eq(tenantReports.id,shareId),eq(tenantReports.tokenHash,digest(token)),isNull(tenantReports.submittedAt),activeDeadline())).for("update");
   if(!share)throw new ORPCError("CONFLICT",{message:"This link has been replaced or submitted. Your response is locked."});
   const inserted=await tx.execute(sql`INSERT INTO tenant_assets (id,share_id,kind,content_type,storage_key,ready,created_at)
     SELECT ${id},${shareId},${kind},${contentType},${key},true,now()
     WHERE (SELECT count(*) FROM tenant_assets WHERE share_id=${shareId}) < 40 RETURNING id`);
   if(!inserted.length)throw new ORPCError("CONFLICT",{message:"This review has reached its upload limit. Please contact your inspector."});
  });
 }catch(cause){
  await deleteObject(key);
  if(cause instanceof ORPCError)throw cause;
  console.error("TENANT_ASSET_SAVE_FAILED",{kind,error:cause instanceof Error?cause.name:"Unknown"});
  throw new ORPCError("PRECONDITION_FAILED",{message:(kind==="signature"?"Your signature":"The photograph")+" could not be saved. Please retry; your response remains on screen."});
 }
 return {assetId:id,key};
}

function decodeTenantBlob(value:string,max:number){
 if(value.length>Math.ceil(max/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))throw Error("Invalid image encoding");
 const bytes=Buffer.from(value,"base64");
 if(!bytes.length||bytes.length>max)throw Error("Invalid image size");
 return bytes;
}

/** Small signature PNGs go through the same-origin API, avoiding cross-origin PUT. */
export async function saveTenantSignature(token:string,png:string){
 const share=await tenantShare(token,true);
 let cleaned:Buffer;
 try {
   const bytes=decodeTenantBlob(png,1024*1024);
   if(bytes.length<33||bytes.readUInt32BE(16)>1200||bytes.readUInt32BE(20)>600)throw Error("Invalid dimensions");
   cleaned=await cleanTenantImage(bytes,"signature");
 }catch{throw new ORPCError("BAD_REQUEST",{message:"Your signature is blank or unreadable. Draw it again using your finger or mouse."});}
 const {assetId}=await storeVerifiedTenantAsset(token,share.id,"signature",cleaned);
 return {assetId};
}

/** Same-origin upload for browsers which reject the storage PUT. */
export async function saveTenantPhoto(token:string,image:string){
 const share=await tenantShare(token,true);
 let cleaned:Buffer;
 try{cleaned=await cleanTenantImage(decodeTenantBlob(image,MAX_PROXY_PHOTO_BYTES),"photo");}
 catch{throw new ORPCError("BAD_REQUEST",{message:"This photo could not be read. Choose a readable JPEG, PNG, WebP, HEIC or HEIF image."});}
 const {assetId,key}=await storeVerifiedTenantAsset(token,share.id,"photo",cleaned);
 return {assetId,url:await presignGet(key,900)};
}

/** Redraft is a new version; the old signed response, evidence and decisions are retained. */
export async function redraftTenantReview(reportId:string,shareId:string,input:TenantCreate){
 const snapshot=serialiseSnapshot(input);
 const token=randomBytes(32).toString("base64url"),id=randomBytes(16).toString("hex");
 await db.transaction(async tx=>{
   const [old]=await tx.select().from(tenantReports).where(and(eq(tenantReports.id,shareId),eq(tenantReports.sourceReportId,reportId))).for("update");
   const [latest]=await tx.select({id:tenantReports.id}).from(tenantReports).where(eq(tenantReports.sourceReportId,reportId)).orderBy(desc(tenantReports.createdAt)).limit(1);
   if(!old||(!old.submittedAt&&!reviewDeadlinePassed(old))||latest?.id!==shareId)throw new ORPCError("CONFLICT",{message:"Only the current submitted or expired review can be restarted."});
   if(!old.submittedAt){
     const [source]=await tx.select({lockedAt:reports.lockedAt}).from(reports).where(eq(reports.id,reportId)).for("update");
     if(!source||source.lockedAt)throw new ORPCError("CONFLICT",{message:"Re-draft the issued report to start a new review."});
   }
   const previous=tenantResponseSchema.parse(JSON.parse(old.response));
   const same=old.snapshotHash===digest(snapshot);
   const response:TenantResponse={...emptyResponse,name:previous.name,comments:same?previous.comments:[],photos:[]};
   await tx.insert(tenantReports).values({id,sourceReportId:reportId,tokenHash:digest(token),snapshot,snapshotHash:digest(snapshot),response:JSON.stringify(response),sentTo:null,sentAt:null,reviewDueAt:tenantReviewDueAt(),revision: same?1:0});
   if(same){
     const assets=await tx.select().from(tenantAssets).where(and(eq(tenantAssets.shareId,old.id),eq(tenantAssets.ready,true)));
     for(const p of previous.photos){
       const asset=assets.find(a=>a.id===p.assetId&&a.kind==="photo");
       if(!asset)throw new ORPCError("CONFLICT",{message:"An earlier photograph is unavailable. Contact support before redrafting."});
       const assetId=randomBytes(16).toString("hex");
       await tx.insert(tenantAssets).values({id:assetId,shareId:id,kind:"photo",contentType:asset.contentType,storageKey:asset.storageKey,ready:true});
       response.photos.push({...p,assetId});
     }
     await tx.update(tenantReports).set({response:JSON.stringify(response)}).where(eq(tenantReports.id,id));
   }
 });
 return {token,url:tenantLinkUrl(token)};
}

