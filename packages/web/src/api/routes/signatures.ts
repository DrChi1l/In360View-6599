import { latestShare } from "../lib/tenant-store";
import { tenantReviewRecord } from "../lib/tenant-review";
import { signatureAllowed, finaliseProblem } from "../lib/delivery-policy";
import { ORPCError } from "@orpc/server";
import { and, eq, isNull } from "drizzle-orm";
import { resolveReportLogo } from "../lib/report-branding";
import { z } from "zod";
import { db } from "../database";
import * as schema from "../database/schema";
import { newId } from "../lib/ids";
import { deleteObject, presignGet, putObject } from "../lib/s3";
import { authed } from "../middleware/auth";
import { loadReport } from "./reports";
import { cleanTenantImage } from "../lib/tenant-image";
import { stageFinalInventoryPdf } from "./documents";
import { persistReportGallery } from "../lib/report-gallery";

const SIGNER_ROLES = ["clerk", "tenant", "landlord", "agent"] as const;

/** Strips the data-URL prefix and decodes a base64 signature PNG. */
function decodeSignature(dataUrl: string) {
  const base64 = dataUrl.includes(",") ? dataUrl.slice(dataUrl.indexOf(",") + 1) : dataUrl;
  const binary = Buffer.from(base64, "base64");
  if (!binary.length) throw new ORPCError("BAD_REQUEST", { message: "Signature image is empty" });
  if (binary.length > 2_000_000) throw new ORPCError("BAD_REQUEST", { message: "Signature image is too large" });
  return new Uint8Array(binary);
}

export const signatures = {
  list: authed.input(z.object({ reportId: z.string() })).handler(async ({ input, context }) => {
    const report = await loadReport(input.reportId, context.user.id, context.user.role);
    const rows = await db
      .select()
      .from(schema.signatures)
      .where(eq(schema.signatures.reportId, report.id));
    const review=await tenantReviewRecord(report.id);
    const list=await Promise.all(rows.filter(s=>!review||s.signerRole!=="tenant").map(async s=>({...s,url:await presignGet(s.storageKey),remote:false})));
    if(review?.status==="submitted"&&review.signatureKey)list.push({id:"tenant-review:"+review.shareId,reportId:report.id,signerRole:"tenant",signerName:review.name,signerEmail:review.sentTo,statement:review.declaration,signedAt:new Date(review.submittedAt!),storageKey:review.signatureKey,ipAddress:null,url:await presignGet(review.signatureKey),remote:true});
    return list;
  }),

  /**
   * Captures one party's signature. The PNG comes in as a data URL from the
   * signature pad — small enough to post directly, unlike inspection photos.
   */
  create: authed
    .input(
      z.object({
        reportId: z.string(),
        signerRole: z.enum(SIGNER_ROLES),
        signerName: z.string().min(1).max(160),
        signerEmail: z.string().email().optional().nullable(),
        statement: z.string().max(1000).optional().nullable(),
        /** base64 PNG, with or without the `data:image/png;base64,` prefix. */
        imageBase64: z.string().min(32),
      }),
    )
    .handler(async ({ input, context }) => {
      const report = await loadReport(input.reportId, context.user.id, context.user.role);
      const role = input.signerRole;
      const invalid = (current: typeof report) => new ORPCError("CONFLICT", { message: current.lockedAt
        ? "This report is locked. Create a redraft to sign again."
        : role==="tenant"&&!current.tenantPresent
          ? "An absent tenant must sign through their private email link."
          : current.type==="mid_term" ? "Only an attending tenant may optionally sign a mid-term inspection."
            : "This signature cannot be captured at this stage." });
      if(!signatureAllowed(report,role))throw invalid(report);
      const alreadySigned = new ORPCError("CONFLICT",{message:"This signature is already on file. Create a redraft to sign again."});
      if((await db.select({id:schema.signatures.id}).from(schema.signatures)
        .where(and(eq(schema.signatures.reportId,report.id),eq(schema.signatures.signerRole,role))).limit(1)).length) throw alreadySigned;
      if(role==="tenant"&&await latestShare(report.id))throw new ORPCError("CONFLICT",{message:"The tenant signs through their private review link."});
      let bytes:Buffer;
      try { bytes=await cleanTenantImage(Buffer.from(decodeSignature(input.imageBase64)),"signature"); }
      catch { throw new ORPCError("BAD_REQUEST",{message:"Draw a readable signature before saving."}); }
      const id=newId("sig"), key=`${report.userId}/properties/${report.propertyId}/reports/${report.id}/signatures/${id}.png`;
      const url=await presignGet(key);
      await putObject(key,bytes,"image/png");
      try {
        const row=await db.transaction(async tx=>{
          // Serialise signature capture with report locking and remote invitation issuance.
          const [current]=await tx.select().from(schema.reports).where(eq(schema.reports.id,report.id)).for("update");
          if(!current)throw new ORPCError("NOT_FOUND");
          if(!signatureAllowed(current,role))throw invalid(current);
          if(role==="tenant"&&await latestShare(report.id,tx))throw new ORPCError("CONFLICT",{message:"The tenant signs through their private review link."});
          const [existing]=await tx.select({id:schema.signatures.id}).from(schema.signatures)
            .where(and(eq(schema.signatures.reportId,report.id),eq(schema.signatures.signerRole,role))).limit(1);
          if(existing)throw alreadySigned;
          const [saved]=await tx.insert(schema.signatures).values({
            id,reportId:report.id,signerRole:role,signerName:input.signerName,signerEmail:input.signerEmail??null,storageKey:key,
            statement:input.statement??"I confirm that I have reviewed this inspection and am signing in my stated capacity.",
          }).returning();
          await tx.insert(schema.auditLog).values({id:newId("aud"),userId:context.user.id,entityType:"report",entityId:report.id,action:"signed",detail:`${role}: ${input.signerName}`});
          await tx.update(schema.reports).set({updatedAt:new Date(),pdfKey:null,pdfGeneratedAt:null}).where(eq(schema.reports.id,report.id));
          return saved;
        });
        return {...row,url};
      }catch(error){
        // Only remove this attempt's unique object on an explicit transaction abort.
        // An ambiguous connection failure could have happened after commit.
        if(error instanceof ORPCError)await deleteObject(key);
        throw error;
      }
    }),

  remove: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const [row] = await db.select().from(schema.signatures).where(eq(schema.signatures.id, input.id));
    if (!row) throw new ORPCError("NOT_FOUND");
    await loadReport(row.reportId, context.user.id, context.user.role);
    throw new ORPCError("CONFLICT",{message:"Signatures are kept on the original report. Create a redraft to sign again."});
  }),

  /**
   * Finalises a report: status becomes `signed` and `lockedAt` is stamped, after
   * which every mutation on the report, its rooms, items and photos is refused.
   */
  finalise: authed.input(z.object({ reportId: z.string() })).handler(async ({ input, context }) => {
    const report = await loadReport(input.reportId, context.user.id, context.user.role);
    if (report.lockedAt) return report;
    if(await latestShare(report.id))throw new ORPCError("CONFLICT",{message:"Complete the tenant review and use Finalise reviewed report on the inspection page."});
    const signed = await db
      .select()
      .from(schema.signatures)
      .where(eq(schema.signatures.reportId, report.id));
    const problem=finaliseProblem(report,signed);
    if(problem)throw new ORPCError("BAD_REQUEST",{message:problem});
    const finalisedAt = new Date();
    const pdf = report.type==="mid_term" ? null : await stageFinalInventoryPdf(report,finalisedAt);
    const branding = pdf ? pdf.resolvedLogoKey : await resolveReportLogo(report);
    const row = await db.transaction(async tx=>{
      const [current]=await tx.select({id:schema.reports.id}).from(schema.reports).where(eq(schema.reports.id,report.id)).for("update");
      if(!current||await latestShare(report.id,tx))return undefined;
      const [locked] = await tx.update(schema.reports)
        .set({
          reportLogo: branding,
          pdfKey: pdf?.key ?? null,
          pdfGeneratedAt: pdf ? finalisedAt : null,
          status: report.type==="mid_term"?"completed":"signed",
          lockedAt: finalisedAt,
          completedAt: report.completedAt ?? finalisedAt,
          updatedAt: new Date(),
        })
        .where(and(eq(schema.reports.id, report.id), isNull(schema.reports.lockedAt), eq(schema.reports.updatedAt, report.updatedAt)))
        .returning();
      if(locked && pdf) await persistReportGallery(pdf.gallery,tx);
      return locked;
    });
    if (!row) {
      // Nothing points to this attempt's unique key when the version check loses.
      if(pdf) await deleteObject(pdf.key).catch(()=>console.warn("DISCARDED_FINAL_PDF_CLEANUP_FAILED"));
      throw new ORPCError("CONFLICT", { message: "Report changed during signing. Reload and try again." });
    }
    await db.insert(schema.auditLog).values({
      id: newId("aud"),
      userId: context.user.id,
      entityType: "report",
      entityId: report.id,
      action: "locked",
      detail: `${signed.length} signature(s)`,
    });
    return row;
  }),
};
