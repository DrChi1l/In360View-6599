import { isReportArchived } from "../lib/report-archive";
import { canDeleteEmptyProperty } from "../lib/empty-property-deletion";
import { ORPCError } from "@orpc/server";
import { and, asc, desc, eq, gte, lt, ilike, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "../database";
import * as schema from "../database/schema";
import { assertDiaryFree, inDiary, officeDiary } from "../lib/diary-guard";
import { matchTenancy, tenancyOccupants, validTenancyStart } from "../lib/property-tenancy-matching";
import { newId } from "../lib/ids";
import { deleteObject, presignGet, presignPut } from "../lib/s3";
import { adminOnly, authed } from "../middleware/auth";
import {ownsRecord,validPhotoObjectKey,allowedReportTypes} from "../lib/domain";

const propertyInput = z.object({
  reference: z.string().max(60).optional().nullable(),
  addressLine1: z.string().min(1, "Address is required").max(200),
  addressLine2: z.string().max(200).optional().nullable(),
  city: z.string().max(120).optional().nullable(),
  // min 1: a property made from a booking without a recognisable postcode is saved with "—".
  postcode: z.string().min(1, "Postcode is required").max(12),
  propertyType: z.string().max(80).optional().nullable(),
  furnishing: z.string().max(60).optional().nullable(),
  bedrooms: z.number().int().min(0).max(30).default(0),
  bathrooms: z.number().int().min(0).max(30).default(0),
  otherRooms: z.number().int().min(0).max(60).default(0),
  landlordName: z.string().max(160).optional().nullable(),
  landlordEmail: z.string().max(200).optional().nullable(),
  tenantName: z.string().max(160).optional().nullable(),
  tenantEmail: z.string().max(200).optional().nullable(),
  notes: z.string().max(4000).optional().nullable(),
});

/** Properties the signed-in user may see: their own, or everything for an admin. */
function ownershipFilter(userId: string, _role?: string | null) {
  return eq(schema.properties.userId, userId);
}

/**
 * Presigned URLs for a property's front elevation. Returned alongside the
 * property everywhere it is listed or read so the cover photograph can be shown
 * without a second round trip.
 */
export async function frontPhotoUrls(property: {
  frontPhotoKey: string | null;
  frontPhotoThumbKey: string | null;
}) {
  if (!property.frontPhotoKey) return { frontPhotoUrl: null, frontPhotoThumbUrl: null };
  return {
    frontPhotoUrl: await presignGet(property.frontPhotoKey),
    frontPhotoThumbUrl: await presignGet(property.frontPhotoThumbKey ?? property.frontPhotoKey),
  };
}

export async function assertPropertyAccess(propertyId: string, userId: string, role?: string | null) {
  const [property] = await db.select().from(schema.properties).where(eq(schema.properties.id, propertyId));
  if (!property) throw new ORPCError("NOT_FOUND", { message: "Property not found" });
  if (!ownsRecord({id:userId,role},property.userId)) throw new ORPCError("FORBIDDEN");
  return property;
}

export const properties = {
  list: authed
    .input(
      z
        .object({
          search: z.string().max(120).optional(),
          includeArchived: z.boolean().default(false),
          archivedOnly: z.boolean().optional(),
          limit: z.number().int().min(1).max(200).default(100),
        })
        .default({ includeArchived: false, limit: 100 }),
    )
    .handler(async ({ input, context }) => {
      const where: (SQL|undefined)[] = [ownershipFilter(context.user.id, context.user.role)];
      if (input.archivedOnly) where.push(eq(schema.properties.archived, true));
      else if (!input.includeArchived) where.push(eq(schema.properties.archived, false));
      if (input.search?.trim()) {
        const q = `%${input.search.trim()}%`;
        where.push(
          or(
            ilike(schema.properties.addressLine1, q),
            ilike(schema.properties.postcode, q),
            ilike(schema.properties.city, q),
            ilike(schema.properties.reference, q),
            ilike(schema.properties.tenantName, q),
            ilike(schema.properties.landlordName, q),
          ),
        );
      }
      const rows = await db
        .select({
          property: schema.properties,
          reportCount: sql<number>`(select count(*) from reports where reports.property_id = properties.id)`,
          lastReportAt: sql<Date | string | null>`(select max(reports.inspection_date) from reports where reports.property_id = properties.id)`,
        })
        .from(schema.properties)
        .where(and(...where.filter(Boolean)))
        .orderBy(desc(schema.properties.updatedAt))
        .limit(input.limit);

      return Promise.all(
        rows.map(async (r) => ({
          ...r.property,
          ...(await frontPhotoUrls(r.property)),
          reportCount: Number(r.reportCount ?? 0),
          lastReportAt: r.lastReportAt ? new Date(r.lastReportAt) : null,
        })),
      );
    }),

  get: authed.input(z.object({ id: z.string(), mobileWorkspace: z.boolean().optional() })).handler(async ({ input, context }) => {
    const property = await assertPropertyAccess(input.id, context.user.id, context.user.role);

    const reports = await db
      .select({
        id: schema.reports.id,
        archived: isReportArchived,
        type: schema.reports.type,
        status: schema.reports.status,
        reference: schema.reports.reference,
        inspectionDate: schema.reports.inspectionDate,
        completedAt: schema.reports.completedAt,
        tenancyId: schema.reports.tenancyId,
        lockedAt: schema.reports.lockedAt,
        pdfKey: schema.reports.pdfKey,
        roomCount: sql<number>`(select count(*) from rooms where rooms.report_id = reports.id)`,
        photoCount: sql<number>`(select count(*) from photos where photos.report_id = reports.id)`,
      })
      .from(schema.reports)
      .where(and(eq(schema.reports.propertyId,input.id),eq(schema.reports.userId,context.user.id)))
      .orderBy(desc(schema.reports.inspectionDate));

    const recentPhotos = await db
      .select()
      .from(schema.photos)
      .where(and(eq(schema.photos.propertyId,input.id),or(sql`${schema.photos.reportId} is null`,sql`exists (select 1 from ${schema.reports} where ${schema.reports.id}=${schema.photos.reportId} and ${schema.reports.userId}=${context.user.id})`)))
      .orderBy(desc(schema.photos.createdAt))
      .limit(24);

    const upcoming = await db
      .select()
      .from(schema.scheduledInspections)
      .where(
        and(
          eq(schema.scheduledInspections.propertyId, input.id),
          eq(schema.scheduledInspections.status, "scheduled"),
        ),
      )
      .orderBy(schema.scheduledInspections.scheduledFor);

    const t = schema.propertyTenancies;
    const tenancies = await db.select({id: t.id, tenantName: t.tenantName, tenantEmail: t.tenantEmail, startDate: t.startDate})
      .from(t).where(eq(t.propertyId, property.id)).orderBy(desc(t.createdAt), asc(t.id));

    return {
      canDeleteEmpty: input.mobileWorkspace ? await canDeleteEmptyProperty(db,property) : false,
      tenancies,
      property: { ...property, ...(await frontPhotoUrls(property)) },
      reports: reports.filter(r => !input.mobileWorkspace || !r.archived).map((r) => ({ ...r, roomCount: Number(r.roomCount ?? 0), photoCount: Number(r.photoCount ?? 0) })),
      archivedReports: input.mobileWorkspace ? reports.filter(r => r.archived) : [],
      recentPhotos: await Promise.all(
        recentPhotos.map(async (p) => ({
          id: p.id,
          reportId: p.reportId,
          url: await presignGet(p.thumbKey ?? p.storageKey),
        })),
      ),
      upcoming,
    };
  }),

  createTenancy: authed.input(z.object({
    propertyId: z.string().min(1).max(100),
    names: z.string().trim().min(1).max(400),
    tenantEmail: z.string().trim().max(200).email().nullish(),
    startDate: z.string().refine(validTenancyStart, "Use a valid start date in YYYY-MM-DD format.").nullish(),
  })).handler(async ({ input, context }) => {
    const property = await assertPropertyAccess(input.propertyId, context.user.id, context.user.role);
    if (property.archived) throw new ORPCError("CONFLICT", { message: "Unarchive this property before adding a tenancy." });
    const names = tenancyOccupants(input.names);
    if (!names.display || names.display.length > 400) {
      throw new ORPCError("BAD_REQUEST", { message: "Enter the tenants’ names." });
    }
    const t = schema.propertyTenancies;
    const picked = { id: t.id, tenantName: t.tenantName, tenantEmail: t.tenantEmail, startDate: t.startDate };
    const startDate = input.startDate ?? null;
    return db.transaction(async tx => {
      const key = `in360view:property-tenancy:${property.id}`;
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
      const matches = await tx.select(picked).from(t).where(and(eq(t.propertyId, property.id), eq(t.occupantsKey, names.key)));
      const result = matchTenancy(matches, startDate);
      if (result.kind === "ambiguous") {
        throw new ORPCError("CONFLICT", { message: "This property has more than one matching tenancy. Select the correct entry in the property’s tenancy list." });
      }
      if (result.kind === "reuse") return { ...result.row, reused: true };
      if (result.kind === "date_existing") {
        const [row] = await tx.update(t).set({ startDate }).where(eq(t.id, result.row.id)).returning(picked);
        return { ...row!, reused: true };
      }
      const [row] = await tx.insert(t).values({
        id: newId("tnc"), propertyId: property.id, tenantName: names.display, occupantsKey: names.key,
        tenantEmail: input.tenantEmail ?? null, startDate,
      }).returning(picked);
      return { ...row!, reused: false };
    }, { isolationLevel: "read committed" });
  }),

  create: authed.input(propertyInput).handler(async ({ input, context }) => {
    const id = newId("prp");
    const [row] = await db
      .insert(schema.properties)
      .values({ id, userId: context.user.id, ...input })
      .returning();
    return row;
  }),

  /** Admin only: which agency account this property is managed for (null clears it). */
  setAgency: adminOnly
    .input(z.object({ propertyId: z.string(), agencyUserId: z.string().nullable() }))
    .handler(async ({ input, context }) => {
      await assertPropertyAccess(input.propertyId,context.user.id,context.user.role);
      if(input.agencyUserId){const [agency]=await db.select({id:schema.profiles.id}).from(schema.profiles).where(and(eq(schema.profiles.id,input.agencyUserId),eq(schema.profiles.role,"agency"),eq(schema.profiles.disabled,false)));if(!agency)throw new ORPCError("BAD_REQUEST",{message:"Choose an active agency."});}
      const [row] = await db
        .update(schema.properties)
        .set({ agencyUserId: input.agencyUserId, updatedAt: new Date() })
        .where(eq(schema.properties.id, input.propertyId))
        .returning({ id: schema.properties.id, agencyUserId: schema.properties.agencyUserId });
      if (!row) throw new ORPCError("NOT_FOUND");
      return row;
    }),

  update: authed
    .input(propertyInput.partial().extend({ id: z.string() }))
    .handler(async ({ input, context }) => {
      await assertPropertyAccess(input.id, context.user.id, context.user.role);
      const { id, ...values } = input;
      const [row] = await db
        .update(schema.properties)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(schema.properties.id, id))
        .returning();
      return row;
    }),

  /**
   * Front elevation, step 1: presigned PUT URLs for the full-size image and its
   * thumbnail. The browser downscales both locally and uploads straight to
   * storage, so the bytes never pass through the API.
   */
  frontPhotoPresign: authed
    .input(z.object({ propertyId: z.string(), contentType: z.string().max(120).default("image/jpeg") }))
    .handler(async ({ input, context }) => {
      const property = await assertPropertyAccess(input.propertyId, context.user.id, context.user.role);
      const ext = input.contentType === "image/png" ? "png" : input.contentType === "image/webp" ? "webp" : "jpg";
      // Files live in the owner's folder so the Flutter app (which can only reach its own
      // folder in Storage) sees them too.
      const base = `${property.userId}/properties/${input.propertyId}/front/${newId("fr")}`;
      const storageKey = `${base}.${ext}`;
      const thumbKey = `${base}_thumb.${ext}`;
      return {
        storageKey,
        thumbKey,
        uploadUrl: await presignPut(storageKey, input.contentType),
        thumbUploadUrl: await presignPut(thumbKey, input.contentType),
      };
    }),

  /** Front elevation, step 2: point the property at the uploaded image. */
  frontPhotoSet: authed
    .input(
      z.object({
        propertyId: z.string(),
        storageKey: z.string(),
        thumbKey: z.string().optional().nullable(),
        width: z.number().int().optional().nullable(),
        height: z.number().int().optional().nullable(),
      }),
    )
    .handler(async ({ input, context }) => {
      const property = await assertPropertyAccess(input.propertyId, context.user.id, context.user.role);
      if(!validPhotoObjectKey(input.storageKey,property.userId,property.id)||(input.thumbKey&&!validPhotoObjectKey(input.thumbKey,property.userId,property.id)))throw new ORPCError("BAD_REQUEST",{message:"The photograph does not belong to this property."});
      const [row] = await db
        .update(schema.properties)
        .set({
          frontPhotoKey: input.storageKey,
          frontPhotoThumbKey: input.thumbKey ?? null,
          frontPhotoWidth: input.width ?? null,
          frontPhotoHeight: input.height ?? null,
          frontPhotoUpdatedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(schema.properties.id, input.propertyId))
        .returning();

      /* Replacing the photograph: drop the bytes the property no longer uses. */
      if (property.frontPhotoKey && property.frontPhotoKey !== input.storageKey) {
        await deleteObject(property.frontPhotoKey);
        if (property.frontPhotoThumbKey) await deleteObject(property.frontPhotoThumbKey);
      }
      return { ...row, ...(await frontPhotoUrls(row)) };
    }),

  frontPhotoRemove: authed.input(z.object({ propertyId: z.string() })).handler(async ({ input, context }) => {
    const property = await assertPropertyAccess(input.propertyId, context.user.id, context.user.role);
    await db
      .update(schema.properties)
      .set({
        frontPhotoKey: null,
        frontPhotoThumbKey: null,
        frontPhotoWidth: null,
        frontPhotoHeight: null,
        frontPhotoUpdatedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(schema.properties.id, input.propertyId));
    if (property.frontPhotoKey) await deleteObject(property.frontPhotoKey);
    if (property.frontPhotoThumbKey) await deleteObject(property.frontPhotoThumbKey);
    return { ok: true };
  }),

  setArchived: authed
    .input(z.object({ id: z.string(), archived: z.boolean() }))
    .handler(async ({ input, context }) => {
      await assertPropertyAccess(input.id, context.user.id, context.user.role);
      const [row] = await db
        .update(schema.properties)
        .set({ archived: input.archived, updatedAt: new Date() })
        .where(and(eq(schema.properties.id, input.id), eq(schema.properties.userId, context.user.id)))
        .returning();
      if (!row) throw new ORPCError("NOT_FOUND");
      return row;
    }),

  deleteEmpty: authed.input(z.object({id:z.string().min(1).max(100)})).handler(async({input,context})=>{
    return db.transaction(async tx=>{
      const [property]=await tx.select().from(schema.properties)
        .where(and(eq(schema.properties.id,input.id),eq(schema.properties.userId,context.user.id)))
        .for("update");
      if(!property)throw new ORPCError("NOT_FOUND",{message:"Property not found."});
      // The parent row lock coordinates with FK locks. The empty check runs
      // only after the lock; a concurrent writer cannot orphan its evidence.
      if(!await canDeleteEmptyProperty(tx,property))throw new ORPCError("CONFLICT",{message:"This property cannot be deleted safely. Archive it to keep its records."});
      const [deleted]=await tx.delete(schema.properties).where(and(eq(schema.properties.id,input.id),eq(schema.properties.userId,context.user.id))).returning({id:schema.properties.id});
      if(!deleted)throw new ORPCError("CONFLICT",{message:"The property changed. Refresh and try again."});
      return {ok:true};
    });
  }),

  remove: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const property = await assertPropertyAccess(input.id, context.user.id, context.user.role);
    const reportRows=await db.select({id:schema.reports.id,userId:schema.reports.userId,lockedAt:schema.reports.lockedAt}).from(schema.reports).where(eq(schema.reports.propertyId,input.id));
    if(reportRows.some(r=>r.lockedAt||!ownsRecord(context.user,r.userId)))throw new ORPCError("CONFLICT",{message:"This property contains signed reports or reports belonging to another account. Archive it instead."});
    if(property.frontPhotoKey)await deleteObject(property.frontPhotoKey);
    if(property.frontPhotoThumbKey)await deleteObject(property.frontPhotoThumbKey);
    for (const r of reportRows) {
      await db.delete(schema.items).where(eq(schema.items.reportId, r.id));
      await db.delete(schema.rooms).where(eq(schema.rooms.reportId, r.id));
      await db.delete(schema.signatures).where(eq(schema.signatures.reportId, r.id));
      await db.delete(schema.meterReadings).where(eq(schema.meterReadings.reportId, r.id));
      await db.delete(schema.keySets).where(eq(schema.keySets.reportId, r.id));
      await db.delete(schema.alarmChecks).where(eq(schema.alarmChecks.reportId,r.id));
    }
    await db.delete(schema.photos).where(eq(schema.photos.propertyId, input.id));
    await db.delete(schema.reports).where(eq(schema.reports.propertyId, input.id));
    await db.delete(schema.scheduledInspections).where(eq(schema.scheduledInspections.propertyId, input.id));
    await db.delete(schema.properties).where(eq(schema.properties.id, input.id));
    return { ok: true };
  }),

  /** Date-bounded private diary. Website bookings are listed separately and never shared through this endpoint. */
  listSchedules: authed.input(z.object({
    from: z.number().int().finite(),
    to: z.number().int().finite(),
  })).handler(async ({ input, context }) => {
    if (input.to <= input.from || input.to - input.from > 93 * 86400000 ||
        !Number.isFinite(new Date(input.from).getTime()) || !Number.isFinite(new Date(input.to).getTime()))
      throw new ORPCError("BAD_REQUEST", { message: "Choose a valid diary date range of at most 93 days." });
    const s = schema.scheduledInspections;
    return db.select({
      id: s.id, propertyId: s.propertyId, type: s.type, scheduledFor: s.scheduledFor,
      status: s.status, notes: s.notes, reportId: s.reportId,
      addressLine1: schema.properties.addressLine1, postcode: schema.properties.postcode,
    }).from(s).innerJoin(schema.properties, eq(schema.properties.id, s.propertyId))
      .where(and(gte(s.scheduledFor, new Date(input.from)), lt(s.scheduledFor, new Date(input.to)),
        and(eq(s.userId, context.user.id), eq(schema.properties.userId, context.user.id))))
      .orderBy(asc(s.scheduledFor), asc(s.id));
  }),

  reschedule: authed.input(z.object({
    id: z.string(), scheduledFor: z.number().int().finite(),
    type: z.enum(["check_in", "check_out", "mid_term", "inventory_only"]), notes: z.string().max(1000).nullable(),
  })).handler(async ({ input, context }) => {
    const s = schema.scheduledInspections;
    if (!allowedReportTypes(context.user.role).includes(input.type)) {
      throw new ORPCError("FORBIDDEN", { message: "This account can schedule its own mid-term inspections only." });
    }
    const when = new Date(input.scheduledFor);
    if (!Number.isFinite(when.getTime())) throw new ORPCError("BAD_REQUEST");
    const scope = context.user.role === "admin" ? officeDiary : { office: false as const, userId: context.user.id };
    return inDiary(scope, async tx => {
      const [row] = await tx.select().from(s).where(and(eq(s.id, input.id), eq(s.userId, context.user.id)));
      if (!row) throw new ORPCError("NOT_FOUND");
      const [ownedProperty] = await tx.select({ id: schema.properties.id }).from(schema.properties)
        .where(and(eq(schema.properties.id, row.propertyId), eq(schema.properties.userId, context.user.id)));
      if (!ownedProperty) throw new ORPCError("NOT_FOUND");
      if (row.status !== "scheduled") throw new ORPCError("CONFLICT", { message: "Only scheduled appointments can be edited." });
      if (+when !== +row.scheduledFor) await assertDiaryFree(tx, scope, +when, { scheduleId: row.id });
      const [updated] = await tx.update(s).set({ scheduledFor: when, type: input.type, notes: input.notes })
        .where(and(eq(s.id, input.id), eq(s.status, "scheduled"))).returning();
      if (!updated) throw new ORPCError("CONFLICT");
      return updated;
    });
  }),

  schedule: authed
    .input(
      z.object({
        propertyId: z.string(),
        type: z.enum(["check_in", "check_out", "mid_term", "inventory_only"]),
        scheduledFor: z.number().int().finite(),
        notes: z.string().max(1000).optional().nullable(),
      }),
    )
    .handler(async ({ input, context }) => {
      await assertPropertyAccess(input.propertyId, context.user.id, context.user.role);
      if(!allowedReportTypes(context.user.role).includes(input.type))throw new ORPCError("FORBIDDEN",{message:"This account can schedule its own mid-term inspections only. Use a service booking for other inspection types."});
      if (!Number.isFinite(new Date(input.scheduledFor).getTime())) throw new ORPCError("BAD_REQUEST");
      const scope = context.user.role === "admin" ? officeDiary : { office: false as const, userId: context.user.id };
      return inDiary(scope, async tx => {
        await assertDiaryFree(tx, scope, input.scheduledFor);
        const [row] = await tx
          .insert(schema.scheduledInspections)
          .values({
            id: newId("sch"),
            propertyId: input.propertyId,
            userId: context.user.id,
            type: input.type,
            scheduledFor: new Date(input.scheduledFor),
            notes: input.notes ?? null,
          })
          .returning();
        return row;
      });
    }),

  cancelSchedule: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const [row] = await db
      .select()
      .from(schema.scheduledInspections)
      .where(eq(schema.scheduledInspections.id, input.id));
    if (!row) throw new ORPCError("NOT_FOUND");
    if (row.userId !== context.user.id) throw new ORPCError("FORBIDDEN");
    await assertPropertyAccess(row.propertyId, context.user.id, context.user.role);
    if (row.status !== "scheduled") throw new ORPCError("CONFLICT", { message: "Only scheduled appointments can be cancelled." });
    await db
      .update(schema.scheduledInspections)
      .set({ status: "cancelled" })
      .where(and(eq(schema.scheduledInspections.id, input.id), eq(schema.scheduledInspections.status, "scheduled")));
    return { ok: true };
  }),
};
