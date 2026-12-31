import {prepareReportGallery,persistReportGallery} from "../lib/report-gallery";
import { buildReportPdf, IncompletePdfEvidence, type PdfEvidenceSummary } from "../lib/pdf";
import { createHash } from "node:crypto";
import { and, desc, gt, isNull, sql } from "drizzle-orm";
import {completeReviewPreview,parseReviewPreviewEntry,REVIEW_PREVIEW_MAX_AGE_MS,reviewPreviewFingerprint,reviewPreviewSingleFlight,usableReviewPreview} from "../lib/review-preview-cache";
import { serialiseSnapshot } from "../lib/tenant-store";
import { tenantInvitation } from "../lib/tenant-invitation";
import { reportDeliveryEmail } from "../lib/report-delivery-email";
import { tenantReviewRecord, type SubmittedTenantReview } from "../lib/tenant-review";
import { deleteObject,getObjectBytes,headObjectSize,putObject,presignGet } from "../lib/s3";
import { newId } from "../lib/ids";
import { tenantReviewForStaff, recordTenantDecision } from "../lib/tenant-review";
import type { Context } from "hono";
import { ORPCError } from "@orpc/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { base } from "../__core/app";
import { db } from "../database";
import * as schema from "../database/schema";
import { authed, currentUser } from "../middleware/auth";
import { sendEmail, emailConfigured } from "../lib/email";
import {
  tenantCreateSchema,
  tenantSaveSchema,
  tenantSubmitSchema,
  tokenInput,
} from "../lib/tenant-contract";
import {
  createTenantReport,
  createTenantTestPreview,
  acknowledgeTenantReceipt,
  downloadTenantFinalPdf,
  getTenantReport,
  getTenantStatusForReport,
  issueTenantLink,
  reserveTenantUpload,
  recordTenantInvitationAccepted,
  saveTenantResponse,
  tenantLimit,
  verifyTenantUpload,
  saveTenantSignature,
  saveTenantPhoto,
} from "../lib/tenant-store";
import { collectReportData } from "./documents";
import { loadReport } from "./reports";
import { photoOpenUrl, tenantInvitationUrl } from "../lib/links";
import { REPORT_TYPE_LABELS, type Condition, type Cleanliness } from "../lib/domain";
import type { TenantCreate } from "../lib/tenant-contract";

/** App-to-website ingestion webhook: anonymous by explicit design. */
export async function ingestTenantReport(c: Context) {
  c.header("Cache-Control", "no-store");
  c.header("X-Robots-Tag", "noindex, nofollow");
  try {
    await tenantLimit(c.req.raw.headers, "create", 60);
    if (!c.req.header("content-type")?.includes("application/json"))
      return c.json({ error: "Send application/json." }, 415);
    const reader = c.req.raw.body?.getReader();
    if (!reader) return c.json({ error: "Report JSON is required." }, 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 2 * 1024 * 1024) {
        await reader.cancel();
        return c.json({ error: "Report exceeds 2 MB JSON limit." }, 413);
      }
      chunks.push(chunk.value);
    }
    let body: unknown;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      return c.json({ error: "Invalid JSON." }, 400);
    }
    const parsed = tenantCreateSchema.safeParse(body);
    if (!parsed.success)
      return c.json(
        {
          error: "Invalid report format.",
          issues: parsed.error.issues.map((i) => ({ path: i.path, message: i.message })),
        },
        400,
      );
    return c.json(await createTenantReport(parsed.data), 201);
  } catch (error) {
    if (error instanceof ORPCError && error.code === "TOO_MANY_REQUESTS")
      return c.json({ error: error.message }, 429);
    console.error(
      "Tenant report ingestion failed",
      error instanceof Error ? error.name : "Unknown error",
    );
    return c.json({ error: "Unable to save report. Please try again." }, 500);
  }
}

/** Raw JSON response stream for external app integrations (not an RPC envelope). */
export async function streamTenantReport(c: Context) {
  c.header("Cache-Control", "no-store");
  c.header("X-Robots-Tag", "noindex, nofollow");
  c.header("Referrer-Policy", "no-referrer");
  try {
    const token = c.req.param("token") ?? "";
    await tenantLimit(c.req.raw.headers, "read", 240, token);
    const json = JSON.stringify(await getTenantReport(token));
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(json));
        controller.close();
      },
    });
    c.header("Content-Type", "application/json; charset=utf-8");
    return c.body(stream, 200);
  } catch (error) {
    if (error instanceof ORPCError && error.code === "NOT_FOUND")
      return c.json({ error: "This report link is not valid." }, 404);
    if (error instanceof ORPCError && error.code === "TOO_MANY_REQUESTS")
      return c.json({ error: error.message }, 429);
    return c.json({ error: "Unable to load report. Please try again." }, 500);
  }
}

type ReportRow = typeof schema.reports.$inferSelect;

/** The read-only copy of a report that a tenant is shown. Built on the server from the database. */
export async function buildTenantSnapshot(report: ReportRow, collected?:Awaited<ReturnType<typeof collectReportData>>): Promise<TenantCreate> {
  const type=report.type;
  if(type!=="check_in"&&type!=="check_out"&&type!=="mid_term")throw new ORPCError("BAD_REQUEST",{message:"This inspection type does not use tenant review links."});
  const [data,photoRows,meterRows,keyRows,alarmRows] = await Promise.all([
    collected ?? collectReportData(report.id),
    db.select().from(schema.photos).where(eq(schema.photos.reportId, report.id)),
    db.select().from(schema.meterReadings).where(eq(schema.meterReadings.reportId, report.id)),
    db.select().from(schema.keySets).where(eq(schema.keySets.reportId, report.id)),
    db.select().from(schema.alarmChecks).where(eq(schema.alarmChecks.reportId, report.id)),
  ]);
  const link = (id: string) => photoOpenUrl(id) ?? `https://in360view.co.uk/api/photos/${id}/open`;
  const urls = (roomId?: string, itemId?: string) =>
    photoRows
      .filter((p) => (itemId ? p.itemId === itemId : p.roomId === roomId && !p.itemId))
      .map((p) => link(p.id));
  const of = (key: "meterId" | "keyId" | "alarmId", id: string) =>
    photoRows.filter((p) => p[key] === id).map((p) => link(p.id));
  return {
    schemaVersion: 1,
    report: {
      reference: report.reference ?? report.id,
      type,
      inspectionDate: report.inspectionDate.toISOString().slice(0, 10),
      inspectorName: report.clerkName ?? "In360View",
      property: {
        address: [data.property.addressLine1, data.property.addressLine2, data.property.city]
          .filter(Boolean)
          .join(", "),
        postcode: data.property.postcode,
      },
      summary: [
        report.summaryNotes,
        report.maintenanceIssues ? `Maintenance: ${report.maintenanceIssues}` : null,
      ]
        .filter(Boolean)
        .join("\n"),
      photoUrls: photoRows
        .filter((p) => !p.roomId && !p.itemId && !p.meterId && !p.keyId && !p.alarmId)
        .map((p) => link(p.id)),
      rooms: data.rooms.map((r) => ({
        id: r.id,
        name: r.name,
        notes: r.notes ?? "",
        photoUrls: urls(r.id),
        items: r.items.map((i) => ({
          id: i.id,
          name: i.name,
          quantity: i.quantity,
          description: i.description ?? "",
          notes: i.notes ?? "",
          condition: i.condition as Condition | null,
          cleanliness: i.cleanliness as Cleanliness | null,
          photoUrls: urls(r.id, i.id),
        })),
      })),
      meters: meterRows.map((m) => ({
        type: m.meterType,
        reading: m.reading,
        serialNumber: m.serialNumber,
        location: m.location,
        photoUrls: of("meterId", m.id),
      })),
      keys: keyRows.map((k) => ({
        description: k.description,
        quantity: k.quantity,
        notes: k.notes,
        photoUrls: of("keyId", k.id),
      })),
      alarms: alarmRows.map((a) => ({
        type: a.alarmType,
        location: a.location,
        status: a.status,
        notes: a.notes,
        photoUrls: of("alarmId", a.id),
      })),
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Used by the inspector app (signed in with Supabase, bearer token). Plain JSON routes.

function appError(c: Context, error: unknown) {
  if (error instanceof ORPCError) {
    const status =
      error.code === "NOT_FOUND" ? 404 : error.code === "FORBIDDEN" ? 403 : error.code === "CONFLICT" ? 409 : error.code === "TOO_MANY_REQUESTS" ? 429 : error.code === "BAD_REQUEST" ? 400 : 500;
    return c.json({ error: error.message }, status);
  }
  console.error("App tenant link failed", error instanceof Error ? error.name : "Unknown error");
  return c.json({ error: "Something went wrong. Please try again." }, 500);
}

async function appReport(c: Context, reportId: string) {
  const user = await currentUser(c.req.raw.headers);
  if (!user || user.disabled) return { fail: c.json({ error: "Sign in to continue." }, 401) };
  const report = await loadReport(reportId, user.id, user.role);
  if (report.userId !== user.id && user.role !== "admin")
    throw new ORPCError("FORBIDDEN", { message: "Only the owner of a report (or an admin) can send it to a tenant." });
  return { user, report };
}

/** Use the report's own recorded tenancy identity only if it matches this recipient. */
async function invitationDetails(report:ReportRow,snapshot:TenantCreate,dueAt:string|null,recipient:string,sender:{name:string;email:string}){
  let tenantName=report.tenancyTenantName,tenantEmail=report.tenancyTenantEmail;
  if(!tenantName&&!tenantEmail&&!report.tenancyId){
    const [property]=await db.select({name:schema.properties.tenantName,email:schema.properties.tenantEmail}).from(schema.properties).where(eq(schema.properties.id,report.propertyId)).limit(1);
    tenantName=property?.name??null;tenantEmail=property?.email??null;
  }
  if(tenantEmail?.trim().toLowerCase()!==recipient.trim().toLowerCase())tenantName=null;
  return {
    address:[snapshot.report.property.address,snapshot.report.property.postcode].filter(Boolean).join(", "),
    reportType:REPORT_TYPE_LABELS[snapshot.report.type],reference:snapshot.report.reference,
    tenantName,dueAt,contactName:sender.name,contactEmail:sender.email,
  };
}

/** POST /api/app/tenant-link  { reportId, email? } -> { url, emailed, sentTo } */
export async function appSendTenantLink(c: Context) {
  c.header("Cache-Control", "no-store");
  try {
    const body = z
      .object({ reportId: z.string().min(1).max(100), email: z.string().email().max(254).optional() })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Enter a valid email address, or leave it empty." }, 400);
    const found = await appReport(c, body.data.reportId);
    if ("fail" in found) return found.fail;
    const { user, report } = found;
    if(report.type==="inventory_only")throw new ORPCError("BAD_REQUEST",{message:"Inventory-only reports do not use tenant check-in signing links."});
    await tenantLimit(c.req.raw.headers, "app-send", 60, user.id);
    if (report.status === "draft")
      throw new ORPCError("CONFLICT", { message: "Complete this inspection before sharing it with the tenant." });
    // A locked inspection can be shared as a read-only snapshot.

    const email = body.data.email?.trim().toLowerCase();
    const snapshot=await buildTenantSnapshot(report);
    const issued = await issueTenantLink(snapshot, report.id,email);

    let emailed = false;
    let emailError: string | null = null;
    if (email && emailConfigured()) {
      const url = issued.url;
      try {
        await sendEmail({to:email,replyTo:user.email,...tenantInvitation(url,await invitationDetails(report,snapshot,issued.dueAt,email,user))});
        emailed = true;
        await recordTenantInvitationAccepted(report.id,issued.token,email).catch(() => console.warn("TENANT_INVITATION_RECEIPT_UNRECORDED"));
      } catch (error) {
        console.error("Tenant link email failed", error instanceof Error ? error.message : "Unknown error");
        emailError = error instanceof Error ? error.message.slice(0, 300) : "Unknown error";
      }
    } else if (email) {
      emailError = "Email is not set up on the server (RESEND_API_KEY is missing).";
    }
    return c.json({ url: issued.url, emailed, sentTo: emailed ? email ?? null : null, emailError });
  } catch (error) {
    return appError(c, error);
  }
}

/** GET /api/app/tenant-link/:reportId -> { status: none | open | submitted, ... } */
export async function appTenantLinkStatus(c: Context) {
  c.header("Cache-Control", "no-store");
  try {
    const found = await appReport(c, c.req.param("reportId") ?? "");
    if ("fail" in found) return found.fail;
    return c.json(await getTenantStatusForReport(found.report.id));
  } catch (error) {
    return appError(c, error);
  }
}

async function prepareReviewPdf(report:ReportRow,review:SubmittedTenantReview,finalReview:boolean){
 const data=await collectReportData(report.id);
 const currentHash=createHash("sha256").update(serialiseSnapshot(await buildTenantSnapshot(report,data))).digest("hex");
 if(currentHash!==review.snapshotHash)throw new ORPCError("CONFLICT",{message:"The inspection no longer matches the tenant's reviewed snapshot. Redraft the review and request a new signature."});
 if(finalReview&&!data.signatures.some(s=>s.signerRole==="clerk"))throw new ORPCError("CONFLICT",{message:"Save the inventory clerk signature first."});
 if(!review.signatureKey)throw new ORPCError("CONFLICT",{message:"Tenant signature image is unavailable."});
 data.signatures=data.signatures.filter(s=>s.signerRole!=="tenant");
 data.signatures.push({signerRole:"tenant",signerName:review.name,signerEmail:review.sentTo,statement:review.declaration,signedAt:new Date(review.submittedAt!),storageKey:review.signatureKey});
 return {...data,report:finalReview?{...data.report,status:"signed",lockedAt:data.report.lockedAt??new Date()}:data.report,tenantReview:review,finalReview};
}
async function renderReview(pdfData:Awaited<ReturnType<typeof prepareReviewPdf>>,start:number){
 const {finalReview}=pdfData;
 const gallery=prepareReportGallery(pdfData);
 const collected=performance.now();
 console.info("REVIEW_PDF_RENDER_START",{finalReview,photos:pdfData.photos.length,collectMs:Math.round(collected-start)});
 try{
   let summary:PdfEvidenceSummary|undefined;
   const bytes=await buildReportPdf({...pdfData,galleryUrl:gallery?.url},getObjectBytes,finalReview,e=>{summary=e;});
   console.info("REVIEW_PDF_RENDERED",{finalReview,renderMs:Math.round(performance.now()-collected),bytes:bytes.byteLength});
   return {bytes,gallery,complete:!!summary&&completeReviewPreview(summary,pdfData.signatures.map(s=>s.signerRole))};
 }
 catch(cause){
   if(cause instanceof IncompletePdfEvidence){
     const shown=cause.references.slice(0,8).join(", ");
     const extra=cause.references.length>8?" and "+(cause.references.length-8)+" more":"";
     throw new ORPCError("PRECONDITION_FAILED",{message:"The report was not finalised. Photos could not be included ("+shown+extra+"). Check the photos and sync pending uploads, then try again."});
   }
   throw new ORPCError("PRECONDITION_FAILED",{message:"The reviewed PDF could not be generated. Check the required signature images and evidence before finalising."});
 }
}
const previewInFlight=reviewPreviewSingleFlight<string>();
const previewAuditType="tenant_review_pdf_cache";
const previewAuditAction="ready";
async function reviewedPreviewKey(report:ReportRow,review:SubmittedTenantReview,userId:string){
 const start=performance.now();
 const data=await prepareReviewPdf(report,review,false);
 const prefix="properties/"+report.propertyId+"/reports/"+report.id+"/tenant-reviewed/";
 // Every rendering input and the deployed template revision must match; do not
 // serve an earlier review, edited inspection, rotated signature or revised template.
 const rendererRevision=process.env.VERCEL_GIT_COMMIT_SHA??"review-preview-v1";
 const fingerprint=reviewPreviewFingerprint(data,rendererRevision);
 return previewInFlight(fingerprint,async()=>{
   let record:{detail:string|null}|undefined;
   try{
     [record]=await db.select({detail:schema.auditLog.detail}).from(schema.auditLog).where(and(
       eq(schema.auditLog.entityType,previewAuditType),eq(schema.auditLog.entityId,fingerprint),
       eq(schema.auditLog.action,previewAuditAction),gt(schema.auditLog.createdAt,new Date(Date.now()-REVIEW_PREVIEW_MAX_AGE_MS)),
     )).orderBy(desc(schema.auditLog.createdAt)).limit(1);
   }catch{/* Preview generation still works if the cache lookup is unavailable. */}
   const cached=await usableReviewPreview(parseReviewPreviewEntry(record?.detail??null,prefix),headObjectSize,async id=>{
     const [active]=await db.select({id:schema.reportPhotoGalleries.id}).from(schema.reportPhotoGalleries).where(and(
       eq(schema.reportPhotoGalleries.id,id),eq(schema.reportPhotoGalleries.reportId,report.id),isNull(schema.reportPhotoGalleries.revokedAt),
     )).limit(1);
     return !!active;
   });
   if(cached){
     console.info("REVIEW_PDF_REUSED",{elapsedMs:Math.round(performance.now()-start)});
     return cached;
   }
   const {bytes,gallery,complete}=await renderReview(data,start);
   const key=prefix+newId("pdf")+".pdf";
   await putObject(key,bytes,"application/pdf");
   await persistReportGallery(gallery);
   if(complete){
     await db.insert(schema.auditLog).values({
       id:newId("aud"),userId,entityType:previewAuditType,entityId:fingerprint,action:previewAuditAction,
       detail:JSON.stringify({key,galleryId:gallery?.row.id??null}),
     }).catch(()=>console.warn("REVIEW_PREVIEW_CACHE_WRITE_FAILED"));
   }
   console.info("REVIEW_PDF_PREVIEW_READY",{elapsedMs:Math.round(performance.now()-start)});
   return key;
 });
}
async function tenantAction<T>(stage:string,action:()=>Promise<T>):Promise<T>{
 try{return await action();}catch(cause){
   if(cause instanceof ORPCError)throw cause;
   const ref=crypto.randomUUID().slice(0,8);
   const err=cause as {name?:string;code?:string;cause?:{code?:string}};
   const code=err?.cause?.code??err?.code;
   console.error("TENANT_REVIEW_FAILURE",{stage,ref,kind:err?.name??"Unknown",databaseCode:typeof code==="string"&&/^[A-Z0-9]{5}$/.test(code)?code:undefined});
   throw new ORPCError("PRECONDITION_FAILED",{message:"Your response could not be processed ("+stage+" / "+ref+"). Keep this page open and contact your inspector if retrying fails."});
 }
}
const timeoutInFlight=reviewPreviewSingleFlight<string>();
type ExpiredTenantReview=Extract<NonNullable<Awaited<ReturnType<typeof tenantReviewRecord>>>,{status:"deadline_passed"}>;

async function finaliseNoResponsePdf(report:ReportRow, review:ExpiredTenantReview, userId:string) {
  if(review.finalRecord)return review.finalRecord.key;
  if(!review.dueAt||report.lockedAt||!["check_in","check_out"].includes(report.type)||report.status==="draft")
    throw new ORPCError("CONFLICT",{message:"This report cannot be finalised through the review deadline."});
  if(review.draftFeedbackPresent)
    throw new ORPCError("CONFLICT",{message:"The tenant saved an unfinished response. Contact them before issuing a report."});
  const dueAt=review.dueAt;
  return timeoutInFlight(review.shareId,async()=>{
    const already=await tenantReviewRecord(report.id);
    if(already?.status==="deadline_passed"&&already.shareId===review.shareId&&already.finalRecord)return already.finalRecord.key;
    const data=await collectReportData(report.id);
    const hash=createHash("sha256").update(serialiseSnapshot(await buildTenantSnapshot(report,data))).digest("hex");
    if(hash!==review.snapshotHash)throw new ORPCError("CONFLICT",{message:"The inspection changed after this review was issued. Re-draft and share a new review."});
    if(!data.signatures.some(s=>s.signerRole==="clerk"))
      throw new ORPCError("CONFLICT",{message:"Save the inventory clerk signature first."});
    if(data.signatures.some(s=>s.signerRole==="tenant"))
      throw new ORPCError("CONFLICT",{message:"A tenant signature already exists. Use the normal signed-report process."});
    const issuedAt=new Date();
    const gallery=prepareReportGallery(data);
    const bytes=await buildReportPdf({...data,report:{...data.report,lockedAt:issuedAt},strictSignatures:true,tenantDeadlineAt:dueAt,galleryUrl:gallery?.url},getObjectBytes,true).catch(()=>{
      throw new ORPCError("PRECONDITION_FAILED",{message:"The report was not finalised. Check original photos and the clerk signature before retrying."});
    });
    const key="properties/"+report.propertyId+"/reports/"+report.id+"/tenant-no-response/"+newId("pdf")+".pdf";
    await putObject(key,bytes,"application/pdf");
    const outcome=await db.transaction(async tx=>{
      await tx.select({id:schema.tenantReports.id}).from(schema.tenantReports).where(eq(schema.tenantReports.id,review.shareId)).for("update");
      const current=await tenantReviewRecord(report.id,tx);
      if(current?.status!=="deadline_passed"||current.shareId!==review.shareId||current.dueAt!==dueAt||current.snapshotHash!==review.snapshotHash||current.draftFeedbackPresent)
        throw new ORPCError("CONFLICT",{message:"The tenant review changed before the PDF was finalised."});
      if(current.finalRecord)return current.finalRecord.key;
      const at=new Date();
      const [locked]=await tx.update(schema.reports).set({lockedAt:at,pdfKey:key,pdfGeneratedAt:at,updatedAt:at})
        .where(and(eq(schema.reports.id,report.id),eq(schema.reports.updatedAt,report.updatedAt),isNull(schema.reports.lockedAt))).returning({id:schema.reports.id});
      if(!locked)throw new ORPCError("CONFLICT",{message:"The inspection changed while preparing the PDF. Try again."});
      await persistReportGallery(gallery,tx);
      await tx.insert(schema.auditLog).values({id:newId("aud"),userId,entityType:"tenant_review",entityId:review.shareId,action:"finalised_no_response",detail:JSON.stringify({key,at:at.toISOString(),dueAt})});
      return key;
    });
    if(outcome!==key)await deleteObject(key).catch(()=>console.warn("NO_RESPONSE_DUPLICATE_PDF_CLEANUP_FAILED"));
    return outcome;
  });
}

/** Typed, token-authorised tenant actions. None require a login/session. */
export const tenantReport = {
  create: base.input(tenantCreateSchema).handler(async ({ input, context }) => {
    await tenantLimit(context.headers, "create", 60);
    return createTenantReport(input);
  }),
  get: base.input(tokenInput).handler(async ({ input, context }) => {
    await tenantLimit(context.headers, "read", 240, input.token);
    return getTenantReport(input.token);
  }),
  acknowledgeReceipt: base.input(tokenInput.extend({acknowledged:z.literal(true)})).handler(async ({input,context})=>{
    await tenantLimit(context.headers,"receipt",30,input.token);
    return acknowledgeTenantReceipt(input.token);
  }),
  downloadFinal: base.input(tokenInput).handler(async ({input,context})=>{
    await tenantLimit(context.headers,"final-download",30,input.token);
    return downloadTenantFinalPdf(input.token);
  }),
  save: base.input(tenantSaveSchema).handler(async ({ input, context }) => {
    return tenantAction("SAVE",async()=>{await tenantLimit(context.headers,"write",120,input.token);const {revision,submittedAt}=await saveTenantResponse(input.token,input.revision,input.response);return {revision,submittedAt};});
  }),
  submit: base.input(tenantSubmitSchema).handler(async ({ input, context }) => {
    return tenantAction("SUBMIT",async()=>{
      await tenantLimit(context.headers,"write",120,input.token);
      const { sourceReportId, shareId, ...result } = await saveTenantResponse(input.token,input.revision,input.response,true);
      // Only the winning, verified submit reaches this point. Never email the
      // tenant-supplied address or expose identifying report details in a notification.
      if(sourceReportId&&result.submittedAt&&emailConfigured()) {
        try {
          const [owner]=await db.select({email:schema.profiles.email})
            .from(schema.reports).innerJoin(schema.profiles,sql`${schema.profiles.id}::text = ${schema.reports.userId}`)
            .where(and(eq(schema.reports.id,sourceReportId),eq(schema.profiles.disabled,false))).limit(1);
          if(owner?.email.trim()) await sendEmail({
            to:owner.email,subject:"Tenant signature received",
            text:"A tenant has signed an inspection report. Open your In360View workspace to review their response and approve the PDF.",
            idempotencyKey:"tenant-signature-received-"+shareId,signal:AbortSignal.timeout(3500),
          });
        } catch { console.warn("TENANT_SIGNATURE_NOTIFICATION_FAILED"); }
      }
      return result;
    });
  }),
  upload: base
    .input(
      tokenInput.extend({
        kind: z.enum(["photo", "signature"]),
        contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
        bytes: z
          .number()
          .int()
          .min(1)
          .max(8 * 1024 * 1024),
      }),
    )
    .handler(async ({ input, context }) => {
      await tenantLimit(context.headers, "upload", 40, input.token);
      return reserveTenantUpload(input.token, input.kind, input.contentType, input.bytes);
    }),
  savePhoto: base.input(tokenInput.extend({image:z.string().min(1).max(4*1024*1024)})).handler(async({input,context})=>{
    return tenantAction("PHOTO",async()=>{await tenantLimit(context.headers,"upload",40,input.token);return saveTenantPhoto(input.token,input.image);});
  }),
  saveSignature: base.input(tokenInput.extend({png:z.string().min(1).max(1_400_000)})).handler(async({input,context})=>{
    return tenantAction("SIGNATURE",async()=>{await tenantLimit(context.headers,"signature",20,input.token);return saveTenantSignature(input.token,input.png);});
  }),
  verifyUpload: base
    .input(tokenInput.extend({ assetId: z.string().max(100) }))
    .handler(async ({ input, context }) => {
      await tenantLimit(context.headers, "verify", 80, input.token);
      return verifyTenantUpload(input.token, input.assetId);
    }),
  /** Owner/admin only. The signed original is never modified. */
  publish: authed.input(z.object({ reportId: z.string(), email:z.string().email().max(254).optional(), origin:z.string().max(300).optional() })).handler(async ({input,context})=>{
    const report=await loadReport(input.reportId,context.user.id,context.user.role);
    if(report.type==="inventory_only")throw new ORPCError("BAD_REQUEST",{message:"Inventory-only reports do not use tenant check-in signing links."});
    if(report.status==="draft")throw new ORPCError("CONFLICT",{message:"Complete the inspection before sharing."});
    await tenantLimit(context.headers,"staff-send",60,context.user.id);
    const snapshot=await buildTenantSnapshot(report);
    const issued=await issueTenantLink(snapshot,report.id,input.email);
    issued.url=tenantInvitationUrl(issued.token,input.origin);
    let emailed=false;
    let emailError:string|null=null;
    if(input.email){
      if(!emailConfigured())emailError="Email is not configured. Copy and send the private link instead.";
      else try{
        await sendEmail({to:input.email,replyTo:context.user.email,...tenantInvitation(issued.url,await invitationDetails(report,snapshot,issued.dueAt,input.email,context.user))});
        emailed=true;
        await recordTenantInvitationAccepted(report.id,issued.token,input.email).catch(() => console.warn("TENANT_INVITATION_RECEIPT_UNRECORDED"));
      }catch{emailError="Email could not be sent. Copy the private link or resend.";}
    }
    return {...issued,emailed,sentTo:emailed?input.email??null:null,emailError};
  }),
  testEmail: authed.input(z.object({reportId:z.string()})).handler(async({input,context})=>{
    const report=await loadReport(input.reportId,context.user.id,context.user.role);
    // An isolated test can only be sent to the authenticated owner of this report.
    if(report.userId!==context.user.id)throw new ORPCError("FORBIDDEN",{message:"Only the report owner can send a test invitation."});
    if(!["check_in","check_out"].includes(report.type)||report.status==="draft")
      throw new ORPCError("CONFLICT",{message:"Complete the check-in or check-out before testing."});
    const address=z.string().email().safeParse(context.user.email?.trim().toLowerCase());
    if(!address.success)throw new ORPCError("BAD_REQUEST",{message:"Your account does not have a valid email address."});
    if(!emailConfigured())throw new ORPCError("CONFLICT",{message:"Email is not configured."});
    await tenantLimit(context.headers,"staff-test-email",5,context.user.id);
    const snapshot=await buildTenantSnapshot(report);
    const test=await createTenantTestPreview(snapshot,address.data);
    const details=await invitationDetails(report,snapshot,test.dueAt,address.data,context.user);
    try {
      await sendEmail({to:address.data,replyTo:context.user.email,...tenantInvitation(test.url,{...details,tenantName:context.user.name,testMode:true})});
      return {emailed:true as const,sentTo:address.data,expiresAt:test.dueAt};
    } catch {
      throw new ORPCError("INTERNAL_SERVER_ERROR",{message:"The test email could not be confirmed. Check your inbox before trying again."});
    }
  }),
  reviewedPdf: authed.input(z.object({reportId:z.string()})).handler(async({input,context})=>{
    const report=await loadReport(input.reportId,context.user.id,context.user.role);
    const review=await tenantReviewRecord(report.id);
    const links=async(key:string)=>({url:await presignGet(key,3600),downloadUrl:await presignGet(key,3600,true)});
    if(review?.status==="deadline_passed")return links(await finaliseNoResponsePdf(report,review,context.user.id));
    if(review?.status!=="submitted")throw new ORPCError("CONFLICT",{message:"The tenant has not submitted their signed response."});
    if(review.finalRecord)return links(review.finalRecord.key);
    return links(await reviewedPreviewKey(report,review,context.user.id));
  }),
  finaliseReview: authed.input(z.object({reportId:z.string(),shareId:z.string()})).handler(async({input,context})=>{
    const report=await loadReport(input.reportId,context.user.id,context.user.role);
    const review=await tenantReviewRecord(report.id);
    if(!review||review.status!=="submitted"||review.shareId!==input.shareId)throw new ORPCError("CONFLICT",{message:"Refresh the current tenant review."});
    if(review.finalRecord)return {ok:true};
    if(report.lockedAt)throw new ORPCError("CONFLICT",{message:"This version is already locked. Create a redraft to make changes."});
    if(review.groups.some(g=>!g.history.length))throw new ORPCError("CONFLICT",{message:"Review every tenant observation before finalising."});
    if(!review.signatureKey)throw new ORPCError("CONFLICT",{message:"The tenant signature is missing."});
    const started=performance.now();
    const {bytes,gallery}=await renderReview(await prepareReviewPdf(report,review,true),started);
    const key="properties/"+report.propertyId+"/reports/"+report.id+"/tenant-final/"+newId("pdf")+".pdf";
    await putObject(key,bytes,"application/pdf");
    await db.transaction(async tx=>{
      const [share]=await tx.select().from(schema.tenantReports).where(eq(schema.tenantReports.id,review.shareId)).for("update");
      const current=await tenantReviewRecord(report.id,tx);
      if(!share||!current||current.status!=="submitted"||current.shareId!==review.shareId||JSON.stringify(current)!==JSON.stringify(review))throw new ORPCError("CONFLICT",{message:"Review changed while preparing the PDF. Please retry."});
      const [locked]=await tx.update(schema.reports).set({status:"signed",lockedAt:report.lockedAt??new Date(),completedAt:report.completedAt??new Date(),pdfKey:key,pdfGeneratedAt:new Date(),updatedAt:new Date()}).where(and(eq(schema.reports.id,report.id),eq(schema.reports.updatedAt,report.updatedAt),isNull(schema.reports.lockedAt))).returning({id:schema.reports.id});
      if(!locked)throw new ORPCError("CONFLICT",{message:"Inspection changed while preparing the PDF. Please retry."});
      await persistReportGallery(gallery,tx);
      await tx.insert(schema.auditLog).values({id:newId("aud"),userId:context.user.id,entityType:"tenant_review",entityId:review.shareId,action:"finalised",detail:JSON.stringify({key,at:new Date().toISOString()})});
    });
    return {ok:true};
  }),
  emailFinal: authed.input(z.object({reportId:z.string(),to:z.string().email().max(254)})).handler(async({input,context})=>{
    const report=await loadReport(input.reportId,context.user.id,context.user.role);
    const review=await tenantReviewRecord(report.id);
    if(!review||(review.status!=="submitted"&&review.status!=="deadline_passed")||!review.finalRecord)throw new ORPCError("CONFLICT",{message:"Finalise the reviewed report before emailing."});
    const noResponse=review.status==="deadline_passed";
    const url=await presignGet(review.finalRecord.key,3600);
    const [property]=await db.select().from(schema.properties).where(eq(schema.properties.id,report.propertyId));
    if(!property)throw new ORPCError("PRECONDITION_FAILED",{message:"The inspection property record is unavailable."});
    const address=[property.addressLine1,property.city,property.postcode].filter(Boolean).join(", ");
    const template=reportDeliveryEmail({type:report.type,address,reference:report.reference??report.id,status:noResponse?"no_response":"signed"});
    try{
      const sent=await sendEmail({to:input.to,replyTo:context.user.email,...template,attachments:[{filename:(report.reference??report.id)+"-final.pdf",contentType:"application/pdf",path:url}]});
      await db.insert(schema.auditLog).values({id:newId("aud"),userId:context.user.id,entityType:"tenant_review",entityId:review.shareId,action:"emailed",detail:JSON.stringify({to:input.to,providerId:sent.id})}).catch(()=>console.warn("FINAL_REPORT_EMAIL_AUDIT_FAILED"));
      return {ok:true};
    }catch(cause){throw new ORPCError("BAD_GATEWAY",{message:cause instanceof Error?cause.message:"Unable to send the final report."});}
  }),
  redraft: authed.input(z.object({reportId:z.string(),shareId:z.string()})).handler(async({input,context})=>{
    await loadReport(input.reportId,context.user.id,context.user.role);
    throw new ORPCError("CONFLICT",{message:"Create an unsigned copy with Re-draft report. This version and its signatures will stay on record."});
  }),
  deadlineStatus: authed.input(z.object({reportId:z.string()})).handler(async({input,context})=>{
    const reports=schema.reports, properties=schema.properties;
    const [entry]=await db.select({owner:reports.userId,agency:properties.agencyUserId}).from(reports)
      .innerJoin(properties,eq(properties.id,reports.propertyId)).where(eq(reports.id,input.reportId)).limit(1);
    if(!entry)throw new ORPCError("NOT_FOUND",{message:"Report not found."});
    if(entry.owner!==context.user.id){
      if(context.user.role!=="agency")throw new ORPCError("FORBIDDEN");
      const assigned=entry.agency===context.user.id;
      if(!assigned){
        const [shared]=await db.select({id:schema.auditLog.id}).from(schema.auditLog).where(and(
          eq(schema.auditLog.entityType,"report_publication"),eq(schema.auditLog.entityId,input.reportId),eq(schema.auditLog.userId,context.user.id),eq(schema.auditLog.action,"active"),
        )).limit(1);
        if(!shared)throw new ORPCError("FORBIDDEN");
      }
    }
    const review=await tenantReviewRecord(input.reportId);
    return {dueAt:review?.dueAt??null,status:review?.status??"none" as const,finalisedAt:review&&"finalRecord" in review?review.finalRecord?.at??null:null};
  }),
  staffReview: authed.input(z.object({reportId:z.string()})).handler(async({input,context})=>{
    await loadReport(input.reportId,context.user.id,context.user.role);
    return tenantReviewForStaff(input.reportId);
  }),
  decide: authed.input(z.object({reportId:z.string(),shareId:z.string(),key:z.string().max(110),decision:z.enum(["accepted","not_accepted"]),comment:z.string().max(5000)})).handler(async({input,context})=>{
    await loadReport(input.reportId,context.user.id,context.user.role);
    return recordTenantDecision(input.reportId,input.shareId,context.user,{key:input.key,decision:input.decision,comment:input.comment.trim()});
  }),

};

