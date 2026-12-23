import { reportTenantContacts } from "../lib/property-tenancy-matching";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../database";
import * as schema from "../database/schema";
import { loadLogoBytes, loadLogoLightBytes } from "../lib/brand";
import { reportPdfLayoutFolder, customReportLogoKey, reportPdfBrandingCurrent } from "../lib/domain";
import { resolveReportLogo } from "../lib/report-branding";
import { newId } from "../lib/ids";
import { buildReportPdf, IncompletePdfEvidence, type PdfReportData } from "../lib/pdf";
import { emailConfigured, sendEmail, escapeHtml } from "../lib/email";
import { storedPdfSize } from "../lib/pdf-work-queue";
import { getObjectBytes, headObjectSize, presignGet, putObject } from "../lib/s3";
import { adminOnly, authed } from "../middleware/auth";
import { loadReport } from "./reports";
import { tenantReviewRecord } from "../lib/tenant-review";
import {prepareReportGallery,persistReportGallery} from "../lib/report-gallery";
import { appliedReportTemplate } from "../lib/report-template-studio";
import { deliveryProblem } from "../lib/delivery-policy";

/** Collects everything the PDF builder needs for one report. */
export async function collectReportData(reportId: string): Promise<PdfReportData & { resolvedLogoKey: string | null }> {
  const [report] = await db.select().from(schema.reports).where(eq(schema.reports.id, reportId));
  if (!report) throw new ORPCError("NOT_FOUND", { message: "Inspection not found." });
  const [property] = await db
    .select()
    .from(schema.properties)
    .where(eq(schema.properties.id, report.propertyId));
  if (!property) throw new ORPCError("PRECONDITION_FAILED", { message: "The inspection property record is unavailable." });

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
    .orderBy(schema.photos.sortOrder,schema.photos.id);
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

  // Read the start date only from the tenancy expressly linked to this
  // inspection and property; don't infer it from the visit date.
  const [tenancy] = report.type === "check_in" && report.tenancyId
    ? await db.select({ startDate: schema.propertyTenancies.startDate })
      .from(schema.propertyTenancies)
      .where(and(eq(schema.propertyTenancies.id, report.tenancyId), eq(schema.propertyTenancies.propertyId, report.propertyId)))
    : [];

  const cover = report.type === "mid_term" ? photoRows.find(p => p.clientId === "mid-term-cover") : undefined;
  const resolvedLogoKey = await resolveReportLogo(report);
  const storageLogoKey = customReportLogoKey(resolvedLogoKey);
  const customLogo = storageLogoKey ? await getObjectBytes(storageLogoKey) : null;
  if (storageLogoKey && !customLogo) {
    throw new ORPCError("PRECONDITION_FAILED", { message: "The saved report logo could not be loaded. Please retry." });
  }
  return {
    report: { ...report, tenancyStartDate: tenancy?.startDate ?? null },
    resolvedLogoKey,
    reportTemplate: await appliedReportTemplate(report.id),
    property: { ...property, ...reportTenantContacts(report, property), ...(cover ? { frontPhotoKey: cover.storageKey, frontPhotoThumbKey: cover.thumbKey } : {}) },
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
      captureTime: p.captureTime,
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
    brandLogoBytes: customLogo && (report.type === "check_in" || report.type === "inventory_only") ? await loadLogoBytes() : null,
  };
}

function pdfFailure(stage: string, reference: string, cause: unknown, hint: string) {
  if (cause instanceof ORPCError) return cause;
  console.error("PDF_EXPORT_FAILURE", { reference, stage, kind: cause instanceof Error ? cause.name : "Unknown" });
  return new ORPCError("PRECONDITION_FAILED", { message: hint + " (PDF-" + stage + " / " + reference + ").", cause });
}

type ReportRow = typeof schema.reports.$inferSelect;
type ExportOptions = {clerkCopy?:boolean;strictSignatures?:boolean};

async function stageReportPdf(report: ReportRow, options:ExportOptions, finalisedAt?:Date) {
  const reference = crypto.randomUUID().slice(0,8);
  const start = performance.now();
  console.info("PDF_EXPORT_START", { reference, type: report.type });
  let data: Awaited<ReturnType<typeof collectReportData>>;
  try { data = await collectReportData(report.id); }
  catch(cause) { throw pdfFailure("DATA",reference,cause,"Inspection data could not be loaded"); }
  if (finalisedAt) data.report = {...data.report, status:"signed", lockedAt:finalisedAt};
  const gallery=prepareReportGallery(data);
  const collected = performance.now();
  let bytes: Uint8Array;
  try { bytes = await buildReportPdf({...data, ...options,galleryUrl:gallery?.url},getObjectBytes,report.type==="mid_term" || !!report.lockedAt || !!options.strictSignatures || !!finalisedAt); }
  catch(cause) {
    if (cause instanceof IncompletePdfEvidence) {
      const shown=cause.references.slice(0,8).join(", ");
      const extra=cause.references.length>8?" and "+(cause.references.length-8)+" more":"";
      console.warn("PDF_EXPORT_MISSING_EVIDENCE",{reference,count:cause.references.length});
      throw new ORPCError("PRECONDITION_FAILED",{message:"No new PDF was saved. "+cause.references.length+" photo(s) could not be included ("+shown+extra+"). Check those photos in the report and sync any pending uploads, then generate again. (PDF-"+reference+")."});
    }
    const message = cause instanceof Error ? cause.message : "";
    const hint = /700-image/i.test(message) ? "The inspection exceeds the 700-photo PDF limit"
      : /logo/i.test(message) ? "The report logo could not be rendered"
      : /encode|WinAnsi/i.test(message) ? "Report text contains characters unsupported by the PDF font"
      : "The PDF layout could not be rendered";
    throw pdfFailure("RENDER",reference,cause,hint);
  }
  const rendered = performance.now();
  console.info("PDF_EXPORT_RENDERED",{reference,bytes:bytes.byteLength,collectMs:Math.round(collected-start),renderMs:Math.round(rendered-collected)});
  const layoutFolder = reportPdfLayoutFolder(report.type);
  const key = `properties/${report.propertyId}/reports/${report.id}/${layoutFolder}${newId("pdf")}/${report.reference ?? report.id}.pdf`;
  try { await putObject(key, bytes, "application/pdf"); }
  catch(cause) { throw pdfFailure("STORAGE",reference,cause, /EntityTooLarge/i.test(cause instanceof Error?cause.name:"")?"The report exceeds the storage file-size limit even after PDF compression":"The PDF was rendered but storage could not save it"); }
  const stored = performance.now();
  console.info("PDF_EXPORT_STORED",{reference,uploadMs:Math.round(stored-rendered)});
  return {reference,start,stored,key,bytes,gallery,resolvedLogoKey:data.resolvedLogoKey};
}

/** Save a complete signed PDF before applying the report lock. */
export function stageFinalInventoryPdf(report: ReportRow, finalisedAt:Date) {
  return stageReportPdf(report,{strictSignatures:true},finalisedAt);
}

async function storePdf(report: ReportRow, options:ExportOptions={}) {
  const {reference,start,stored,key,bytes,gallery,resolvedLogoKey} = await stageReportPdf(report,options);
  let url: string, downloadUrl: string;
  try { [url,downloadUrl] = await Promise.all([presignGet(key),presignGet(key,3600,true)]); }
  catch(cause) { throw pdfFailure("LINK",reference,cause,"The PDF was created but a secure download link could not be issued"); }
  let saved: {generatedAt: Date | null}[];
  try {
    saved = await db.transaction(async tx=>{
      const rows=await tx.update(schema.reports).set({ ...(resolvedLogoKey ? { reportLogo: resolvedLogoKey } : {}), pdfKey: key, pdfGeneratedAt: sql`now() at time zone 'utc'` })
      .where(and(eq(schema.reports.id, report.id), eq(schema.reports.updatedAt, report.updatedAt)))
      .returning({ generatedAt: schema.reports.pdfGeneratedAt });
      if(rows.length)await persistReportGallery(gallery,tx);
      return rows;
    });
  } catch(cause) { throw pdfFailure("SAVE",reference,cause,"The PDF was created but the report record could not be updated"); }
  if(!saved.length) throw new ORPCError("CONFLICT",{message:"The inspection changed during export. Please retry."});
  const done = performance.now();
  console.info("PDF_EXPORT_COMPLETE",{reference,saveAndLinkMs:Math.round(done-stored),totalMs:Math.round(done-start)});
  return {key,generatedAt:saved[0].generatedAt,bytes,url,downloadUrl};
}

const publicationType = "report_publication";
const publicationId = (reportId:string, clientId:string) => "publication:" + reportId + ":" + clientId;
const clientRoles = ["agency","landlord"];
const clientFields = {id:schema.profiles.id,name:schema.profiles.name,email:schema.profiles.email,companyName:schema.profiles.companyName,role:schema.profiles.role};

export const documents = {
  galleryStatus:authed.input(z.object({reportId:z.string()})).handler(async({input,context})=>{
    const report=await loadReport(input.reportId,context.user.id,context.user.role);
    if(report.userId!==context.user.id)throw new ORPCError("FORBIDDEN");
    const [row]=await db.select({count:sql<number>`count(*)::int`}).from(schema.reportPhotoGalleries).where(and(eq(schema.reportPhotoGalleries.reportId,report.id),sql`${schema.reportPhotoGalleries.revokedAt} is null`));
    return {active:row?.count??0};
  }),
  revokeGalleries:authed.input(z.object({reportId:z.string()})).handler(async({input,context})=>{
    const report=await loadReport(input.reportId,context.user.id,context.user.role);
    if(report.userId!==context.user.id)throw new ORPCError("FORBIDDEN");
    await db.update(schema.reportPhotoGalleries).set({revokedAt:new Date()}).where(and(eq(schema.reportPhotoGalleries.reportId,report.id),sql`${schema.reportPhotoGalleries.revokedAt} is null`));
    return {ok:true};
  }),
  clients: adminOnly.handler(async () => db.select(clientFields).from(schema.profiles)
    .where(and(inArray(schema.profiles.role,clientRoles),eq(schema.profiles.disabled,false)))
    .orderBy(schema.profiles.companyName,schema.profiles.name)),

  publications: adminOnly.input(z.object({reportId:z.string()})).handler(async ({input,context}) => {
    const report=await loadReport(input.reportId,context.user.id,context.user.role);
    if(report.userId!==context.user.id) throw new ORPCError("FORBIDDEN");
    return db.select({clientId:schema.auditLog.userId,at:schema.auditLog.createdAt})
      .from(schema.auditLog).where(and(eq(schema.auditLog.entityType,publicationType),eq(schema.auditLog.entityId,report.id)));
  }),

  publish: adminOnly.input(z.object({reportId:z.string(),clientId:z.string().uuid()})).handler(async ({input,context}) => {
    const report=await loadReport(input.reportId,context.user.id,context.user.role);
    if(report.userId!==context.user.id) throw new ORPCError("FORBIDDEN");
    const [recipient]=await db.select(clientFields).from(schema.profiles).where(and(eq(schema.profiles.id,input.clientId),
      inArray(schema.profiles.role,clientRoles),eq(schema.profiles.disabled,false)));
    if(!recipient) throw new ORPCError("NOT_FOUND",{message:"Choose an active agency or landlord account."});
    const review=await tenantReviewRecord(report.id);
    if(!report.lockedAt||(report.status!=="signed"&&!(report.type==="mid_term"&&report.status==="completed")&&!(review?.status==="deadline_passed"&&review.finalRecord))) throw new ORPCError("CONFLICT",{message:"Finalise and lock the report before publishing."});
    const signatures=await db.select().from(schema.signatures).where(eq(schema.signatures.reportId,report.id));
    const effective=review?.status==="submitted"&&review.signatureKey?[...signatures.filter(s=>s.signerRole!=="tenant"),{signerRole:"tenant"}]:signatures;
    const state=review?.status==="deadline_passed"&&review.finalRecord?"finalised_no_response":review?.status==="submitted"&&review.finalRecord?"finalised":review?.status??null;
    const problem=deliveryProblem(report,effective,"final",state);
    if(problem) throw new ORPCError("CONFLICT",{message:problem});
    const key=review?.status==="submitted"||review?.status==="deadline_passed"?review.finalRecord?.key
      : report.type==="mid_term" && !reportPdfBrandingCurrent(report,await resolveReportLogo(report)) ? null : report.pdfKey;
    const finalKey=key??(await storePdf(report,{strictSignatures:report.type!=="mid_term"})).key;
    if(!await getObjectBytes(finalKey)) throw new ORPCError("PRECONDITION_FAILED",{message:"The final PDF is unavailable."});
    await db.transaction(async tx=>{
      await tx.insert(schema.auditLog).values({id:publicationId(report.id,recipient.id),userId:recipient.id,
        entityType:publicationType,entityId:report.id,action:"active",detail:finalKey})
        .onConflictDoUpdate({target:schema.auditLog.id,set:{detail:finalKey,createdAt:new Date()}});
      await tx.insert(schema.auditLog).values({id:newId("aud"),userId:context.user.id,entityType:"report",entityId:report.id,action:"published",detail:recipient.id});
    });
    return {ok:true};
  }),

  revokePublication: adminOnly.input(z.object({reportId:z.string(),clientId:z.string().uuid()})).handler(async ({input,context})=>{
    const report=await loadReport(input.reportId,context.user.id,context.user.role);
    if(report.userId!==context.user.id) throw new ORPCError("FORBIDDEN");
    await db.transaction(async tx=>{
      await tx.delete(schema.auditLog).where(and(eq(schema.auditLog.id,publicationId(report.id,input.clientId)),eq(schema.auditLog.entityType,publicationType)));
      await tx.insert(schema.auditLog).values({id:newId("aud"),userId:context.user.id,entityType:"report",entityId:report.id,action:"publication_revoked",detail:input.clientId});
    });
    return {ok:true};
  }),

  sharedReports: authed.handler(async ({context})=>{
    if(!clientRoles.includes(context.user.role??"")) return [];
    return db.select({id:schema.reports.id,type:schema.reports.type,reference:schema.reports.reference,
      inspectionDate:schema.reports.inspectionDate,addressLine1:schema.properties.addressLine1,
      postcode:schema.properties.postcode,publishedAt:schema.auditLog.createdAt})
      .from(schema.auditLog).innerJoin(schema.reports,eq(schema.reports.id,schema.auditLog.entityId))
      .innerJoin(schema.properties,eq(schema.properties.id,schema.reports.propertyId))
      .where(and(eq(schema.auditLog.entityType,publicationType),eq(schema.auditLog.userId,context.user.id),
        eq(schema.auditLog.action,"active"),sql`(${schema.reports.status} = 'signed' or (${schema.reports.type} = 'mid_term' and ${schema.reports.status} = 'completed'))`,sql`${schema.reports.lockedAt} is not null`))
      .orderBy(desc(schema.auditLog.createdAt));
  }),

  sharedDownload: authed.input(z.object({reportId:z.string()})).handler(async ({input,context})=>{
    if(!clientRoles.includes(context.user.role??"")) throw new ORPCError("FORBIDDEN");
    const [grant]=await db.select({key:schema.auditLog.detail}).from(schema.auditLog)
      .innerJoin(schema.reports,eq(schema.reports.id,schema.auditLog.entityId))
      .where(and(eq(schema.auditLog.id,publicationId(input.reportId,context.user.id)),eq(schema.auditLog.entityType,publicationType),
        eq(schema.auditLog.userId,context.user.id),eq(schema.auditLog.action,"active"),sql`(${schema.reports.status} = 'signed' or (${schema.reports.type} = 'mid_term' and ${schema.reports.status} = 'completed'))`,sql`${schema.reports.lockedAt} is not null`));
    if(!grant?.key) throw new ORPCError("NOT_FOUND");
    return {url:await presignGet(grant.key,60,true)};
  }),

  deliveryHistory: adminOnly.input(z.object({reportId:z.string()})).handler(async ({input,context})=>{
    const report=await loadReport(input.reportId,context.user.id,context.user.role);
    if(report.userId!==context.user.id) throw new ORPCError("FORBIDDEN");
    return db.select({id:schema.auditLog.id,action:schema.auditLog.action,detail:schema.auditLog.detail,at:schema.auditLog.createdAt})
      .from(schema.auditLog).where(and(eq(schema.auditLog.entityType,"report"),eq(schema.auditLog.entityId,report.id),
      inArray(schema.auditLog.action,["published","publication_revoked","emailed","emailed_clerk_copy"]))).orderBy(desc(schema.auditLog.createdAt)).limit(50);
  }),
  /** Renders (or re-renders) the report PDF, stores it and returns a signed URL. */
  generate: authed.input(z.object({ reportId: z.string() })).handler(async ({ input, context }) => {
    const report = await loadReport(input.reportId, context.user.id, context.user.role);
    const review=await tenantReviewRecord(report.id);
    if((review?.status==="submitted"||review?.status==="deadline_passed")&&review.finalRecord){
      const key=review.finalRecord.key;
      const sizeBytes=await storedPdfSize(key,{head:headObjectSize,read:getObjectBytes});
      if(sizeBytes===null)throw new ORPCError("PRECONDITION_FAILED",{message:"The final signed PDF is unavailable. Contact support."});
      return {key,url:await presignGet(key),downloadUrl:await presignGet(key,3600,true),generatedAt:new Date(review.finalRecord.at),sizeBytes};
    }
    if(report.lockedAt&&report.pdfKey&&(report.type!=="mid_term"||reportPdfBrandingCurrent(report,await resolveReportLogo(report)))){
      const sizeBytes=await storedPdfSize(report.pdfKey,{head:headObjectSize,read:getObjectBytes});
      if(sizeBytes===null)throw new ORPCError("PRECONDITION_FAILED",{message:"The signed PDF is unavailable. Contact support."});
      return {key:report.pdfKey,url:await presignGet(report.pdfKey),downloadUrl:await presignGet(report.pdfKey,3600,true),generatedAt:report.pdfGeneratedAt,sizeBytes};
    }
    const { key, generatedAt, bytes, url, downloadUrl } = await storePdf(report,{strictSignatures:!!report.lockedAt&&report.type!=="mid_term"});
    await db.insert(schema.auditLog).values({
      id: newId("aud"),
      userId: context.user.id,
      entityType: "report",
      entityId: report.id,
      action: "pdf_generated",
    }).catch(() => console.warn("PDF_EXPORT_AUDIT_FAILED"));

    return {
      key,
      url,
      downloadUrl,
      generatedAt,
      sizeBytes: bytes.byteLength,
    };
  }),

  /** The current PDF, if one has been generated. */
  url: authed.input(z.object({ reportId: z.string() })).handler(async ({ input, context }) => {
    const report = await loadReport(input.reportId, context.user.id, context.user.role);
    if (!report.pdfKey || !reportPdfBrandingCurrent(report, await resolveReportLogo(report)) || (!report.lockedAt&&(!report.pdfGeneratedAt||report.pdfGeneratedAt<report.updatedAt))) return { url: null, generatedAt: null };
    return { url: await presignGet(report.pdfKey), generatedAt: report.pdfGeneratedAt };
  }),

  /** Emails the report PDF to the landlord, tenant or any other address. */
  email: authed
    .input(
      z.object({
        reportId: z.string(),
        to: z.array(z.string().email()).min(1).max(5),
        message: z.string().max(2000).optional().nullable(),
        subject: z.string().trim().min(1).max(200).regex(/^[^\r\n]+$/).optional(),
        mode: z.enum(["final","clerk_copy"]).default("final"),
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
      const review=await tenantReviewRecord(report.id);
      const signatures=await db.select().from(schema.signatures).where(eq(schema.signatures.reportId,report.id));
      const effective=review?.status==="submitted"&&review.signatureKey?[...signatures.filter(s=>s.signerRole!=="tenant"),{signerRole:"tenant"}]:signatures;
      const reviewState=review?.status==="deadline_passed"&&review.finalRecord?"finalised_no_response":review?.status==="submitted"&&review.finalRecord?"finalised":review?.status??null;
      const problem=deliveryProblem(report,effective,input.mode,reviewState);
      if(problem)throw new ORPCError("CONFLICT",{message:problem});
      const finalKey=review?.status==="submitted"||review?.status==="deadline_passed"?review.finalRecord?.key:null;
      const fresh = report.pdfGeneratedAt && report.pdfGeneratedAt >= report.updatedAt;
      const layoutFolder = reportPdfLayoutFolder(report.type);
      const useStored = reportPdfBrandingCurrent(report, await resolveReportLogo(report)) && (report.lockedAt || (report.pdfKey?.startsWith(`properties/${report.propertyId}/reports/${report.id}/${layoutFolder}`) && fresh));
      // Explicit clerk-only delivery never reuses an old PDF that might imply agreement.
      const key = finalKey ?? (input.mode==="clerk_copy" ? (await storePdf(report,{clerkCopy:true,strictSignatures:true})).key : useStored && report.pdfKey ? report.pdfKey : (await storePdf(report,{strictSignatures:report.type!=="mid_term"})).key);
      const attachmentUrl = await presignGet(key, 3600);
      const address = [property.addressLine1, property.city, property.postcode].filter(Boolean).join(", ");
      const label = report.type === "check_in" ? "Check-In" : report.type === "check_out" ? "Check-Out" : report.type === "inventory_only" ? "Inventory Only" : "Mid-Term";
      let providerId: string | undefined;
      try {
        const result = await sendEmail({
          to: input.to, replyTo: context.user.email,
          subject: input.subject ?? `${label} report${input.mode==="clerk_copy"?" (clerk-signed copy)":""} — ${address}`,
          html: `<p>Please find the ${label} report for ${escapeHtml(address)} attached.</p>${reviewState==="finalised_no_response"?"<p>The review period ended without a tenant signature. No tenant agreement is implied.</p>":input.mode==="clerk_copy"?"<p>The clerk has signed; no tenant signature or agreement is recorded.</p>":""}<p style="white-space:pre-wrap">${escapeHtml(input.message ?? "")}</p>`,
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
        action: input.mode==="clerk_copy"?"emailed_clerk_copy":"emailed",
        detail: input.to.join(", ") + (providerId ? " · " + providerId : ""),
      }).catch(() => console.error("Could not log accepted report email", providerId));
      return { ok: true, sentTo: input.to, providerId };
    }),
};
