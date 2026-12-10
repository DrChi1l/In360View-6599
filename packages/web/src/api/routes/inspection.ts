import { ORPCError } from "@orpc/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../database";
import * as schema from "../database/schema";
import { templateFor } from "../lib/domain";
import { newId,newReference } from "../lib/ids";
import { authed } from "../middleware/auth";
import { assertEditable, loadReport } from "./reports";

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
export const inspection = {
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
