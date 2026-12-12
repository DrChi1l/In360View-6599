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
import { assertEditable, loadReport } from "./reports";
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
      if (report.lockedAt) {
        throw new ORPCError("CONFLICT", { message: "This report is locked and cannot be signed again." });
      }

      if(!signatureAllowed(report,input.signerRole))throw new ORPCError("CONFLICT",{message:report.type==="mid_term"?"Only an attending tenant may optionally sign a mid-term inspection.":"Complete the inventory before signing."});
      if(input.signerRole==="tenant"&&await latestShare(report.id))throw new ORPCError("CONFLICT",{message:"The tenant signs through their private review link."});
      const bytes = decodeSignature(input.imageBase64);
      const id = newId("sig");
      const key = `${report.userId}/properties/${report.propertyId}/reports/${report.id}/signatures/${id}.png`;
      await putObject(key, bytes, "image/png");

      // One signature per role — a re-sign replaces the previous one.
      const existing = await db
        .select()
        .from(schema.signatures)
        .where(eq(schema.signatures.reportId, report.id));
      const previous = existing.find((s) => s.signerRole === input.signerRole);
      if (previous) {
        await db.delete(schema.signatures).where(eq(schema.signatures.id, previous.id));
        await deleteObject(previous.storageKey);
      }

      await db.insert(schema.signatures).values({
        id,
        reportId: report.id,
        signerRole: input.signerRole,
        signerName: input.signerName,
        signerEmail: input.signerEmail ?? null,
        storageKey: key,
        statement:
          input.statement ??
          "I confirm that I have read this report and agree that it is an accurate record of the condition of the property on the date stated.",
      });

      await db.insert(schema.auditLog).values({
        id: newId("aud"),
        userId: context.user.id,
        entityType: "report",
        entityId: report.id,
        action: "signed",
        detail: `${input.signerRole}: ${input.signerName}`,
      });

      await db.update(schema.reports).set({ updatedAt: new Date(),pdfKey:null,pdfGeneratedAt:null }).where(eq(schema.reports.id, report.id));
      const [row] = await db.select().from(schema.signatures).where(eq(schema.signatures.id, id));
      return { ...row, url: await presignGet(row.storageKey) };
    }),

  remove: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const [row] = await db.select().from(schema.signatures).where(eq(schema.signatures.id, input.id));
    if (!row) throw new ORPCError("NOT_FOUND");
    const report = await loadReport(row.reportId, context.user.id, context.user.role);
    assertEditable(report);
    if(row.signerRole==="tenant"&&await latestShare(report.id))throw new ORPCError("CONFLICT",{message:"The tenant review signature is protected."});
    await db.delete(schema.signatures).where(eq(schema.signatures.id, input.id));
    await deleteObject(row.storageKey);
    await db.update(schema.reports).set({updatedAt:new Date(),pdfKey:null,pdfGeneratedAt:null}).where(eq(schema.reports.id,report.id));
    return { ok: true };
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
