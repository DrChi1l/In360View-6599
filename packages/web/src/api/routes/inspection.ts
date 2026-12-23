import { ORPCError } from "@orpc/server";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../database";
import * as schema from "../database/schema";
import { templateFor } from "../lib/domain";
import { newId,newReference } from "../lib/ids";
import { authed } from "../middleware/auth";
import { assertEditable, loadReport } from "./reports";
import { reportArchiveId } from "../lib/report-archive";
import { deleteDetachedPhotoObjects } from "../lib/report-photo-retention";
import { MAX_INSPECTION_PHOTO_REMOVALS } from "../../shared/inspection-photo-selection";
import { MAX_PHOTO_REORDER, validatePhotoOrder } from "../../shared/inspection-photo-order";
import { checklistRoomType } from "../lib/mid-term";
import { cloneInspectionItemShape, inspectionCloneName, isExactInspectionPermutation, sameInspectionOrder } from "../../shared/inspection-structure";


async function loadRoom(roomId: string, userId: string, role?: string | null) {
  const [room] = await db.select().from(schema.rooms).where(eq(schema.rooms.id, roomId));
  if (!room) throw new ORPCError("NOT_FOUND", { message: "Room not found" });
  const report = await loadReport(room.reportId, userId, role);
  return { room, report };
}

const conditionSchema = z.enum(["excellent", "good", "fair", "poor", "damaged", "na"]).nullable().optional();
const cleanlinessSchema = z
  .enum(["clean", "generally_clean", "fair", "poor", "very_poor", "na"])
  .nullable()
  .optional();

async function touchReport(reportId: string) {
  await db.update(schema.reports).set({ updatedAt: new Date() }).where(eq(schema.reports.id, reportId));
}

const offlineGrade=z.enum(["excellent","good","fair","poor","damaged","na"]).nullable();
const offlineClean=z.enum(["clean","generally_clean","fair","poor","very_poor","na"]).nullable();
const offlineRoom=z.object({condition:offlineGrade,cleanliness:offlineClean,notes:z.string().max(4000),completed:z.boolean()}).strict();
const offlineItem=z.object({condition:offlineGrade,cleanliness:offlineClean,notes:z.string().max(4000),description:z.string().max(4000),quantity:z.number().int().min(0).max(99),changeStatus:z.enum(["unchanged","changed","damaged","missing","cleaning_required"]).nullable()}).strict();
const offlineSummary=z.object({tenantPresent:z.boolean(),weather:z.string().max(120),summaryNotes:z.string().max(6000),maintenanceIssues:z.string().max(6000),tenantObservations:z.string().max(6000)}).strict();
function offlineIdList(ids:string[]){return ids.length===new Set(ids).size;}
function offlineConflict(message:string):never{throw new ORPCError("CONFLICT",{message});}
async function lockDraftForLayout(tx:Parameters<Parameters<typeof db.transaction>[0]>[0],reportId:string,ownerId:string){
  const [current] = await tx.select().from(schema.reports).where(and(eq(schema.reports.id, reportId), eq(schema.reports.userId, ownerId))).for("update");
  if(!current) throw new ORPCError("NOT_FOUND");
  assertEditable(current);
  const [archived] = await tx.select({id:schema.auditLog.id}).from(schema.auditLog).where(and(eq(schema.auditLog.id,reportArchiveId(current.id)),eq(schema.auditLog.action,"archived")));
  const [signed] = await tx.select({id:schema.signatures.id}).from(schema.signatures).where(eq(schema.signatures.reportId,current.id)).limit(1);
  const [shared] = await tx.select({id:schema.tenantReports.id}).from(schema.tenantReports).where(eq(schema.tenantReports.sourceReportId,current.id)).limit(1);
  if(current.status!=="draft"||archived||signed||shared) throw new ORPCError("CONFLICT",{message:"Only an active draft that hasn’t been signed or shared can be edited here."});
  return current;
}
const photoIdSchema = z.string().min(1).max(120);

async function removeDraftPhotographs(reportId: string, ids: string[], userId: string, role?: string | null) {
  const report = await loadReport(reportId, userId, role);
  const keys = await db.transaction(async tx => {
    const draft = await lockDraftForLayout(tx, report.id, userId);
    const scope = and(eq(schema.photos.reportId, draft.id), inArray(schema.photos.id, ids));
    const selected = await tx.select({
      id: schema.photos.id,
      clientId: schema.photos.clientId,
      storageKey: schema.photos.storageKey,
      thumbKey: schema.photos.thumbKey,
    }).from(schema.photos).where(scope).for("update");
    // Reject the whole selection if it is stale or includes a photo outside this draft.
    if (selected.length !== ids.length) throw new ORPCError("NOT_FOUND", {message:"One or more photos are no longer in this draft. Refresh and try again."});
    if (selected.some(photo => photo.clientId === "mid-term-cover")) {
      throw new ORPCError("BAD_REQUEST", {message:"Use the report cover settings to change the cover photo."});
    }
    await tx.delete(schema.photos).where(scope);
    await tx.update(schema.reports).set({updatedAt:new Date(),pdfKey:null,pdfGeneratedAt:null}).where(eq(schema.reports.id,draft.id));
    return selected.flatMap(photo => [photo.storageKey, photo.thumbKey]);
  });
  await deleteDetachedPhotoObjects(keys);
  return {ok:true as const};
}

export const inspection = {
  // Keep the previous RPC available for private builds already installed.
  removeDraftPhotograph: authed.input(z.object({reportId:photoIdSchema,id:photoIdSchema})).handler(({input,context}) =>
    removeDraftPhotographs(input.reportId,[input.id],context.user.id,context.user.role)),
  removeDraftPhotographs: authed.input(z.object({
    reportId: photoIdSchema,
    ids: z.array(photoIdSchema).min(1).max(MAX_INSPECTION_PHOTO_REMOVALS).refine(offlineIdList, "Choose each photo only once."),
  })).handler(({input,context}) => removeDraftPhotographs(input.reportId,input.ids,context.user.id,context.user.role)),

  /** Reorder one complete photo scope; never move files, modify evidence metadata or edit a signed report. */
  reorderDraftPhotographs: authed.input(z.object({
    reportId:photoIdSchema,
    before:z.array(photoIdSchema).min(2).max(MAX_PHOTO_REORDER).refine(offlineIdList,"Choose each photo only once."),
    ordered:z.array(photoIdSchema).min(2).max(MAX_PHOTO_REORDER).refine(offlineIdList,"Choose each photo only once."),
  })).handler(async ({input,context})=>{
    const report=await loadReport(input.reportId,context.user.id,context.user.role);
    return db.transaction(async tx=>{
      const draft=await lockDraftForLayout(tx,report.id,context.user.id);
      const rows=await tx.select({id:schema.photos.id,roomId:schema.photos.roomId,itemId:schema.photos.itemId,
        meterId:schema.photos.meterId,keyId:schema.photos.keyId,alarmId:schema.photos.alarmId,
        clientId:schema.photos.clientId,sortOrder:schema.photos.sortOrder})
        .from(schema.photos).where(eq(schema.photos.reportId,draft.id)).orderBy(asc(schema.photos.sortOrder),asc(schema.photos.id)).for("update");
      if(!validatePhotoOrder(rows,input.before,input.ordered))
        throw new ORPCError("CONFLICT",{message:"The photographs in this item or room have changed. Refresh and reorder the current photos."});
      const sorted=sql<number>`case ${sql.join(input.ordered.map((id,index)=>sql`when ${schema.photos.id}=${id} then ${index}::integer`),sql.raw(" "))} else ${schema.photos.sortOrder} end`;
      await tx.update(schema.photos).set({sortOrder:sorted}).where(and(eq(schema.photos.reportId,draft.id),inArray(schema.photos.id,input.ordered)));
      await tx.update(schema.reports).set({updatedAt:new Date(),pdfKey:null,pdfGeneratedAt:null}).where(eq(schema.reports.id,draft.id));
      return {ok:true as const};
    });
  }),

  /** Draft-only list actions. Keep records/photos attached to stable IDs when reordering. */
  editStructure: authed.input(z.object({
    reportId: z.string().min(1).max(120),
    roomId: z.string().min(1).max(120).optional(),
    change: z.discriminatedUnion("action", [
      z.object({action:z.literal("rename"), id:z.string().min(1).max(120), name:z.string().trim().min(1).max(160)}),
      z.object({action:z.literal("clone"), id:z.string().min(1).max(120)}),
      z.object({action:z.literal("delete"), id:z.string().min(1).max(120)}),
      z.object({action:z.literal("reorder"), before:z.array(z.string().min(1).max(120)).min(2).max(2500), ordered:z.array(z.string().min(1).max(120)).min(2).max(2500)}),
    ]),
  })).handler(async ({input,context})=>{
    const report = await loadReport(input.reportId, context.user.id, context.user.role);
    const result=await db.transaction(async tx=>{
      const current=await lockDraftForLayout(tx,report.id,context.user.id);
      const detachedKeys:(string|null)[]=[];

      const roomScope = eq(schema.rooms.reportId,current.id);
      const rooms = await tx.select().from(schema.rooms).where(roomScope).orderBy(asc(schema.rooms.sortOrder),asc(schema.rooms.id)).for("update");
      if(rooms.some(room=>room.roomType===checklistRoomType)) throw new ORPCError("CONFLICT",{message:"The standard inspection checklist keeps its built-in order."});
      const room = input.roomId ? rooms.find(row=>row.id===input.roomId) : undefined;
      if(input.roomId&&!room) throw new ORPCError("NOT_FOUND",{message:"Room not found in this report."});
      const itemScope = room ? and(eq(schema.items.reportId,current.id),eq(schema.items.roomId,room.id)) : undefined;
      const items = itemScope ? await tx.select().from(schema.items).where(itemScope).orderBy(asc(schema.items.sortOrder),asc(schema.items.id)).for("update") : [];
      const rows = room ? items : rooms;
      const change = input.change;
      let clonedId: string|null = null;
      if(change.action==="reorder"){
        if(!sameInspectionOrder(rows.map(row=>row.id),change.before)||!isExactInspectionPermutation(change.before,change.ordered))
          throw new ORPCError("CONFLICT",{message:"The list has changed. Refresh and try again."});
        // Update as a single statement, never leave a partial order behind.
        const sorted = sql<number>`case ${sql.join(change.ordered.map((id, index)=>sql`when ${room?schema.items.id:schema.rooms.id} = ${id} then ${index}::integer`),sql.raw(" "))} else ${room?schema.items.sortOrder:schema.rooms.sortOrder} end`;
        if(room) await tx.update(schema.items).set({sortOrder:sorted}).where(itemScope!);
        else await tx.update(schema.rooms).set({sortOrder:sorted}).where(roomScope);
      }else{
        const target=rows.find(row=>row.id===change.id);
        if(!target) throw new ORPCError("NOT_FOUND",{message:"This row is no longer in the list."});
        const whereItem=and(itemScope,eq(schema.items.id,target.id));
        const whereRoom=and(roomScope,eq(schema.rooms.id,target.id));
        if(change.action==="rename"){
          if(!room&&change.name.length>120)throw new ORPCError("BAD_REQUEST",{message:"Room name must be 120 characters or fewer."});
          if(room)await tx.update(schema.items).set({name:change.name,updatedAt:new Date()}).where(whereItem);
          else await tx.update(schema.rooms).set({name:change.name,updatedAt:new Date()}).where(whereRoom);
        }else if(change.action==="clone"){
          const name=inspectionCloneName(target.name,rows.map(row=>row.name),room?160:120);
          const sortOrder=(rows.at(-1)?.sortOrder??-1)+1;
          if(room){
            const item=items.find(row=>row.id===target.id)!;
            clonedId=newId("itm");
            await tx.insert(schema.items).values({...cloneInspectionItemShape(item),id:clonedId,roomId:room.id,reportId:current.id,name,sortOrder});
            await tx.update(schema.rooms).set({completed:false,updatedAt:new Date()}).where(and(roomScope,eq(schema.rooms.id,room.id)));
          }else{
            const source=rooms.find(row=>row.id===target.id)!;
            const sourceItems=await tx.select().from(schema.items).where(and(eq(schema.items.reportId,current.id),eq(schema.items.roomId,source.id))).orderBy(asc(schema.items.sortOrder),asc(schema.items.id));
            const newRoomId=newId("rm");clonedId=newRoomId;
            await tx.insert(schema.rooms).values({id:newRoomId,reportId:current.id,name,sortOrder,roomType:source.roomType});
            for(let i=0;i<sourceItems.length;i+=150){
              await tx.insert(schema.items).values(sourceItems.slice(i,i+150).map((item,j)=>({...cloneInspectionItemShape(item),id:newId("itm"),reportId:current.id,roomId:newRoomId,sortOrder:i+j})));
            }
          }
        }else{
          if(!room&&rooms.length<=1)throw new ORPCError("CONFLICT",{message:"Keep at least one room in the inspection."});
          const photoScope=eq(schema.photos.reportId,current.id);
          if(room){
            detachedKeys.push(...(await tx.delete(schema.photos).where(and(photoScope,eq(schema.photos.itemId,target.id))).returning({key:schema.photos.storageKey,thumb:schema.photos.thumbKey})).flatMap(p=>[p.key,p.thumb]));
            await tx.delete(schema.items).where(whereItem);
          }else{
            const roomItems=tx.select({id:schema.items.id}).from(schema.items).where(and(eq(schema.items.reportId,current.id),eq(schema.items.roomId,target.id)));
            detachedKeys.push(...(await tx.delete(schema.photos).where(and(photoScope,inArray(schema.photos.itemId,roomItems))).returning({key:schema.photos.storageKey,thumb:schema.photos.thumbKey})).flatMap(p=>[p.key,p.thumb]));
            detachedKeys.push(...(await tx.delete(schema.photos).where(and(photoScope,eq(schema.photos.roomId,target.id))).returning({key:schema.photos.storageKey,thumb:schema.photos.thumbKey})).flatMap(p=>[p.key,p.thumb]));
            await tx.delete(schema.items).where(and(eq(schema.items.reportId,current.id),eq(schema.items.roomId,target.id)));
            await tx.delete(schema.rooms).where(whereRoom);
          }
        }
      }
      await tx.update(schema.reports).set({updatedAt:new Date(),pdfKey:null,pdfGeneratedAt:null}).where(eq(schema.reports.id,current.id));
      return {ok:true as const,clonedId,detachedKeys};
    });
    if(result.detachedKeys.length)await deleteDetachedPhotoObjects(result.detachedKeys);
    return {ok:result.ok,clonedId:result.clonedId};
  }),

  createOfflineDraft: authed.input(z.object({
    id:z.string().regex(/^rep_[a-f0-9]{32}$/),propertyId:z.string().min(1).max(120),
    type:z.enum(["check_in","check_out","mid_term","inventory_only"]),
    inspectionDate:z.number().int().min(0).max(8640000000000000),
    summary:offlineSummary,
    meters:z.array(z.object({meterType:z.string().min(1).max(60),reading:z.string().max(120),serialNumber:z.string().max(120),location:z.string().max(120),notes:z.string().max(1000)}).strict()).max(50),
    keys:z.array(z.object({description:z.string().min(1).max(160),quantity:z.number().int().min(0).max(99),notes:z.string().max(1000)}).strict()).max(50),
    alarms:z.array(z.object({alarmType:z.string().min(1).max(60),location:z.string().max(120),status:z.enum(["working","not_working","missing","not_tested"]),notes:z.string().max(1000)}).strict()).max(50),
    rooms:z.array(z.object({id:z.string().regex(/^roo_[a-f0-9]{32}$/),name:z.string().min(1).max(120),
      values:offlineRoom,items:z.array(z.object({id:z.string().regex(/^itm_[a-f0-9]{32}$/),name:z.string().min(1).max(160),values:offlineItem}).strict()).max(100)}).strict()).min(1).max(150),
  }).strict()).handler(async({input,context})=>{
    if(!["clerk","admin"].includes(context.user.role??""))throw new ORPCError("FORBIDDEN");
    if(!offlineIdList(input.rooms.map(r=>r.id))||!offlineIdList(input.rooms.flatMap(r=>r.items.map(i=>i.id)))||
       input.rooms.reduce((total,r)=>total+r.items.length,0)>2500)throw new ORPCError("BAD_REQUEST");
    return db.transaction(async tx=>{
      const [property]=await tx.select({id:schema.properties.id}).from(schema.properties)
        .where(and(eq(schema.properties.id,input.propertyId),eq(schema.properties.userId,context.user.id),eq(schema.properties.archived,false))).for("update");
      if(!property)throw new ORPCError("NOT_FOUND",{message:"This property is no longer available. Your report is still saved on your phone."});
      const [inserted]=await tx.insert(schema.reports).values({
        id:input.id,propertyId:property.id,userId:context.user.id,type:input.type,reference:newReference(input.type),
        clerkName:context.user.name,clerkEmail:context.user.email,inspectionDate:new Date(input.inspectionDate),...input.summary,
      }).onConflictDoNothing({target:schema.reports.id}).returning({id:schema.reports.id});
      if(!inserted){
        const [saved]=await tx.select({id:schema.reports.id}).from(schema.reports).where(and(eq(schema.reports.id,input.id),
          eq(schema.reports.userId,context.user.id),eq(schema.reports.propertyId,input.propertyId),eq(schema.reports.type,input.type)));
        const [receipt]=await tx.select({id:schema.auditLog.id}).from(schema.auditLog).where(and(eq(schema.auditLog.id,"offline-import:"+input.id),eq(schema.auditLog.userId,context.user.id)));
        if(!saved||!receipt)offlineConflict("This inspection could not be matched. No new report was created.");
        return saved;
      }
      await tx.insert(schema.auditLog).values({id:"offline-import:"+input.id,userId:context.user.id,entityType:"offline_report_import",entityId:input.id,action:"pending"});
      await tx.insert(schema.rooms).values(input.rooms.map((r,index)=>({id:r.id,reportId:input.id,name:r.name,sortOrder:index,...r.values})));
      const items=input.rooms.flatMap(r=>r.items.map((i,index)=>({id:i.id,roomId:r.id,reportId:input.id,name:i.name,sortOrder:index,...i.values})));
      for(let i=0;i<items.length;i+=200)await tx.insert(schema.items).values(items.slice(i,i+200));
      if(input.meters.length)await tx.insert(schema.meterReadings).values(input.meters.map(row=>({id:newId("met"),reportId:input.id,...row})));
      if(input.keys.length)await tx.insert(schema.keySets).values(input.keys.map(row=>({id:newId("key"),reportId:input.id,...row})));
      if(input.alarms.length)await tx.insert(schema.alarmChecks).values(input.alarms.map(row=>({id:newId("alm"),reportId:input.id,...row})));
      return inserted;
    });
  }),
  finishOfflineImport: authed.input(z.object({
    reportId:z.string().regex(/^rep_[a-f0-9]{32}$/),
    completionId:z.string().uuid(),
    roomIds:z.array(z.string().min(1).max(120)).min(1).max(150),
    photoIds:z.array(z.string().regex(/^offline-[a-fA-F0-9-]{36}$/)).max(3000),
  }).strict()).handler(async({input,context})=>{
    if(!["clerk","admin"].includes(context.user.role??""))throw new ORPCError("FORBIDDEN");
    if(!offlineIdList(input.roomIds)||!offlineIdList(input.photoIds))throw new ORPCError("BAD_REQUEST");
    return db.transaction(async tx=>{
      const [report]=await tx.select().from(schema.reports).where(and(eq(schema.reports.id,input.reportId),eq(schema.reports.userId,context.user.id))).for("update");
      if(!report)throw new ORPCError("NOT_FOUND",{message:"This report is not available to this account."});
      const [importEvent]=await tx.select().from(schema.auditLog).where(and(eq(schema.auditLog.id,"offline-import:"+report.id),eq(schema.auditLog.userId,context.user.id)));
      if(!importEvent)offlineConflict("This is not an offline import.");
      if(importEvent.action==="completed"&&importEvent.detail===input.completionId&&report.status!=="draft")return {completed:true};
      if(importEvent.action!=="pending"||report.status!=="draft"||report.lockedAt)offlineConflict("The online report changed. The phone copy has been kept.");
      const [archived]=await tx.select({id:schema.auditLog.id}).from(schema.auditLog)
        .where(and(eq(schema.auditLog.id,"report-archive:"+report.id),eq(schema.auditLog.action,"archived")));
      if(archived)offlineConflict("The online report is archived. Your phone copy has been kept.");
      const roomRows=await tx.select({id:schema.rooms.id,completed:schema.rooms.completed}).from(schema.rooms).where(eq(schema.rooms.reportId,report.id)).for("update");
      const expected=new Set(input.roomIds);
      if(roomRows.length!==expected.size||roomRows.some(r=>!expected.has(r.id)||!r.completed))
        offlineConflict("The room list changed or a room is not complete. Review the report before finishing.");
      if(input.photoIds.length){
        const uploaded=await tx.select({id:schema.photos.clientId}).from(schema.photos).where(and(eq(schema.photos.reportId,report.id),inArray(schema.photos.clientId,input.photoIds)));
        if(new Set(uploaded.map(p=>p.id)).size!==input.photoIds.length)offlineConflict("Some photos have not reached the server. Retry sync.");
      }
      const now=new Date();
      await tx.update(schema.reports).set({status:"completed",completedAt:now,updatedAt:now,pdfKey:null,pdfGeneratedAt:null}).where(eq(schema.reports.id,report.id));
      await tx.update(schema.auditLog).set({action:"completed",detail:input.completionId}).where(eq(schema.auditLog.id,importEvent.id));
      await tx.insert(schema.auditLog).values({id:newId("aud"),userId:context.user.id,entityType:"report",entityId:report.id,action:"completed"});
      return {completed:true};
    });
  }),
  addRoom: authed
    .input(
      z.object({
        reportId: z.string(),
        name: z.string().min(1).max(120),
        roomType: z.string().max(40).default("custom"),
        /** Seed the room with its template items. */
        withTemplateItems: z.boolean().default(true),
      }),
    )
    .handler(async ({ input, context }) => {
      const report = await loadReport(input.reportId, context.user.id, context.user.role);
      assertEditable(report);
      const [{ max }] = await db
        .select({ max: sql<number>`coalesce(max(${schema.rooms.sortOrder}), -1)` })
        .from(schema.rooms)
        .where(eq(schema.rooms.reportId, report.id));

      const roomId = newId("rm");
      await db.insert(schema.rooms).values({
        id: roomId,
        reportId: report.id,
        name: input.name,
        roomType: input.roomType,
        sortOrder: Number(max ?? -1) + 1,
      });

      if (input.withTemplateItems) {
        const names = templateFor(input.roomType)?.items ?? [];
        if (names.length) {
          await db.insert(schema.items).values(
            names.map((name, i) => ({ id: newId("itm"), roomId, reportId: report.id, name, sortOrder: i })),
          );
        }
      }
      await touchReport(report.id);
      const [row] = await db.select().from(schema.rooms).where(eq(schema.rooms.id, roomId));
      return row;
    }),

  updateRoom: authed
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(120).optional(),
        condition: conditionSchema,
        cleanliness: cleanlinessSchema,
        notes: z.string().max(4000).optional().nullable(),
        completed: z.boolean().optional(),
        sortOrder: z.number().int().optional(),
      }),
    )
    .handler(async ({ input, context }) => {
      const { report } = await loadRoom(input.id, context.user.id, context.user.role);
      assertEditable(report);
      const { id, ...values } = input;
      const [row] = await db
        .update(schema.rooms)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(schema.rooms.id, id))
        .returning();
      await touchReport(report.id);
      return row;
    }),

  removeRoom: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const { room, report } = await loadRoom(input.id, context.user.id, context.user.role);
    assertEditable(report);
    await db.transaction(async tx=>{
      const [current]=await tx.select().from(schema.reports).where(eq(schema.reports.id,report.id)).for("update");
      if(!current)throw new ORPCError("NOT_FOUND");assertEditable(current);
      await tx.delete(schema.photos).where(eq(schema.photos.roomId,room.id));
      await tx.delete(schema.items).where(eq(schema.items.roomId,room.id));
      await tx.delete(schema.rooms).where(eq(schema.rooms.id,room.id));
      await tx.update(schema.reports).set({updatedAt:new Date()}).where(eq(schema.reports.id,report.id));
    });
    return { ok: true };
  }),

  reorderRooms: authed
    .input(z.object({ reportId: z.string(), ids: z.array(z.string()) }))
    .handler(async ({ input, context }) => {
      const report = await loadReport(input.reportId, context.user.id, context.user.role);
      assertEditable(report);
      for (const [i, id] of input.ids.entries()) {
        await db.update(schema.rooms).set({ sortOrder: i }).where(and(eq(schema.rooms.id, id),eq(schema.rooms.reportId,report.id)));
      }
      await touchReport(report.id);
      return { ok: true };
    }),

  addItem: authed
    .input(
      z.object({
        roomId: z.string(),
        name: z.string().min(1).max(160),
        quantity: z.number().int().min(1).max(99).default(1),
      }),
    )
    .handler(async ({ input, context }) => {
      const { room, report } = await loadRoom(input.roomId, context.user.id, context.user.role);
      assertEditable(report);
      const [{ max }] = await db
        .select({ max: sql<number>`coalesce(max(${schema.items.sortOrder}), -1)` })
        .from(schema.items)
        .where(eq(schema.items.roomId, room.id));
      const id = newId("itm");
      await db.insert(schema.items).values({
        id,
        roomId: room.id,
        reportId: report.id,
        name: input.name,
        quantity: input.quantity,
        sortOrder: Number(max ?? -1) + 1,
      });
      await touchReport(report.id);
      const [row] = await db.select().from(schema.items).where(eq(schema.items.id, id));
      return row;
    }),

  updateItem: authed
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(160).optional(),
        quantity: z.number().int().min(0).max(99).optional(),
        condition: conditionSchema,
        cleanliness: cleanlinessSchema,
        description: z.string().max(4000).optional().nullable(),
        notes: z.string().max(4000).optional().nullable(),
        changeStatus: z
          .enum(["unchanged", "changed", "damaged", "missing", "cleaning_required"])
          .nullable()
          .optional(),
      }),
    )
    .handler(async ({ input, context }) => {
      const [item] = await db.select().from(schema.items).where(eq(schema.items.id, input.id));
      if (!item) throw new ORPCError("NOT_FOUND", { message: "Item not found" });
      const report = await loadReport(item.reportId, context.user.id, context.user.role);
      assertEditable(report);
      const { id, ...values } = input;
      const [row] = await db
        .update(schema.items)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(schema.items.id, id))
        .returning();
      await touchReport(report.id);
      return row;
    }),

  /** One round-trip for a whole room — used by the mobile offline sync queue. */
  saveRoomBatch: authed
    .input(
      z.object({
        roomId: z.string(),
        room: z
          .object({
            condition: conditionSchema,
            cleanliness: cleanlinessSchema,
            notes: z.string().max(4000).optional().nullable(),
            completed: z.boolean().optional(),
          })
          .optional(),
        items: z
          .array(
            z.object({
              id: z.string(),
              condition: conditionSchema,
              cleanliness: cleanlinessSchema,
              description: z.string().max(4000).optional().nullable(),
              notes: z.string().max(4000).optional().nullable(),
              changeStatus: z
                .enum(["unchanged", "changed", "damaged", "missing", "cleaning_required"])
                .nullable()
                .optional(),
            }),
          )
          .default([]),
      }),
    )
    .handler(async ({ input, context }) => {
      const { room, report } = await loadRoom(input.roomId, context.user.id, context.user.role);
      assertEditable(report);
      await db.transaction(async tx => {
        if (input.room) {
          await tx
            .update(schema.rooms)
            .set({ ...input.room, updatedAt: new Date() })
            .where(eq(schema.rooms.id, room.id));
        }
        for (const item of input.items) {
          const { id, ...values } = item;
          await tx
            .update(schema.items)
            .set({ ...values, updatedAt: new Date() })
            .where(and(eq(schema.items.id, id), eq(schema.items.roomId, room.id)));
        }
        await tx.update(schema.reports).set({ updatedAt: new Date() }).where(eq(schema.reports.id, report.id));
      });
      return { ok: true, savedItems: input.items.length };
    }),

  removeItem: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const [item] = await db.select().from(schema.items).where(eq(schema.items.id, input.id));
    if (!item) throw new ORPCError("NOT_FOUND");
    const report = await loadReport(item.reportId, context.user.id, context.user.role);
    assertEditable(report);
    await db.transaction(async tx=>{
      const [current]=await tx.select().from(schema.reports).where(eq(schema.reports.id,report.id)).for("update");
      if(!current)throw new ORPCError("NOT_FOUND");assertEditable(current);
      await tx.delete(schema.photos).where(eq(schema.photos.itemId,item.id));
      await tx.delete(schema.items).where(eq(schema.items.id,item.id));
      await tx.update(schema.reports).set({updatedAt:new Date()}).where(eq(schema.reports.id,report.id));
    });
    return { ok: true };
  }),
};
