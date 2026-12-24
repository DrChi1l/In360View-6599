import { confirmedOverall } from "../../shared/overall-assessment";
import { CONDITIONS, CLEANLINESS } from "../lib/domain";
import { latestShare } from "../lib/tenant-store";
import { canRedraftReport, planReportRevision, reportRevisionType } from "../lib/report-revision";
import { deleteDetachedPhotoObjects, reportPhotoPins } from "../lib/report-photo-retention";
import { mapPdfWork } from "../lib/pdf-work-queue";
import { activeReport, archiveRow, isReportArchived, reportArchiveId, reportArchiveType, restoredReport } from "../lib/report-archive";
import { reportTenantContacts } from "../lib/property-tenancy-matching";
import { tenantReviewRecord } from "../lib/tenant-review";
import { resolveReportLogo } from "../lib/report-branding";
import { reportPdfBrandingCurrent } from "../lib/domain";
import { cleanLogoPng } from "../lib/logo-upload";
import { midTermOnlyRole, chooseReportLogo, customReportLogoKey, ownsRecord, validPhotoObjectKey } from "../lib/domain";
import { ORPCError } from "@orpc/server";
import { and, or, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../database";
import * as schema from "../database/schema";
import { midTermSections, checklistRoomType } from "../lib/mid-term";
import { suggestedRooms, templateFor } from "../lib/domain";
import { newId, newReference } from "../lib/ids";
import { cleanTenantImage } from "../lib/tenant-image";
import { assertStoredReportPhoto, deleteObject, presignGet, putObject } from "../lib/s3";
import { authed } from "../middleware/auth";
import { assertPropertyAccess } from "./properties";

export async function loadReport(reportId: string, userId: string, role?: string | null) {
  const [report] = await db.select().from(schema.reports).where(eq(schema.reports.id, reportId));
  if (!report) throw new ORPCError("NOT_FOUND", { message: "Report not found" });
  if (!ownsRecord({id:userId,role},report.userId)) throw new ORPCError("FORBIDDEN");
  return report;
}

export function assertEditable(report: typeof schema.reports.$inferSelect) {
  if (report.lockedAt) {
    throw new ORPCError("CONFLICT", { message: "This report is signed and locked. Changes are not allowed." });
  }
}

/** Ids the app and the website choose for meters, keys and alarms (kept so their photos stay attached). */
const rowId = z.string().regex(/^[a-z]{3}_[A-Za-z0-9]{8,40}$/);

type RowTable = typeof schema.meterReadings | typeof schema.keySets | typeof schema.alarmChecks;

/**
 * Saves the full list of meters, keys or alarms for a report. Rows keep their id when they
 * already exist, so photos attached to them stay; rows left out are removed together with
 * their photographs.
 */
async function syncRows(
  reportId: string,
  table: RowTable,
  photoColumn: "meterId" | "keyId" | "alarmId",
  prefix: string,
  rows: ({ id?: string } & Record<string, unknown>)[],
) {
  const existing = (await db.select({ id: table.id }).from(table).where(eq(table.reportId, reportId))) as { id: string }[];
  const existingIds = new Set(existing.map((r) => r.id));
  const keep = new Set<string>();
  const prepared = rows.map((row) => {
    const { id, ...values } = row;
    const finalId = id && !keep.has(id) ? id : newId(prefix);
    keep.add(finalId);
    return { id: finalId, values };
  });

  const removed = existing.filter((r) => !keep.has(r.id)).map((r) => r.id);
  if (removed.length) {
    const gone = await db.delete(schema.photos)
      .where(and(eq(schema.photos.reportId, reportId), inArray(schema.photos[photoColumn], removed)))
      .returning({key:schema.photos.storageKey,thumb:schema.photos.thumbKey});
    await deleteDetachedPhotoObjects(gone.flatMap(p => [p.key,p.thumb]));
    await db.delete(table).where(and(eq(table.reportId, reportId), inArray(table.id, removed)));
  }
  for (const { id, values } of prepared) {
    if (existingIds.has(id)) {
      await db.update(table).set(values as never).where(and(eq(table.reportId, reportId), eq(table.id, id)));
    } else {
      await db.insert(table).values({ id, reportId, ...values } as never);
    }
  }
}

async function seedRoomsFromTemplates(
  reportId: string,
  roomDefs: { type: string; name: string }[],
) {
  let roomOrder = 0;
  for (const def of roomDefs) {
    const roomId = newId("rm");
    await db.insert(schema.rooms).values({
      id: roomId,
      reportId,
      name: def.name,
      roomType: def.type,
      sortOrder: roomOrder++,
    });
    const template = templateFor(def.type);
    const itemNames = template?.items ?? [];
    if (itemNames.length) {
      await db.insert(schema.items).values(
        itemNames.map((name, i) => ({
          id: newId("itm"),
          roomId,
          reportId,
          name,
          sortOrder: i,
        })),
      );
    }
  }
}

/** Copy the room/item structure of a check-in into a new check-out report. */
async function copyStructureFromReport(sourceReportId: string, targetReportId: string) {
  const sourceRooms = await db
    .select()
    .from(schema.rooms)
    .where(eq(schema.rooms.reportId, sourceReportId))
    .orderBy(schema.rooms.sortOrder);
  const sourceItems = await db
    .select()
    .from(schema.items)
    .where(eq(schema.items.reportId, sourceReportId))
    .orderBy(schema.items.sortOrder);

  for (const room of sourceRooms) {
    const roomId = newId("rm");
    await db.insert(schema.rooms).values({
      id: roomId,
      reportId: targetReportId,
      name: room.name,
      roomType: room.roomType,
      sortOrder: room.sortOrder,
    });
    const roomItems = sourceItems.filter((i) => i.roomId === room.id);
    if (roomItems.length) {
      await db.insert(schema.items).values(
        roomItems.map((item) => ({
          id: newId("itm"),
          roomId,
          reportId: targetReportId,
          name: item.name,
          sortOrder: item.sortOrder,
          quantity: item.quantity,
          previousItemId: item.id,
          changeStatus: "unchanged" as const,
        })),
      );
    }
  }
}

function midTermAccess(user: { id: string; role?: string | null; email: string }) {
  const owns = eq(schema.properties.userId, user.id);
  if (user.role === "agency") return or(owns, eq(schema.properties.agencyUserId, user.id));
  if (user.role === "landlord" && user.email.trim()) {
    return or(owns, sql`lower(trim(${schema.properties.landlordEmail})) = ${user.email.trim().toLowerCase()}`);
  }
  return owns;
}

async function activeRevision(reader: Pick<typeof db,"select">, sourceId:string, ownerId:string) {
  const [existing] = await reader.select({id:schema.reports.id,reference:schema.reports.reference}).from(schema.auditLog)
    .innerJoin(schema.reports,eq(schema.reports.id,schema.auditLog.entityId)).where(and(
      eq(schema.auditLog.entityType,reportRevisionType),eq(schema.auditLog.action,"created"),
      eq(schema.auditLog.detail,sourceId),eq(schema.auditLog.userId,ownerId),
      eq(schema.reports.userId,ownerId),eq(schema.reports.status,"draft"),activeReport,
    )).orderBy(desc(schema.reports.createdAt)).limit(1);
  return existing;
}

export const reports = {
  midTermProperties: authed.handler(async ({ context }) =>
    db.select({ id: schema.properties.id, addressLine1: schema.properties.addressLine1, postcode: schema.properties.postcode })
      .from(schema.properties).where(and(midTermAccess(context.user), eq(schema.properties.archived, false)))
      .orderBy(asc(schema.properties.addressLine1), asc(schema.properties.id))
  ),
  list: authed
    .input(
      z
        .object({
          propertyId: z.string().optional(),
          type: z.enum(["check_in", "check_out", "mid_term", "inventory_only"]).optional(),
          status: z.enum(["draft", "completed", "signed"]).optional(),
          from: z.number().optional(),
          to: z.number().optional(),
          limit: z.number().int().min(1).max(200).default(100),
          mobileWorkspace: z.boolean().optional(),
        })
        .default({ limit: 100 }),
    )
    .handler(async ({ input, context }) => {
      const where = [eq(schema.reports.userId, context.user.id)];
      if (input.mobileWorkspace) where.push(activeReport);
      if (input.propertyId) where.push(eq(schema.reports.propertyId, input.propertyId));
      if (input.type) where.push(eq(schema.reports.type, input.type));
      if (input.status) where.push(eq(schema.reports.status, input.status));
      if (input.from) where.push(gte(schema.reports.inspectionDate, new Date(input.from)));
      if (input.to) where.push(lte(schema.reports.inspectionDate, new Date(input.to)));

      const rows = await db
        .select({
          report: schema.reports,
          property: schema.properties,
          photoCount: sql<number>`(select count(*) from photos where photos.report_id = reports.id)`,
          roomCount: sql<number>`(select count(*) from rooms where rooms.report_id = reports.id)`,
          completedRooms: sql<number>`(select count(*) from rooms where rooms.report_id = reports.id and rooms.completed = true)`,
          signatureCount: sql<number>`(select count(*) from signatures where signatures.report_id = reports.id)`,
        })
        .from(schema.reports)
        .innerJoin(schema.properties, eq(schema.properties.id, schema.reports.propertyId))
        .where(where.length ? and(...where) : undefined)
        .orderBy(desc(schema.reports.updatedAt))
        .limit(input.limit);

      return rows.map((r) => ({
        ...r.report,
        photoCount: Number(r.photoCount ?? 0),
        roomCount: Number(r.roomCount ?? 0),
        completedRooms: Number(r.completedRooms ?? 0),
        signatureCount: Number(r.signatureCount ?? 0),
        property: {
          id: r.property.id,
          addressLine1: r.property.addressLine1,
          postcode: r.property.postcode,
          reference: r.property.reference,
          city: r.property.city,
          tenantName: reportTenantContacts(r.report, r.property).tenantName,
          landlordName: r.property.landlordName,
        },
      }));
    }),

  /** Full report tree — rooms, items and photo metadata (thumbnails presigned). */
  get: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const report = await loadReport(input.id, context.user.id, context.user.role);
    const [[property],roomRows,itemRows,photoRows,signatureRows,meters,keys,alarms] = await Promise.all([
      db
      .select()
      .from(schema.properties)
      .where(eq(schema.properties.id, report.propertyId)),
      db
      .select()
      .from(schema.rooms)
      .where(eq(schema.rooms.reportId, report.id))
      .orderBy(schema.rooms.sortOrder,schema.rooms.id),
      db
      .select()
      .from(schema.items)
      .where(eq(schema.items.reportId, report.id))
      .orderBy(schema.items.sortOrder,schema.items.id),
      db
      .select({
        id: schema.photos.id,
        clientId: schema.photos.clientId,
        roomId: schema.photos.roomId,
        itemId: schema.photos.itemId,
        meterId: schema.photos.meterId,
        keyId: schema.photos.keyId,
        alarmId: schema.photos.alarmId,
        thumbKey: schema.photos.thumbKey,
        storageKey: schema.photos.storageKey,
        caption: schema.photos.caption,
        sortOrder: schema.photos.sortOrder,
        width: schema.photos.width,
        height: schema.photos.height,
        createdAt: schema.photos.createdAt,
      })
      .from(schema.photos)
      .where(eq(schema.photos.reportId, report.id))
      .orderBy(schema.photos.sortOrder,schema.photos.id),
      db
      .select()
      .from(schema.signatures)
      .where(eq(schema.signatures.reportId, report.id)),
      db
      .select()
      .from(schema.meterReadings)
      .where(eq(schema.meterReadings.reportId, report.id)),
      db.select().from(schema.keySets).where(eq(schema.keySets.reportId, report.id)),
      db
      .select()
      .from(schema.alarmChecks)
      .where(eq(schema.alarmChecks.reportId, report.id))
    ]);

    // Previous check-in data for a check-out comparison.
    let previousItems: Record<string, { condition: string | null; cleanliness: string | null; description: string | null }> = {};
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

    const coverRow = report.type === "mid_term" ? photoRows.find(p => p.clientId === "mid-term-cover") : undefined;
    const photos = await Promise.all(
      photoRows.filter(p => p.id !== coverRow?.id).map(async (p) => {
        const [thumbUrl,fullUrl]=await Promise.all([presignGet(p.thumbKey??p.storageKey),presignGet(p.storageKey)]);
        return {
        id: p.id,
        roomId: p.roomId,
        itemId: p.itemId,
        meterId: p.meterId,
        keyId: p.keyId,
        alarmId: p.alarmId,
        caption: p.caption,
        sortOrder: p.sortOrder,
        width: p.width,
        height: p.height,
        thumbUrl,
        fullUrl,
      };}),
    );

    const [review,[revision]] = await Promise.all([
      tenantReviewRecord(report.id),
      db.select({id:schema.reports.id,reference:schema.reports.reference}).from(schema.auditLog)
        .innerJoin(schema.reports,eq(schema.reports.id,schema.auditLog.detail)).where(and(
          eq(schema.auditLog.entityType,reportRevisionType),eq(schema.auditLog.action,"created"),eq(schema.auditLog.entityId,report.id),
          eq(schema.auditLog.userId,report.userId),eq(schema.reports.userId,report.userId),
        )).limit(1),
    ]);
    const signedRows=signatureRows.filter(s=>!review||s.signerRole!=="tenant");
    if(review?.status==="submitted"&&review.signatureKey)signedRows.push({id:"tenant-review:"+review.shareId,reportId:report.id,signerRole:"tenant",signerName:review.name,signerEmail:review.sentTo,statement:review.declaration,signedAt:new Date(review.submittedAt!),storageKey:review.signatureKey,ipAddress:null});
    const resolvedLogo = await resolveReportLogo(report);
    const logoKey = customReportLogoKey(resolvedLogo);
    return {
      report,
      revisionOf: revision ?? null,
      tenantReviewStatus: review?.status ?? null,
      canRedraft: report.userId === context.user.id && canRedraftReport(report,signatureRows.length>0,!!review),
      property: { ...property, ...reportTenantContacts(report, property) },
      rooms: roomRows.map((room) => ({
        ...room,
        items: itemRows.filter((i) => i.roomId === room.id),
        photoCount: photos.filter((p) => p.roomId === room.id).length,
      })),
      photos,
      signatures: await Promise.all(
        signedRows.map(async (s) => ({ ...s, url: await presignGet(s.storageKey) })),
      ),
      meters,
      keys,
      alarms,
      previousItems,
      /**
       * The property's uploaded front elevation, when there is one. The report
       * view prefers it over guessing a cover photograph from the inspection.
       */
      frontPhoto: coverRow ? {
        id: coverRow.id, caption: "Front of the property", width: coverRow.width, height: coverRow.height,
        thumbUrl: await presignGet(coverRow.thumbKey ?? coverRow.storageKey), fullUrl: await presignGet(coverRow.storageKey),
      } : property.frontPhotoKey
        ? {
            id: `front-${property.id}`,
            caption: "Front of the property",
            width: property.frontPhotoWidth,
            height: property.frontPhotoHeight,
            thumbUrl: await presignGet(property.frontPhotoThumbKey ?? property.frontPhotoKey),
            fullUrl: await presignGet(property.frontPhotoKey),
          }
        : null,
      logoUrl: logoKey ? await presignGet(logoKey) : null,
      pdfUrl: report.pdfKey && reportPdfBrandingCurrent(report, resolvedLogo) ? await presignGet(report.pdfKey) : null,
    };
  }),

  create: authed
    .input(
      z.object({
        propertyId: z.string(),
        type: z.enum(["check_in", "check_out", "mid_term", "inventory_only"]),
        baseReportId: z.string().optional().nullable(),
        tenancyId: z.string().min(1).max(100).optional().nullable(),
        inspectionDate: z.number().optional(),
        tenantPresent: z.boolean().default(false),
        coverJpeg: z.string().max(3_000_000).optional(),
        logoMode: z.enum(["saved", "default", "custom"]).optional(),
        logoPng: z.string().max(1_200_000).optional(),
        /** Seed rooms: template keys + names. Omitted, they are derived from the property. */
        rooms: z.array(z.object({ type: z.string(), name: z.string().min(1).max(120) })).optional(),
      }),
    )
    .handler(async ({ input, context }) => {
      if (input.type !== "mid_term" && midTermOnlyRole(context.user.role)) {
        throw new ORPCError("FORBIDDEN", { message: "This account can create mid-term inspections only." });
      }
      const property = input.type === "mid_term"
        ? (await db.select().from(schema.properties).where(and(eq(schema.properties.id, input.propertyId),
            midTermAccess(context.user), eq(schema.properties.archived, false))))[0]
        : await assertPropertyAccess(input.propertyId, context.user.id, context.user.role);
      if (!property) throw new ORPCError("NOT_FOUND", { message: "Property unavailable for this inspection." });
      let tenancyId = input.tenancyId ?? null;
      if (input.baseReportId) {
        if (input.type !== "check_out") throw new ORPCError("BAD_REQUEST", { message: "Only check-outs may reference a previous inspection." });
        const [source] = await db.select({ id: schema.reports.id, tenancyId: schema.reports.tenancyId }).from(schema.reports).where(and(
          eq(schema.reports.id, input.baseReportId),
          eq(schema.reports.propertyId, property.id),
          eq(schema.reports.userId,context.user.id),
          inArray(schema.reports.type, ["check_in", "mid_term", "inventory_only"]),
          sql`not exists (select 1 from ${schema.rooms} where ${schema.rooms.reportId} = ${schema.reports.id} and ${schema.rooms.roomType} = ${checklistRoomType})`,
        ));
        if (!source) throw new ORPCError("BAD_REQUEST", { message: "Choose an eligible previous inspection for this property." });
        if (source.tenancyId && input.tenancyId !== undefined && source.tenancyId !== tenancyId) {
          throw new ORPCError("BAD_REQUEST", { message: "Choose a previous inspection from the selected tenancy." });
        }
        tenancyId ??= source.tenancyId;
      }
      let tenancyTenantName: string | null = null;
      let tenancyTenantEmail: string | null = null;
      if (tenancyId) {
        // A mid-term assignment does not grant access to another account's tenancy contacts.
        await assertPropertyAccess(property.id, context.user.id, context.user.role);
        const t = schema.propertyTenancies;
        const [tenancy] = await db.select({ name: t.tenantName, email: t.tenantEmail }).from(t)
          .where(and(eq(t.id, tenancyId), eq(t.propertyId, property.id)));
        if (!tenancy) throw new ORPCError("BAD_REQUEST", { message: "Choose a tenancy belonging to this property." });
        tenancyTenantName = tenancy.name;
        tenancyTenantEmail = tenancy.email;
      }
      if ((input.logoMode || input.logoPng) && input.type !== "mid_term") {
        throw new ORPCError("BAD_REQUEST", { message: "Report-specific branding is available during mid-term creation." });
      }
      if ((input.logoMode === "custom") !== Boolean(input.logoPng)) {
        throw new ORPCError("BAD_REQUEST", { message: "Select a logo for this report or use the saved/default branding." });
      }
      const logoBytes = input.logoPng ? cleanLogoPng(input.logoPng) : null;
      const id = newId("rep");

      const values = {
        id,
        propertyId: input.propertyId,
        userId: context.user.id,
        type: input.type,
        reference: newReference(input.type),
        baseReportId: input.baseReportId ?? null,
        tenancyId, tenancyTenantName, tenancyTenantEmail,
        inspectionDate: input.inspectionDate ? new Date(input.inspectionDate) : new Date(),
        clerkName: context.user.name,
        clerkEmail: context.user.email,
        tenantPresent: input.tenantPresent,
      };

      if (input.type === "mid_term") {
        let coverKey: string | undefined;
        let logoKey: string | undefined;
        try {
        if (input.coverJpeg) {
          let bytes: Buffer;
          try {
            bytes = await cleanTenantImage(Buffer.from(input.coverJpeg, "base64"), "photo");
          } catch {
            throw new ORPCError("BAD_REQUEST", { message: "Choose a readable property photo and try again." });
          }
          coverKey = `${context.user.id}/properties/${property.id}/reports/${id}/cover.jpg`;
          await putObject(coverKey, bytes, "image/jpeg");
        }
          if (logoBytes) {
            logoKey = `branding/${context.user.id}/${newId("logo")}.png`;
            await putObject(logoKey, logoBytes, "image/png");
          }
          await db.transaction(async tx => {
            const [profile] = await tx.select({ logo: schema.profiles.reportLogo }).from(schema.profiles)
              .where(eq(schema.profiles.id, context.user.id));
            await tx.insert(schema.reports).values({ ...values, reportLogo: chooseReportLogo(input.logoMode ?? "saved", profile?.logo, logoKey) });
            if (coverKey) {
              await tx.insert(schema.photos).values({
                id: newId("pho"), reportId: id, propertyId: property.id, storageKey: coverKey,
                contentType: "image/jpeg", caption: "Front of the property", clientId: "mid-term-cover",
              });
            }
            const rooms = midTermSections.map((section, sortOrder) => ({
              id: newId("rm"), reportId: id, name: section.name, sortOrder, roomType: checklistRoomType,
            }));
            await tx.insert(schema.rooms).values(rooms);
            await tx.insert(schema.items).values(rooms.flatMap((room, index) =>
              midTermSections[index].rows.map((row, sortOrder) => ({
                id: newId("itm"), reportId: id, roomId: room.id, name: row.name, sortOrder,
              }))
            ));
          });
        } catch (error) {
          if (coverKey) await deleteObject(coverKey).catch(() => {});
          if (logoKey) await deleteObject(logoKey).catch(() => {});
          throw error;
        }
      } else {
        const [profile] = await db.select({ logo: schema.profiles.reportLogo }).from(schema.profiles)
          .where(eq(schema.profiles.id, context.user.id));
        await db.insert(schema.reports).values({ ...values, reportLogo: chooseReportLogo("saved", profile?.logo) });

        if (input.type === "check_out" && input.baseReportId) {
          await copyStructureFromReport(input.baseReportId, id);
        } else {
          const roomDefs =
            input.rooms?.length
              ? input.rooms
              : suggestedRooms({
                  bedrooms: property.bedrooms,
                  bathrooms: property.bathrooms,
                  otherRooms: property.otherRooms,
                });
          await seedRoomsFromTemplates(id, roomDefs);
        }
      }

      await db.insert(schema.auditLog).values({
        id: newId("aud"),
        userId: context.user.id,
        entityType: "report",
        entityId: id,
        action: "created",
        detail: input.type,
      });

      const [row] = await db.select().from(schema.reports).where(eq(schema.reports.id, id));
      return row;
    }),

  /** Report-specific cover settings, separate from evidence and the property-wide photo. */
  updateCover: authed.input(z.object({
    reportId:z.string(),
    preparedBy:z.string().trim().min(1).max(160).optional(),
    coverJpeg:z.string().max(3_000_000).optional(),
    logoMode:z.enum(["saved","default"]).optional(),
  }).refine(v=>v.preparedBy!==undefined||v.coverJpeg!==undefined||v.logoMode!==undefined,{message:"Choose a cover setting to update."})).handler(async({input,context})=>{
    const report=await loadReport(input.reportId,context.user.id,context.user.role);
    assertEditable(report);
    if(report.type!=="mid_term")throw new ORPCError("BAD_REQUEST",{message:"These cover settings are for mid-term inspections."});
    const review=await tenantReviewRecord(report.id);
    if(review)throw new ORPCError("CONFLICT",{message:"Cover settings cannot be changed after a tenant review has been shared."});
    const signed=await db.select({id:schema.signatures.id}).from(schema.signatures).where(eq(schema.signatures.reportId,report.id));
    if(signed.length)throw new ORPCError("CONFLICT",{message:"Cover settings cannot be changed after a signature is recorded. Review the signature before making changes."});
    let newKey:string|undefined;
    try{
      if(input.coverJpeg!==undefined){
        let bytes:Buffer;
        try{bytes=await cleanTenantImage(Buffer.from(input.coverJpeg,"base64"),"photo",{maxSide:1800,quality:84,maxBytes:900_000});}
        catch{throw new ORPCError("BAD_REQUEST",{message:"Choose a readable property photograph."});}
        newKey=`${report.userId}/properties/${report.propertyId}/reports/${report.id}/cover-${newId("ph")}.jpg`;
        await putObject(newKey,bytes,"image/jpeg");
      }
      await db.transaction(async tx=>{
        const [profile]=input.logoMode==="saved"?await tx.select({logo:schema.profiles.reportLogo}).from(schema.profiles).where(eq(schema.profiles.id,report.userId)):[];
        const changed=await tx.update(schema.reports).set({
          ...(input.preparedBy!==undefined?{clerkName:input.preparedBy}:{}),
          ...(input.logoMode?{reportLogo:chooseReportLogo(input.logoMode,profile?.logo)}:{}),
          pdfKey:null,pdfGeneratedAt:null,updatedAt:new Date(),
        }).where(and(eq(schema.reports.id,report.id),eq(schema.reports.updatedAt,report.updatedAt),sql`${schema.reports.lockedAt} is null`)).returning({id:schema.reports.id});
        if(!changed.length)throw new ORPCError("CONFLICT",{message:"The report has changed. Refresh and try again."});
        if(newKey){
          const [existing]=await tx.select().from(schema.photos).where(and(eq(schema.photos.reportId,report.id),eq(schema.photos.clientId,"mid-term-cover")));
          if(existing)await tx.update(schema.photos).set({storageKey:newKey,thumbKey:null,contentType:"image/jpeg",width:null,height:null,caption:"Front of the property"}).where(eq(schema.photos.id,existing.id));
          else await tx.insert(schema.photos).values({id:newId("pho"),reportId:report.id,propertyId:report.propertyId,storageKey:newKey,contentType:"image/jpeg",caption:"Front of the property",clientId:"mid-term-cover"});
        }
      });
    }catch(error){if(newKey)await deleteObject(newKey).catch(()=>{});throw error;}
    // Previous cover files are retained: changing a cover must not erase prior evidence.
    return {ok:true};
  }),

  update: authed
    .input(
      z.object({
        id: z.string(),
        inspectionDate: z.number().optional(),
        tenantPresent: z.boolean().optional(),
        weather: z.string().max(120).optional().nullable(),
        generalCondition: z.string().max(60).optional().nullable(),
        generalCleanliness: z.string().max(60).optional().nullable(),
        maintenanceIssues: z.string().max(6000).optional().nullable(),
        tenantObservations: z.string().max(6000).optional().nullable(),
        summaryNotes: z.string().max(6000).optional().nullable(),
      }),
    )
    .handler(async ({ input, context }) => {
      const report = await loadReport(input.id, context.user.id, context.user.role);
      assertEditable(report);
      const { id, inspectionDate, ...rest } = input;
      return db.transaction(async tx=>{
        const [current]=await tx.select().from(schema.reports).where(eq(schema.reports.id,id)).for("update");
        if(!current)throw new ORPCError("NOT_FOUND");
        assertEditable(current);
        const changesOverall=(rest.generalCondition!==undefined&&rest.generalCondition!==current.generalCondition)||
          (rest.generalCleanliness!==undefined&&rest.generalCleanliness!==current.generalCleanliness);
        if(changesOverall){
          const [signed]=await tx.select({id:schema.signatures.id}).from(schema.signatures).where(eq(schema.signatures.reportId,id)).limit(1);
          if(signed||await latestShare(id,tx))throw new ORPCError("CONFLICT",{message:"Overall ratings in a signed or shared report cannot be changed. Create an unsigned revision."});
        }
        const [row]=await tx.update(schema.reports).set({
          ...rest,
          ...(inspectionDate ? { inspectionDate: new Date(inspectionDate) } : {}),
          ...(changesOverall?{pdfKey:null,pdfGeneratedAt:null}:{}),
          updatedAt:new Date(),
        }).where(eq(schema.reports.id,id)).returning();
        return row;
      });
    }),

  /** Separate report identity, fresh signature lifecycle, and references to the same photos. */
  redraft: authed.input(z.object({ id:z.string() })).handler(async ({input,context}) => {
    const ownerId = context.user.id;
    const source = await loadReport(input.id,ownerId,context.user.role);
    if (source.userId !== ownerId || (source.type !== "mid_term" && midTermOnlyRole(context.user.role))) throw new ORPCError("FORBIDDEN");
    if (source.type !== "mid_term") await assertPropertyAccess(source.propertyId,ownerId,context.user.role);
    else {
      const [property] = await db.select({id:schema.properties.id}).from(schema.properties).where(and(
        eq(schema.properties.id,source.propertyId),midTermAccess(context.user),eq(schema.properties.archived,false),
      ));
      if (!property) throw new ORPCError("FORBIDDEN");
    }
    const existing = await activeRevision(db,source.id,ownerId);
    if (existing) return existing;
    const data = await db.transaction(async tx => {
      const table = schema.reports;
      const [report] = await tx.select().from(table).where(and(eq(table.id,source.id),eq(table.userId,ownerId)));
      if (!report) throw new ORPCError("NOT_FOUND");
      const [[signature],[link],rooms,items,meters,keys,alarms,photos] = await Promise.all([
        tx.select({id:schema.signatures.id}).from(schema.signatures).where(eq(schema.signatures.reportId,source.id)).limit(1),
        tx.select({id:schema.tenantReports.id}).from(schema.tenantReports).where(eq(schema.tenantReports.sourceReportId,source.id)).limit(1),
        tx.select().from(schema.rooms).where(eq(schema.rooms.reportId,source.id)).orderBy(asc(schema.rooms.sortOrder),asc(schema.rooms.id)),
        tx.select().from(schema.items).where(eq(schema.items.reportId,source.id)).orderBy(asc(schema.items.sortOrder),asc(schema.items.id)),
        tx.select().from(schema.meterReadings).where(eq(schema.meterReadings.reportId,source.id)).orderBy(asc(schema.meterReadings.createdAt),asc(schema.meterReadings.id)),
        tx.select().from(schema.keySets).where(eq(schema.keySets.reportId,source.id)).orderBy(asc(schema.keySets.createdAt),asc(schema.keySets.id)),
        tx.select().from(schema.alarmChecks).where(eq(schema.alarmChecks.reportId,source.id)).orderBy(asc(schema.alarmChecks.createdAt),asc(schema.alarmChecks.id)),
        tx.select().from(schema.photos).where(eq(schema.photos.reportId,source.id)).orderBy(asc(schema.photos.sortOrder),asc(schema.photos.id)),
      ]);
      if (!canRedraftReport(report,!!signature,!!link)) throw new ORPCError("CONFLICT",{message:"This report is already an editable draft."});
      return {report,rooms,items,meters,keys,alarms,photos};
    },{isolationLevel:"repeatable read",accessMode:"read only"});
    const id = newId("rep");
    let plan: ReturnType<typeof planReportRevision>;
    try { plan = planReportRevision(data,id); }
    catch { throw new ORPCError("CONFLICT",{message:"A photograph is linked to a missing report entry. The original is unchanged."}); }

    const deadline = AbortSignal.timeout(50_000);
    try {
      await mapPdfWork(plan.photoKeys,16,async key => {
        deadline.throwIfAborted();
        await assertStoredReportPhoto(key,AbortSignal.any([deadline,AbortSignal.timeout(8_000)]));
      });
    } catch (error) {
      console.warn("REPORT_REVISION_EVIDENCE_UNAVAILABLE",{kind:error instanceof Error?error.name:"Unknown"});
      throw new ORPCError("PRECONDITION_FAILED",{message:"The revised draft could not verify all existing photos. Check the original photos, then try again. The original report is unchanged."});
    }
    return db.transaction(async tx => {
      const [current] = await tx.select().from(schema.reports).where(and(eq(schema.reports.id,source.id),eq(schema.reports.userId,ownerId))).for("update");
      if (!current) throw new ORPCError("NOT_FOUND");
      const already = await activeRevision(tx,source.id,ownerId);
      if (already) return already;
      // A reference must still exist when pinned. Existing delete calls remove DB
      // rows before checking pins, so cleanup either sees the pin or wins before
      // this read and the re-draft aborts. No storage calls inside this lock.
      const photos = await tx.select().from(schema.photos).where(eq(schema.photos.reportId,source.id))
        .orderBy(asc(schema.photos.sortOrder),asc(schema.photos.id)).for("share");
      if (+current.updatedAt !== +data.report.updatedAt || JSON.stringify(photos) !== JSON.stringify(data.photos)) {
        throw new ORPCError("CONFLICT",{message:"The original changed while preparing the draft. Refresh and try again."});
      }
      const pins = reportPhotoPins(plan.photoKeys);
      if (pins.length) await tx.insert(schema.auditLog).values(pins).onConflictDoNothing({target:schema.auditLog.id});
      await tx.insert(schema.reports).values(plan.report);
      if (plan.rooms.length) await tx.insert(schema.rooms).values(plan.rooms);
      if (plan.items.length) await tx.insert(schema.items).values(plan.items);
      if (plan.meters.length) await tx.insert(schema.meterReadings).values(plan.meters);
      if (plan.keys.length) await tx.insert(schema.keySets).values(plan.keys);
      if (plan.alarms.length) await tx.insert(schema.alarmChecks).values(plan.alarms);
      if (plan.photos.length) await tx.insert(schema.photos).values(plan.photos);
      await tx.insert(schema.auditLog).values({
        id:newId("aud"),userId:ownerId,entityType:reportRevisionType,entityId:id,action:"created",detail:source.id,
      });
      await tx.insert(schema.auditLog).values({
        id:newId("aud"),userId:ownerId,entityType:"report",entityId:id,action:"redrafted_reusing_photos",
        detail:`From ${source.reference ?? source.id}. ${plan.photos.length} photo entries reused without copying files. Signatures were not carried over.`,
      });
      await tx.insert(schema.auditLog).values({
        id:newId("aud"),userId:ownerId,entityType:"report",entityId:source.id,action:"unsigned_redraft_created",
        detail:`New draft ${plan.report.reference}. Existing photos reused; the original and its signatures were not changed.`,
      });
      return {id,reference:plan.report.reference};
    });
  }),

  /** Marks the report completed — still editable until it is signed and locked. */
  complete: authed.input(z.object({
    id: z.string(),
    generalCondition: z.enum(CONDITIONS).optional(),
    generalCleanliness: z.enum(CLEANLINESS).optional(),
  })).handler(async ({input,context})=>{
    await loadReport(input.id,context.user.id,context.user.role);
    return db.transaction(async tx=>{
      const [report]=await tx.select().from(schema.reports).where(eq(schema.reports.id,input.id)).for("update");
      if(!report)throw new ORPCError("NOT_FOUND");
      assertEditable(report);
      if(report.status!=="draft")return report;
      const [signed]=await tx.select({id:schema.signatures.id}).from(schema.signatures).where(eq(schema.signatures.reportId,report.id)).limit(1);
      if(signed||await latestShare(report.id,tx))throw new ORPCError("CONFLICT",{message:"This version is signed or shared. Use Re-draft report to make an unsigned copy."});
      // Old clients can finish only if the overall ratings were already explicitly recorded.
      // Suggestions are never saved on the server without confirmation.
      const assessment=confirmedOverall(input.generalCondition??report.generalCondition,input.generalCleanliness??report.generalCleanliness);
      if(!assessment)throw new ORPCError("PRECONDITION_FAILED",{message:"Confirm overall condition and cleanliness before completing. Update your app or use the website."});
      const now=new Date();
      const [row]=await tx.update(schema.reports).set({...assessment,status:"completed",completedAt:now,updatedAt:now,pdfKey:null,pdfGeneratedAt:null})
        .where(eq(schema.reports.id,report.id)).returning();
      await tx.insert(schema.auditLog).values({
        id:newId("aud"),userId:context.user.id,entityType:"report",entityId:report.id,action:"completed",
        detail:"Overall condition: "+assessment.generalCondition+"; overall cleanliness: "+assessment.generalCleanliness,
      });
      return row;
    });
  }),

  reopen: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    await loadReport(input.id, context.user.id, context.user.role);
    return db.transaction(async tx=>{
      const [report]=await tx.select().from(schema.reports).where(eq(schema.reports.id,input.id)).for("update");
      if(!report)throw new ORPCError("NOT_FOUND");
      const [signed]=await tx.select({id:schema.signatures.id}).from(schema.signatures).where(eq(schema.signatures.reportId,report.id)).limit(1);
      if(report.lockedAt||signed||await latestShare(report.id,tx))
        throw new ORPCError("CONFLICT",{message:"This version was signed or shared. Use Re-draft report to make an unsigned copy."});
      const [row]=await tx.update(schema.reports).set({status:"draft",completedAt:null,updatedAt:new Date()}).where(eq(schema.reports.id,report.id)).returning();
      return row;
    });
  }),

  remove: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    await loadReport(input.id, context.user.id, context.user.role);
    return db.transaction(async tx=>{
      const [report]=await tx.select().from(schema.reports).where(eq(schema.reports.id,input.id)).for("update");
      if(!report)throw new ORPCError("NOT_FOUND");
      const [signed]=await tx.select({id:schema.signatures.id}).from(schema.signatures).where(eq(schema.signatures.reportId,report.id)).limit(1);
      if(report.lockedAt||signed||await latestShare(report.id,tx))
        throw new ORPCError("CONFLICT",{message:"Signed or shared reports cannot be deleted."});
      await tx.delete(schema.items).where(eq(schema.items.reportId,report.id));
      await tx.delete(schema.rooms).where(eq(schema.rooms.reportId,report.id));
      await tx.delete(schema.photos).where(eq(schema.photos.reportId,report.id));
      await tx.delete(schema.meterReadings).where(eq(schema.meterReadings.reportId,report.id));
      await tx.delete(schema.keySets).where(eq(schema.keySets.reportId,report.id));
      await tx.delete(schema.alarmChecks).where(eq(schema.alarmChecks.reportId,report.id));
      await tx.delete(schema.reports).where(eq(schema.reports.id,report.id));
      return {ok:true};
    });
  }),

  removalStatus: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    await loadReport(input.id, context.user.id, context.user.role);
    const [row] = await db.select({ archived: isReportArchived }).from(schema.reports)
      .where(and(eq(schema.reports.id, input.id), eq(schema.reports.userId, context.user.id)));
    return { archived: !!row?.archived };
  }),

  removeFromMobile: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const result = await db.transaction(async (tx) => {
      const owner = eq(schema.reports.userId, context.user.id);
      const [report] = await tx.select().from(schema.reports)
        .where(and(eq(schema.reports.id, input.id), owner)).for("update");
      if (!report) throw new ORPCError("NOT_FOUND", { message: "Report not found." });
      const [protection] = await tx.select({
        shared: sql<boolean>`exists(select 1 from ${schema.tenantReports} where tenant_reports.source_report_id = reports.id)
          or exists(select 1 from ${schema.auditLog} where audit_log.entity_id = reports.id and audit_log.entity_type = 'report_publication')
          or exists(select 1 from ${schema.reportPhotoGalleries} where report_photo_galleries.report_id = reports.id)`,
        signed: sql<boolean>`exists(select 1 from ${schema.signatures} where signatures.report_id = reports.id)`,
        usedAsBaseline: sql<boolean>`exists(select 1 from ${schema.reports} as later where later.base_report_id = reports.id)`,
      }).from(schema.reports).where(eq(schema.reports.id, report.id));
      if (!protection) throw new ORPCError("NOT_FOUND");
      if (report.status !== "draft" || report.lockedAt || protection.shared || protection.signed || protection.usedAsBaseline) {
        await tx.insert(schema.auditLog).values(archiveRow(report.id, context.user.id))
          .onConflictDoUpdate({ target: schema.auditLog.id, set: { action: "archived" } });
        return { mode: "archived" as const, keys: [] as string[] };
      }

      // Delete evidence rows first so no dependent report facts or active job references dangle.
      const photos = await tx.delete(schema.photos).where(eq(schema.photos.reportId, report.id))
        .returning({ key: schema.photos.storageKey, thumbKey: schema.photos.thumbKey });
      await tx.delete(schema.items).where(eq(schema.items.reportId, report.id));
      await tx.delete(schema.rooms).where(eq(schema.rooms.reportId, report.id));
      await tx.delete(schema.meterReadings).where(eq(schema.meterReadings.reportId, report.id));
      await tx.delete(schema.keySets).where(eq(schema.keySets.reportId, report.id));
      await tx.delete(schema.alarmChecks).where(eq(schema.alarmChecks.reportId, report.id));
      await tx.update(schema.scheduledInspections).set({ reportId: null })
        .where(and(eq(schema.scheduledInspections.reportId, report.id), eq(schema.scheduledInspections.userId, context.user.id)));
      const [removed] = await tx.delete(schema.reports)
        .where(and(eq(schema.reports.id, report.id), owner)).returning({ id: schema.reports.id });
      if (!removed) throw new ORPCError("CONFLICT", { message: "The report changed. Refresh and try again." });
      return { mode: "deleted" as const, keys: photos.flatMap(p => [p.key, p.thumbKey]).filter((k): k is string => !!k && validPhotoObjectKey(k, report.userId, report.propertyId, report.id)) };
    });
    // Never remove objects before the transaction commits. Storage cleanup is best-effort.
    await deleteDetachedPhotoObjects(result.keys);
    return { ok: true, mode: result.mode };
  }),

  restoreArchived: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    await loadReport(input.id, context.user.id, context.user.role);
    await db.update(schema.auditLog).set(restoredReport)
      .where(and(eq(schema.auditLog.id, reportArchiveId(input.id)), eq(schema.auditLog.entityType, reportArchiveType),
        eq(schema.auditLog.userId, context.user.id)));
    return { ok: true };
  }),

  /** Check-in reports available as the basis for a check-out. */
  baseCandidates: authed
    .input(z.object({ propertyId: z.string() }))
    .handler(async ({ input, context }) => {
      await assertPropertyAccess(input.propertyId, context.user.id, context.user.role);
      return db
        .select({
          id: schema.reports.id,
          reference: schema.reports.reference,
          inspectionDate: schema.reports.inspectionDate,
          status: schema.reports.status,
          type: schema.reports.type,
        })
        .from(schema.reports)
        .where(
          and(
            eq(schema.reports.propertyId, input.propertyId),
            eq(schema.reports.userId,context.user.id),
            inArray(schema.reports.type, ["check_in", "mid_term", "inventory_only"]),
            sql`not exists (select 1 from ${schema.rooms} where ${schema.rooms.reportId} = ${schema.reports.id} and ${schema.rooms.roomType} = ${checklistRoomType})`,
          ),
        )
        .orderBy(desc(schema.reports.inspectionDate));
    }),

  /** Reserve only the chosen evidence row, without saving or removing unrelated rows. */
  prepareEvidenceRow: authed.input(z.discriminatedUnion("kind",[
    z.object({kind:z.literal("meter"),reportId:z.string(),row:z.object({
      id:rowId,meterType:z.string().min(1).max(40),serialNumber:z.string().max(80).optional().nullable(),
      reading:z.string().max(80).optional().nullable(),location:z.string().max(160).optional().nullable(),notes:z.string().max(500).optional().nullable(),
    })}),
    z.object({kind:z.literal("key"),reportId:z.string(),row:z.object({
      id:rowId,description:z.string().min(1).max(160),quantity:z.number().int().min(0).max(99),notes:z.string().max(500).optional().nullable(),
    })}),
    z.object({kind:z.literal("alarm"),reportId:z.string(),row:z.object({
      id:rowId,alarmType:z.string().min(1).max(40),status:z.enum(["working","not_working","missing","not_tested"]).optional().nullable(),
      location:z.string().max(160).optional().nullable(),notes:z.string().max(500).optional().nullable(),
    })}),
  ])).handler(async({input,context})=>{
    await loadReport(input.reportId,context.user.id,context.user.role);
    return db.transaction(async tx=>{
      const [report]=await tx.select().from(schema.reports).where(eq(schema.reports.id,input.reportId)).for("update");
      if(!report)throw new ORPCError("NOT_FOUND");
      assertEditable(report);
      const [signed]=await tx.select({id:schema.signatures.id}).from(schema.signatures).where(eq(schema.signatures.reportId,report.id)).limit(1);
      if(signed||await latestShare(report.id,tx))throw new ORPCError("CONFLICT",{message:"Use an unsigned revision to add new inspection evidence."});
      const table=input.kind==="meter"?schema.meterReadings:input.kind==="key"?schema.keySets:schema.alarmChecks;
      const prefix=input.kind==="meter"?"mtr_":input.kind==="key"?"key_":"alm_";
      const {id,...values}=input.row;
      if(!id.startsWith(prefix))throw new ORPCError("BAD_REQUEST",{message:"Invalid evidence row identifier."});
      // Retrying a lost response must not overwrite an existing row or create a duplicate.
      const inserted=await tx.insert(table).values({id,reportId:report.id,...values} as never).onConflictDoNothing().returning({id:table.id});
      const [owned]=await tx.select({id:table.id}).from(table).where(and(eq(table.id,id),eq(table.reportId,report.id))).limit(1);
      if(!owned)throw new ORPCError("CONFLICT",{message:"This evidence identifier is already in use."});
      if(inserted.length)await tx.update(schema.reports).set({updatedAt:new Date(),pdfKey:null,pdfGeneratedAt:null}).where(eq(schema.reports.id,report.id));
      return {id:owned.id};
    });
  }),

  meters: {
    save: authed
      .input(
        z.object({
          reportId: z.string(),
          readings: z.array(
            z.object({
              id: rowId.optional(),
              meterType: z.string().max(40),
              serialNumber: z.string().max(80).optional().nullable(),
              reading: z.string().max(80).optional().nullable(),
              location: z.string().max(160).optional().nullable(),
              notes: z.string().max(500).optional().nullable(),
            }),
          ),
        }),
      )
      .handler(async ({ input, context }) => {
        const report = await loadReport(input.reportId, context.user.id, context.user.role);
        assertEditable(report);
        await syncRows(report.id, schema.meterReadings, "meterId", "mtr", input.readings);
        return db.select().from(schema.meterReadings).where(eq(schema.meterReadings.reportId, report.id));
      }),
  },

  keys: {
    save: authed
      .input(
        z.object({
          reportId: z.string(),
          keys: z.array(
            z.object({
              id: rowId.optional(),
              description: z.string().min(1).max(160),
              quantity: z.number().int().min(0).max(99).default(1),
              notes: z.string().max(500).optional().nullable(),
            }),
          ),
        }),
      )
      .handler(async ({ input, context }) => {
        const report = await loadReport(input.reportId, context.user.id, context.user.role);
        assertEditable(report);
        await syncRows(report.id, schema.keySets, "keyId", "key", input.keys);
        return db.select().from(schema.keySets).where(eq(schema.keySets.reportId, report.id));
      }),
  },

  alarms: {
    save: authed
      .input(
        z.object({
          reportId: z.string(),
          alarms: z.array(
            z.object({
              id: rowId.optional(),
              alarmType: z.string().min(1).max(40),
              location: z.string().max(160).optional().nullable(),
              status: z.enum(["working", "not_working", "missing", "not_tested"]).optional().nullable(),
              notes: z.string().max(500).optional().nullable(),
            }),
          ),
        }),
      )
      .handler(async ({ input, context }) => {
        const report = await loadReport(input.reportId, context.user.id, context.user.role);
        assertEditable(report);
        await syncRows(report.id, schema.alarmChecks, "alarmId", "alm", input.alarms);
        return db.select().from(schema.alarmChecks).where(eq(schema.alarmChecks.reportId, report.id));
      }),
  },
};
