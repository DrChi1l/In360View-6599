import {normalizeCaptureTime} from "../../shared/photo-capture-time";
import { DUPLICATE_PHOTO, PHOTO_BYTES_UNAVAILABLE, exactPhotoMatch } from "../../shared/photo-duplicate";
import { deleteDetachedPhotoObjects, reportPhotoPins } from "../lib/report-photo-retention";
import { ORPCError } from "@orpc/server";
import { and, eq, isNull, sql, or, inArray } from "drizzle-orm";
import {assertPropertyAccess} from "./properties";
import {validPhotoObjectKey} from "../lib/domain";
import {ITEM_PHOTO_LIMIT} from "../lib/evidence-photo-limits";
import { z } from "zod";
import { db } from "../database";
import * as schema from "../database/schema";
import { newId } from "../lib/ids";
import { deleteObject, presignGet, presignPut, putObject, getReportPhotoDigest } from "../lib/s3";
import {cleanTenantImage} from "../lib/tenant-image";
import { authed } from "../middleware/auth";
import { assertEditable, loadReport } from "./reports";

type PhotoUser={id:string;role?:string|null};
async function authorisePhoto(photo:typeof schema.photos.$inferSelect,user:PhotoUser,edit=false){
  if(photo.reportId){const report=await loadReport(photo.reportId,user.id,user.role);if(edit)assertEditable(report);}
  else await assertPropertyAccess(photo.propertyId,user.id,user.role);
  if(edit&&photo.clientId==="mid-term-cover")throw new ORPCError("BAD_REQUEST",{message:"Edit the cover in Report cover settings."});
}
export const photos = {
  /** Lightweight manifest for manual device sync; no photo URLs or bytes. */
  offlineState: authed.input(z.object({reportId:z.string()})).handler(async ({input,context})=>{
    if(!["clerk","admin"].includes(context.user.role??""))throw new ORPCError("FORBIDDEN");
    const report=await loadReport(input.reportId,context.user.id,context.user.role);
    const [roomRows,itemRows,photos]=await Promise.all([
      db.select({id:schema.rooms.id}).from(schema.rooms).where(eq(schema.rooms.reportId,report.id)),
      db.select({id:schema.items.id,roomId:schema.items.roomId}).from(schema.items).where(eq(schema.items.reportId,report.id)),
      db.select({clientId:schema.photos.clientId,roomId:schema.photos.roomId,itemId:schema.photos.itemId}).from(schema.photos).where(eq(schema.photos.reportId,report.id)),
    ]);
    const items=new Map<string,{id:string}[]>();
    for(const row of itemRows) {
      const group=items.get(row.roomId)??[];group.push({id:row.id});items.set(row.roomId,group);
    }
    return {editable:!report.lockedAt&&report.status==="draft",rooms:roomRows.map(r=>({id:r.id,items:items.get(r.id)??[]})),photos};
  }),

  /**
   * Step 1 of an upload: the client asks for presigned PUT URLs and uploads
   * straight to storage — bytes never pass through the API. Both the
   * full-size and thumbnail keys are issued at once so the client can compress
   * locally and upload both in parallel.
   */
  presign: authed
    .input(
      z.object({
        reportId: z.string(),
        count: z.number().int().min(1).max(20).default(1),
        contentType: z.string().default("image/jpeg"),
      }),
    )
    .handler(async ({ input, context }) => {
      const report = await loadReport(input.reportId, context.user.id, context.user.role);
      assertEditable(report);
      const ext = input.contentType === "image/png" ? "png" : input.contentType === "image/webp" ? "webp" : "jpg";
      return Promise.all(
        Array.from({ length: input.count }, async () => {
          // The owner's folder first: the Flutter app can only reach its own folder in Storage.
          const base = `${report.userId}/properties/${report.propertyId}/reports/${report.id}/${newId("ph")}`;
          const storageKey = `${base}.${ext}`;
          const thumbKey = `${base}_thumb.${ext}`;
          const [uploadUrl,thumbUploadUrl]=await Promise.all([presignPut(storageKey,input.contentType),presignPut(thumbKey,input.contentType)]);
          return {storageKey,thumbKey,uploadUrl,thumbUploadUrl};
        }),
      );
    }),

  /** Same-origin fallback when the browser cannot reach a presigned PUT URL. */
  uploadFallback:authed.input(z.object({reportId:z.string(),fullJpeg:z.string().max(3_000_000),thumbJpeg:z.string().max(400_000)})).handler(async({input,context})=>{
    const report=await loadReport(input.reportId,context.user.id,context.user.role);assertEditable(report);
    let full:Buffer,thumb:Buffer;
    try{full=await cleanTenantImage(Buffer.from(input.fullJpeg,"base64"),"photo",{maxSide:1800,quality:85,maxBytes:1_500_000});thumb=await cleanTenantImage(Buffer.from(input.thumbJpeg,"base64"),"photo",{maxSide:420,quality:75,maxBytes:200_000});}catch{throw new ORPCError("BAD_REQUEST",{message:"The queued photo could not be decoded."});}
    const base=`${report.userId}/properties/${report.propertyId}/reports/${report.id}/${newId("ph")}`;const storageKey=base+".jpg",thumbKey=base+"_thumb.jpg";
    try{await Promise.all([putObject(storageKey,full,"image/jpeg"),putObject(thumbKey,thumb,"image/jpeg")]);}catch(error){console.warn("PHOTO_FALLBACK_STORAGE_FAILED",{kind:error instanceof Error?error.name:"Unknown"});await Promise.all([deleteObject(storageKey),deleteObject(thumbKey)]);throw new ORPCError("BAD_GATEWAY",{message:"Photo storage is unavailable. Your photo is still queued; retry the upload."});}
    return {storageKey,thumbKey};
  }),

  /** Step 2: record the uploaded photo against report/room/item. Idempotent on clientId. */
  register: authed
    .input(
      z.object({
        reportId: z.string(),
        roomId: z.string().optional().nullable(),
        itemId: z.string().optional().nullable(),
        /** Set when the photo belongs to a meter reading, a set of keys or an alarm check. */
        meterId: z.string().max(80).optional().nullable(),
        keyId: z.string().max(80).optional().nullable(),
        alarmId: z.string().max(80).optional().nullable(),
        storageKey: z.string(),
        thumbKey: z.string().optional().nullable(),
        contentType: z.string().default("image/jpeg"),
        width: z.number().int().optional().nullable(),
        height: z.number().int().optional().nullable(),
        size: z.number().int().optional().nullable(),
        caption: z.string().max(300).optional().nullable(),
        captureTime: z.string().max(48).optional().nullable(),
        clientId: z.string().max(80).optional().nullable(),
        sourceHash: z.string().regex(/^[0-9a-f]{64}$/).optional().nullable(),
      }),
    )
    .handler(async ({ input, context }) => {
      const authorised = await loadReport(input.reportId, context.user.id, context.user.role);
      assertEditable(authorised);
      // Serialise registrations with layout/reorder and re-check draft/item under the row lock.
      const result=await db.transaction(async tx=>{
      const [report]=await tx.select().from(schema.reports).where(and(eq(schema.reports.id,authorised.id),eq(schema.reports.userId,authorised.userId))).for("update");
      if(!report)throw new ORPCError("NOT_FOUND");
      assertEditable(report);

      if (input.clientId) {
        const [existing] = await tx
          .select()
          .from(schema.photos)
          .where(and(eq(schema.photos.reportId, report.id), eq(schema.photos.clientId, input.clientId)));
        if (existing) return { row:existing, duplicate:false as const };
      }

      const fromOffline=input.clientId?.startsWith("offline-")===true;
      // Keep the report lock during reference/pin-aware cleanup to avoid racing another
      // registration of this rejected candidate. Offline receipts retain bytes until review.
      const rejectDuplicate=async()=>{
        if(!fromOffline){
          const keys=[...new Set([input.storageKey,input.thumbKey].filter((key):key is string=>!!key))];
          // Reuse the historical pin calculation and check every reference on this transaction.
          // Never take a second connection while holding a report lock.
          try{
            const pinsByKey=new Map(keys.map(key=>[reportPhotoPins([key])[0].id,key]));
            const [pins,refs]=await Promise.all([
              tx.select({id:schema.auditLog.id}).from(schema.auditLog).where(inArray(schema.auditLog.id,[...pinsByKey.keys()])),
              tx.select({key:schema.photos.storageKey,thumb:schema.photos.thumbKey}).from(schema.photos)
                .where(or(inArray(schema.photos.storageKey,keys),inArray(schema.photos.thumbKey,keys))),
            ]);
            const protectedKeys=new Set([...pins.map(pin=>pinsByKey.get(pin.id)),...refs.flatMap(ref=>[ref.key,ref.thumb])]);
            await Promise.all(keys.filter(key=>!protectedKeys.has(key)).map(key=>deleteObject(key)));
          }catch{console.warn("DUPLICATE_UPLOAD_CLEANUP_SKIPPED");}
        }
        return {duplicate:true as const,row:null};
      };
      if(fromOffline&&report.status!=="draft")throw new ORPCError("CONFLICT",{message:"This report is no longer an editable draft."});
      const validKey=(key:string)=>validPhotoObjectKey(key,report.userId,report.propertyId,report.id);
      if(!validKey(input.storageKey)||(input.thumbKey&&!validKey(input.thumbKey)))throw new ORPCError("BAD_REQUEST",{message:"Photo storage key is not valid for this report."});
      if(input.clientId==="mid-term-cover")throw new ORPCError("BAD_REQUEST",{message:"Use report cover settings for the cover photograph."});
      // Do not accept foreign room, item or service IDs even when the report itself is owned.
      if(input.roomId){const [room]=await tx.select({id:schema.rooms.id}).from(schema.rooms).where(and(eq(schema.rooms.id,input.roomId),eq(schema.rooms.reportId,report.id)));if(!room)throw new ORPCError("BAD_REQUEST",{message:"The room does not belong to this report."});}
      if(input.itemId){const [item]=await tx.select({roomId:schema.items.roomId}).from(schema.items).where(and(eq(schema.items.id,input.itemId),eq(schema.items.reportId,report.id)));if(!item||(input.roomId&&item.roomId!==input.roomId))throw new ORPCError("BAD_REQUEST",{message:"The item does not belong to this report or room."});}
      if(input.meterId){const [row]=await tx.select({id:schema.meterReadings.id}).from(schema.meterReadings).where(and(eq(schema.meterReadings.id,input.meterId),eq(schema.meterReadings.reportId,report.id)));if(!row)throw new ORPCError("BAD_REQUEST",{message:"Save this meter before attaching a photograph."});}
      if(input.keyId){const [row]=await tx.select({id:schema.keySets.id}).from(schema.keySets).where(and(eq(schema.keySets.id,input.keyId),eq(schema.keySets.reportId,report.id)));if(!row)throw new ORPCError("BAD_REQUEST",{message:"Save these keys before attaching a photograph."});}
      if(input.alarmId){const [row]=await tx.select({id:schema.alarmChecks.id}).from(schema.alarmChecks).where(and(eq(schema.alarmChecks.id,input.alarmId),eq(schema.alarmChecks.reportId,report.id)));if(!row)throw new ORPCError("BAD_REQUEST",{message:"Save this alarm before attaching a photograph."});}

      // Scope is an item of this particular report. Different items may intentionally share evidence.
      let contentHash:string|null=null;
      if(input.itemId){
        const existing=await tx.select({id:schema.photos.id,storageKey:schema.photos.storageKey,contentHash:schema.photos.contentHash,sourceHash:schema.photos.sourceHash})
          .from(schema.photos).where(and(eq(schema.photos.reportId,report.id),eq(schema.photos.itemId,input.itemId)));
        try{contentHash=await getReportPhotoDigest(input.storageKey);}catch{throw new ORPCError("CONFLICT",{message:PHOTO_BYTES_UNAVAILABLE});}
        // Check already fingerprinted evidence first, avoiding storage requests for the common path.
        const candidate={contentHash,sourceHash:input.sourceHash};
        if(existing.some(photo=>exactPhotoMatch(photo,candidate)))return rejectDuplicate();
        // Older photos have no hash. Copy their exact stored digest, without deleting or rewriting evidence.
        // Bounded groups avoid unbounded parallel storage reads; a missing legacy object fails closed.
        for(let index=0;index<existing.length;index+=4){
          const legacy=existing.slice(index,index+4).filter(photo=>!photo.contentHash);
          const hashes=await Promise.all(legacy.map(async photo=>{
            if(!validKey(photo.storageKey))throw new ORPCError("CONFLICT",{message:"An existing item photograph cannot be verified. No new evidence was attached."});
            try{return await getReportPhotoDigest(photo.storageKey);}
            catch{throw new ORPCError("CONFLICT",{message:"An existing item photograph cannot be verified. No new evidence was attached."});}
          }));
          for(let i=0;i<legacy.length;i++){
            await tx.update(schema.photos).set({contentHash:hashes[i]}).where(and(eq(schema.photos.id,legacy[i].id),eq(schema.photos.reportId,report.id)));
          }
          if(hashes.includes(contentHash))return rejectDuplicate();
        }
        if(fromOffline&&existing.length>=ITEM_PHOTO_LIMIT)throw new ORPCError("CONFLICT",{message:`This item has reached its ${ITEM_PHOTO_LIMIT}-photo limit.`});
      }
      const scope = input.meterId
        ? eq(schema.photos.meterId, input.meterId)
        : input.keyId
          ? eq(schema.photos.keyId, input.keyId)
          : input.alarmId
            ? eq(schema.photos.alarmId, input.alarmId)
            : input.itemId
        ? eq(schema.photos.itemId, input.itemId)
        : input.roomId
          ? and(eq(schema.photos.roomId, input.roomId), isNull(schema.photos.itemId))
          : eq(schema.photos.reportId, report.id);
      const [{ max }] = await tx
        .select({ max: sql<number>`coalesce(max(${schema.photos.sortOrder}), -1)` })
        .from(schema.photos)
        .where(scope);

      const id = newId("pho");
      const [row]=await tx.insert(schema.photos).values({
        id,
        propertyId: report.propertyId,
        reportId: report.id,
        roomId: input.roomId ?? null,
        itemId: input.itemId ?? null,
        meterId: input.meterId ?? null,
        keyId: input.keyId ?? null,
        alarmId: input.alarmId ?? null,
        storageKey: input.storageKey,
        thumbKey: input.thumbKey ?? null,
        contentType: input.contentType,
        width: input.width ?? null,
        height: input.height ?? null,
        size: input.size ?? null,
        caption: input.caption ?? null,
        captureTime: normalizeCaptureTime(input.captureTime),
        contentHash,sourceHash:input.itemId?input.sourceHash??null:null,
        clientId: input.clientId ?? null,
        sortOrder: Number(max ?? -1) + 1,
      }).returning();
      await tx.update(schema.reports).set({ updatedAt: new Date() }).where(eq(schema.reports.id, report.id));

      return {row,duplicate:false as const};
      });
      if(result.duplicate)throw new ORPCError("CONFLICT",{message:DUPLICATE_PHOTO});
      const row=result.row;
      return {...row,thumbUrl:await presignGet(row.thumbKey??row.storageKey)};
    }),

  /** Paged thumbnails — never returns every photo of an inspection at once. */
  list: authed
    .input(
      z.object({
        reportId: z.string().optional(),
        roomId: z.string().optional(),
        itemId: z.string().optional(),
        meterId: z.string().optional(),
        keyId: z.string().optional(),
        alarmId: z.string().optional(),
        propertyId: z.string().optional(),
        limit: z.number().int().min(1).max(120).default(60),
        offset: z.number().int().min(0).default(0),
      }),
    )
    .handler(async ({ input, context }) => {
      const where = [];
      if (input.reportId) {
        await loadReport(input.reportId, context.user.id, context.user.role);
        where.push(eq(schema.photos.reportId, input.reportId));
      }
      if (input.roomId) where.push(eq(schema.photos.roomId, input.roomId));
      if (input.itemId) where.push(eq(schema.photos.itemId, input.itemId));
      if (input.meterId) where.push(eq(schema.photos.meterId, input.meterId));
      if (input.keyId) where.push(eq(schema.photos.keyId, input.keyId));
      if (input.alarmId) where.push(eq(schema.photos.alarmId, input.alarmId));
      if (input.propertyId) where.push(eq(schema.photos.propertyId, input.propertyId));
      if (!where.length) throw new ORPCError("BAD_REQUEST", { message: "A scope is required" });
      where.push(or(sql`exists (select 1 from ${schema.reports} where ${schema.reports.id}=${schema.photos.reportId} and ${schema.reports.userId}=${context.user.id})`,and(isNull(schema.photos.reportId),sql`exists (select 1 from ${schema.properties} where ${schema.properties.id}=${schema.photos.propertyId} and ${schema.properties.userId}=${context.user.id})`)));

      const rows = await db
        .select()
        .from(schema.photos)
        .where(and(...where))
        .orderBy(schema.photos.sortOrder)
        .limit(input.limit + 1)
        .offset(input.offset);

      const page = rows.slice(0, input.limit);
      return {
        photos: await Promise.all(
          page.map(async (p) => ({
            id: p.id,
            roomId: p.roomId,
            itemId: p.itemId,
            meterId: p.meterId,
            keyId: p.keyId,
            alarmId: p.alarmId,
            caption: p.caption,
            createdAt: p.createdAt,
            thumbUrl: await presignGet(p.thumbKey ?? p.storageKey),
          })),
        ),
        nextOffset: rows.length > input.limit ? input.offset + input.limit : null,
      };
    }),

  /** Full-size URL, fetched only when a photo is opened. */
  full: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const [photo] = await db.select().from(schema.photos).where(eq(schema.photos.id, input.id));
    if (!photo) throw new ORPCError("NOT_FOUND");
    await authorisePhoto(photo,context.user);
    return { id: photo.id, url: await presignGet(photo.storageKey), caption: photo.caption };
  }),

  updateCaption: authed
    .input(z.object({ id: z.string(), caption: z.string().max(300).nullable() }))
    .handler(async ({ input, context }) => {
      const [photo] = await db.select().from(schema.photos).where(eq(schema.photos.id, input.id));
      if (!photo) throw new ORPCError("NOT_FOUND");
      await authorisePhoto(photo,context.user,true);
      const [row] = await db
        .update(schema.photos)
        .set({ caption: input.caption })
        .where(eq(schema.photos.id, input.id))
        .returning();
      if (photo.reportId) await db.update(schema.reports).set({ updatedAt: new Date() }).where(eq(schema.reports.id, photo.reportId));
      return row;
    }),

  remove: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const [photo] = await db.select().from(schema.photos).where(eq(schema.photos.id, input.id));
    if (!photo) throw new ORPCError("NOT_FOUND");
    await authorisePhoto(photo,context.user,true);
    const [removed] = await db.delete(schema.photos).where(eq(schema.photos.id, input.id)).returning();
    if (photo.reportId) await db.update(schema.reports).set({ updatedAt: new Date() }).where(eq(schema.reports.id, photo.reportId));
    if (removed) await deleteDetachedPhotoObjects([removed.storageKey, removed.thumbKey]);
    return { ok: true };
  }),
};
