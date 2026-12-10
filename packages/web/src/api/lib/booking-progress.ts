import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "../database";
import { auditLog, reports } from "../database/schema";
import type { BookingRow } from "./booking-customer";
import { bookingReportType, dispatchMatches, finalLock, requiredEmails } from "./booking-progress-policy";

const linkType = "booking_report_link";
export const bookingLinkId = (id: string) => "booking-report:" + id;
export const reportLinkId = (id: string) => "report-booking:" + id;
export const dispatchType = "booking_final_dispatch";
export async function bookingProgress(bookings: BookingRow[]) {
  const active=bookings.filter(b=>b.status==="confirmed"||b.status==="done");
  if(!active.length)return new Map<string,{reportId:string;stage:"preparing"|"signatures"|"finalised"|"sent";key:string|null;sentAt:Date|null}>();
  const linked=await db.select({link:auditLog,report:reports}).from(auditLog)
    .innerJoin(reports,and(eq(reports.id,auditLog.detail),eq(reports.userId,auditLog.userId)))
    .where(and(inArray(auditLog.id,active.map(b=>bookingLinkId(b.id))),eq(auditLog.entityType,linkType),eq(auditLog.action,"linked")));
  const locked=linked.filter(x=>finalLock(x.report)&&x.report.pdfKey);
  const events=locked.length?await db.select().from(auditLog)
    .where(and(eq(auditLog.entityType,dispatchType),eq(auditLog.action,"accepted"),inArray(auditLog.entityId,locked.map(x=>x.report.id))))
    .orderBy(desc(auditLog.createdAt)):[];
  return new Map(linked.flatMap(({link,report})=>{
    const b=active.find(row=>row.id===link.entityId);
    if(!b || report.type!==bookingReportType(b.inspectionType))return [];
    const sent=b.status==="done"&&finalLock(report)&&report.pdfKey&&report.lockedAt
      ?events.find(e=>e.entityId===report.id&&e.userId===report.userId&&dispatchMatches(e.detail,report.pdfKey!,report.lockedAt!,requiredEmails(b)))
      :null;
    const stage=sent?"sent":finalLock(report)?"finalised":report.status==="completed"&&report.type!=="mid_term"?"signatures":"preparing";
    return [[b.id,{reportId:report.id,stage,key:sent?report.pdfKey:null,sentAt:sent?.createdAt??null}]] as const;
  }));
}

export { linkType };
