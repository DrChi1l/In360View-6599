import { ORPCError } from "@orpc/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../database";
import * as schema from "../database/schema";
import { loadLogoBytes, loadLogoLightBytes } from "../lib/brand";
import { customReportLogoKey, reportPdfBrandingCurrent } from "../lib/domain";
import { resolveReportLogo } from "../lib/report-branding";
import { newId } from "../lib/ids";
import { buildReportPdf, type PdfReportData } from "../lib/pdf";
import { emailConfigured, sendEmail, escapeHtml } from "../lib/email";
import { getObjectBytes, presignGet, putObject } from "../lib/s3";
import { authed } from "../middleware/auth";
import { loadReport } from "./reports";

/** Collects everything the PDF builder needs for one report. */
export async function collectReportData(reportId: string): Promise<PdfReportData & { resolvedLogoKey: string | null }> {
  const [report] = await db.select().from(schema.reports).where(eq(schema.reports.id, reportId));
  const [property] = await db
    .select()
    .from(schema.properties)
    .where(eq(schema.properties.id, report.propertyId));

  const roomRows = await db
    .select()
    .from(schema.rooms)
    .where(eq(schema.rooms.reportId, reportId))
    .orderBy(schema.rooms.sortOrder);
  const itemRows = await db
    .select()
    .from(schema.items)
    .where(eq(schema.items.reportId, reportId))
    .orderBy(schema.items.sortOrder);
  const photoRows = await db
    .select()
    .from(schema.photos)
    .where(eq(schema.photos.reportId, reportId))
    .orderBy(schema.photos.sortOrder);
  const signatureRows = await db
    .select()
    .from(schema.signatures)
    .where(eq(schema.signatures.reportId, reportId));
  const meters = await db
    .select()
    .from(schema.meterReadings)
    .where(eq(schema.meterReadings.reportId, reportId));
  const keys = await db.select().from(schema.keySets).where(eq(schema.keySets.reportId, reportId));
  const alarms = await db
    .select()
    .from(schema.alarmChecks)
    .where(eq(schema.alarmChecks.reportId, reportId));

  let previousItems: PdfReportData["previousItems"] = {};
  if (report.baseReportId) {
    const baseItems = await db
      .select()
      .from(schema.items)
      .where(eq(schema.items.reportId, report.baseReportId));
    previousItems = Object.fromEntries(
      baseItems.map((i) => [
        i.id,
        { condition: i.condition, cleanliness: i.cleanliness, description: i.description },
      ]),
    );
  }

  const cover = report.type === "mid_term" ? photoRows.find(p => p.clientId === "mid-term-cover") : undefined;
  const resolvedLogoKey = await resolveReportLogo(report);
  const storageLogoKey = customReportLogoKey(resolvedLogoKey);
  const customLogo = storageLogoKey ? await getObjectBytes(storageLogoKey) : null;
  if (storageLogoKey && !customLogo) {
    throw new ORPCError("PRECONDITION_FAILED", { message: "The saved report logo could not be loaded. Please retry." });
  }
  return {
    report,
    resolvedLogoKey,
    property: cover ? { ...property, frontPhotoKey: cover.storageKey, frontPhotoThumbKey: cover.thumbKey } : property,
    rooms: roomRows.map((room) => ({
      id: room.id,
      roomType: room.roomType,
      name: room.name,
      condition: room.condition,
      cleanliness: room.cleanliness,
      notes: room.notes,
      items: itemRows.filter((i) => i.roomId === room.id),
    })),
    photos: photoRows.filter(p => p.id !== cover?.id).map((p) => ({
      id: p.id,
      roomId: p.roomId,
      itemId: p.itemId,
      meterId: p.meterId,
      keyId: p.keyId,
      alarmId: p.alarmId,
      caption: p.caption,
      createdAt: p.createdAt,
      storageKey: p.storageKey,
      thumbKey: p.thumbKey,
    })),
    signatures: signatureRows,
    meters,
    keys,
    alarms,
    previousItems,
    logoBytes: customLogo ?? await loadLogoBytes(),
    logoLightBytes: customLogo ?? await loadLogoLightBytes(),
    customLogo: Boolean(customLogo),
  };
}

async function storePdf(report: typeof schema.reports.$inferSelect) {
  let data: Awaited<ReturnType<typeof collectReportData>>;
  let bytes: Uint8Array;
  try {
    data = await collectReportData(report.id);
    bytes = await buildReportPdf(data);
  } catch (cause) {
    if (cause instanceof ORPCError) throw cause;
    const message = cause instanceof Error ? cause.message : "";
    // Do not expose report text, storage credentials or paths in error responses.
    console.error("PDF generation failed", { name: cause instanceof Error ? cause.name : "Unknown", category: /encode|WinAnsi/i.test(message) ? "unsupported-text" : /700-image/i.test(message) ? "photo-limit" : /logo/i.test(message) ? "branding" : "render" });
    throw new ORPCError("PRECONDITION_FAILED", { message:
      /700-image/i.test(message) ? "This inspection exceeds the 700-photo PDF limit. No evidence has been removed."
      : /logo/i.test(message) ? "The report logo could not be rendered. Check the saved logo and try again."
      : /encode|WinAnsi/i.test(message) ? "Some report text contains characters the PDF font cannot display. Check the notes and descriptions for unsupported symbols."
      : "The PDF could not be generated. The inspection data has not been changed. Please retry or contact support.",
      cause });
  }
  const layoutFolder = report.type === "mid_term" ? "mid-term-square/branding-v7/" : "branding-v7/";
  const key = `properties/${report.propertyId}/reports/${report.id}/${layoutFolder}${newId("pdf")}/${report.reference ?? report.id}.pdf`;
  try {
    await putObject(key, bytes, "application/pdf");
  } catch (error) {
    const detail = error instanceof Error ? error.name + " " + error.message : "";
    const message = /mime|content.?type|media.?type/i.test(detail)
      ? "PDF storage rejected the file type. Allow application/pdf on the inspection storage bucket."
      : /too.?large|size.?limit|EntityTooLarge/i.test(detail)
        ? "The PDF exceeds the storage bucket's file size limit."
        : "The PDF was generated but storage could not save it. Check the report bucket configuration.";
    throw new ORPCError("PRECONDITION_FAILED", { message, cause: error });
  }
  const saved = await db.update(schema.reports).set({ ...(data.resolvedLogoKey ? { reportLogo: data.resolvedLogoKey } : {}), pdfKey: key, pdfGeneratedAt: sql`now() at time zone 'utc'` })
    .where(and(eq(schema.reports.id, report.id), eq(schema.reports.updatedAt, report.updatedAt)))
    .returning({ generatedAt: schema.reports.pdfGeneratedAt });
  if (!saved.length) throw new ORPCError("CONFLICT", { message: "The inspection changed during export. Please retry." });
  return { key, generatedAt: saved[0].generatedAt, bytes };
}

export const documents = {
  /** Renders (or re-renders) the report PDF, stores it and returns a signed URL. */
  generate: authed.input(z.object({ reportId: z.string() })).handler(async ({ input, context }) => {
    const report = await loadReport(input.reportId, context.user.id, context.user.role);
    const { key, generatedAt, bytes } = await storePdf(report);
    await db.insert(schema.auditLog).values({
      id: newId("aud"),
      userId: context.user.id,
      entityType: "report",
      entityId: report.id,
      action: "pdf_generated",
    });

    return {
      key,
      url: await presignGet(key),
      downloadUrl: await presignGet(key, 3600, true),
      generatedAt,
      sizeBytes: bytes.byteLength,
    };
  }),

  /** The current PDF, if one has been generated. */
  url: authed.input(z.object({ reportId: z.string() })).handler(async ({ input, context }) => {
    const report = await loadReport(input.reportId, context.user.id, context.user.role);
    if (!report.pdfKey || !reportPdfBrandingCurrent(report, await resolveReportLogo(report))) return { url: null, generatedAt: null };
    return { url: await presignGet(report.pdfKey), generatedAt: report.pdfGeneratedAt };
  }),

  /** Emails the report PDF to the landlord, tenant or any other address. */
  email: authed
    .input(
      z.object({
        reportId: z.string(),
        to: z.array(z.string().email()).min(1).max(5),
        message: z.string().max(2000).optional().nullable(),
      }),
    )
    .handler(async ({ input, context }) => {
      const report = await loadReport(input.reportId, context.user.id, context.user.role);
      const [property] = await db
        .select()
        .from(schema.properties)
        .where(eq(schema.properties.id, report.propertyId));

      if (!emailConfigured()) throw new ORPCError("PRECONDITION_FAILED", {
        message: "Email is not configured for this deployment. Add RESEND_API_KEY in Vercel and redeploy.",
      });
      const fresh = report.pdfGeneratedAt && report.pdfGeneratedAt >= report.updatedAt;
      const layoutFolder = report.type === "mid_term" ? "mid-term-square/branding-v7/" : "branding-v7/";
      const useStored = reportPdfBrandingCurrent(report, await resolveReportLogo(report)) && (report.lockedAt || (report.pdfKey?.startsWith(`properties/${report.propertyId}/reports/${report.id}/${layoutFolder}`) && fresh));
      const key = useStored && report.pdfKey ? report.pdfKey : (await storePdf(report)).key;
      const attachmentUrl = await presignGet(key, 3600);
      const address = [property.addressLine1, property.city, property.postcode].filter(Boolean).join(", ");
      const label = report.type === "check_in" ? "Check-In" : report.type === "check_out" ? "Check-Out" : "Mid-Term";
      let providerId: string | undefined;
      try {
        const result = await sendEmail({
          to: input.to, replyTo: context.user.email,
          subject: `${label} report — ${address}`,
          html: `<p>Please find the ${label} report for ${escapeHtml(address)} attached.</p><p style="white-space:pre-wrap">${escapeHtml(input.message ?? "")}</p>`,
          attachments: [{ filename: `${report.reference ?? report.id}.pdf`, contentType: "application/pdf", path: attachmentUrl }],
        });
        providerId = result.id;
      } catch (cause) {
        throw new ORPCError("BAD_GATEWAY", { message: cause instanceof TypeError
          ? "Could not confirm submission with Resend. Check the sending logs before retrying."
          : cause instanceof Error ? cause.message : "The email provider could not accept the message.", cause });
      }
      await db.insert(schema.auditLog).values({
        id: newId("aud"),
        userId: context.user.id,
        entityType: "report",
        entityId: report.id,
        action: "emailed",
        detail: input.to.join(", ") + (providerId ? " · " + providerId : ""),
      }).catch(() => console.error("Could not log accepted report email", providerId));
      return { ok: true, sentTo: input.to, providerId };
    }),
};
