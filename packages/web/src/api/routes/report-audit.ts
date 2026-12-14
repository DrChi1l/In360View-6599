import { ORPCError } from "@orpc/server";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../database";
import * as schema from "../database/schema";
import { authed } from "../middleware/auth";
import { buildReportAuditPDF, type AuditEvent } from "../lib/report-audit-pdf";

// These identifiers are read-only; booking workflow changes ship separately.
const reportLinkId=(id:string)=>"report-booking:"+id;
const bookingLinkId=(id:string)=>"booking-report:"+id;
const linkType="booking_report_link";

const reportLabels={created:"Inspection record created",redrafted_reusing_photos:"Unsigned re-draft created using existing photos",unsigned_redraft_created:"Unsigned re-draft created",completed:"Report marked complete",signed:"Signature recorded",locked:"Report finalised and locked",emailed:"Final-report email accepted for sending",emailed_clerk_copy:"Unsigned-by-tenant copy accepted for sending",published:"Final report published to a client account",publication_revoked:"Client access revoked"} as const;
const bookingLabels={confirmed:"Booking confirmed",rescheduled:"Appointment rescheduled",done:"Visit marked complete",declined:"Booking declined",new:"Booking reopened as enquiry"} as const;

export const reportAudit={
 download:authed.input(z.object({reportId:z.string().min(1).max(100)})).handler(async({input,context})=>{
  const r=schema.reports,p=schema.properties,a=schema.auditLog,tr=schema.tenantReports;
  const [record]=await db.select({report:r,addressLine1:p.addressLine1,addressLine2:p.addressLine2,city:p.city,postcode:p.postcode})
    .from(r).innerJoin(p,eq(p.id,r.propertyId))
    .where(and(eq(r.id,input.reportId),eq(r.userId,context.user.id),eq(p.userId,context.user.id)));
  if(!record)throw new ORPCError("NOT_FOUND");
  const {report}=record;
  const [entries,shares,reverse]=await Promise.all([
    db.select({action:a.action,detail:a.detail,at:a.createdAt}).from(a).where(and(eq(a.entityType,"report"),eq(a.entityId,report.id),inArray(a.action,Object.keys(reportLabels)))).orderBy(asc(a.createdAt),asc(a.id)).limit(1001),
    db.select({id:tr.id,createdAt:tr.createdAt,sentAt:tr.sentAt,submittedAt:tr.submittedAt,
      signer:sql<string|null>`case when ${tr.submittedAt} is not null and exists (
        select 1 from ${schema.tenantAssets} where ${schema.tenantAssets.shareId}=${tr.id}
        and ${schema.tenantAssets.id}=(${tr.response}::jsonb->>'signatureAssetId')
        and ${schema.tenantAssets.kind}='signature' and ${schema.tenantAssets.ready}=true
      ) then ${tr.response}::jsonb->>'name' else null end`}).from(tr).where(eq(tr.sourceReportId,report.id)).orderBy(asc(tr.createdAt)).limit(1001),
    db.select({bookingId:a.detail}).from(a).where(and(eq(a.id,reportLinkId(report.id)),eq(a.entityType,linkType),eq(a.userId,context.user.id),eq(a.action,"linked"))).limit(1),
  ]);
  const events:AuditEvent[]=entries.map(e=>({at:e.at,label:reportLabels[e.action as keyof typeof reportLabels],detail:
    ["signed","locked","emailed","emailed_clerk_copy","redrafted_reusing_photos","unsigned_redraft_created"].includes(e.action) ? e.detail?.slice(0,1400) : undefined}));
  if(!entries.some(e=>e.action==="created"))events.push({at:report.createdAt,label:"Inspection record created on server"});
  if(report.completedAt&&!entries.some(e=>e.action==="completed"))events.push({at:report.completedAt,label:"Report marked complete"});
  if(report.lockedAt&&!entries.some(e=>e.action==="locked"))events.push({at:report.lockedAt,label:"Report finalised and locked"});
  // Use metadata only; never select private links, signature images, or tenant comments.
  for(const share of shares){
    events.push({at:share.createdAt,label:"Tenant review link created"});
    if(share.sentAt)events.push({at:share.sentAt,label:"Tenant review invitation accepted for sending"});
    if(share.submittedAt){
      events.push({at:share.submittedAt,label:share.signer?"Tenant signed and submitted review":"Tenant review submitted",detail:share.signer?.slice(0,160)});
    }
  }
  const tenantDelivery=shares.length?await db.select({at:a.createdAt}).from(a).where(and(eq(a.entityType,"tenant_review"),inArray(a.entityId,shares.map(s=>s.id)),eq(a.action,"emailed"))).orderBy(asc(a.createdAt)).limit(1001):[];
  for(const e of tenantDelivery)events.push({at:e.at,label:"Final reviewed PDF email accepted for sending"});
  let bookingReference:string|null=null;
  const bookingId=reverse[0]?.bookingId;
  if(bookingId){
    const [linked]=await db.select({booking:schema.bookingRequests,at:a.createdAt}).from(a)
      .innerJoin(schema.bookingRequests,eq(schema.bookingRequests.id,a.entityId))
      .where(and(eq(a.id,bookingLinkId(bookingId)),eq(a.entityType,linkType),eq(a.userId,context.user.id),eq(a.action,"linked"),eq(a.detail,report.id)));
    if(linked){
      const b=linked.booking;bookingReference=b.reference;
      events.push({at:b.createdAt,label:"Booking enquiry received",detail:b.reference});
      if(b.confirmationSentAt)events.push({at:b.confirmationSentAt,label:"Latest booking confirmation email recorded as sent"});
      events.push({at:linked.at,label:"Booking linked to inspection",detail:b.reference});
      const changes=await db.select({at:a.createdAt,action:a.action,detail:a.detail}).from(a)
        .where(and(eq(a.entityType,"booking"),eq(a.entityId,b.id),inArray(a.action,Object.keys(bookingLabels))))
        .orderBy(asc(a.createdAt)).limit(1001);
      for(const e of changes)events.push({at:e.at,label:bookingLabels[e.action as keyof typeof bookingLabels],detail:e.detail});
    }
  }
  const reference=report.reference??report.id;
  const bytes=await buildReportAuditPDF({
    reference:bookingReference?reference+" | Booking "+bookingReference:reference,
    address:[record.addressLine1,record.addressLine2,record.city,record.postcode].filter(Boolean).join(", "),
    status:report.lockedAt?"Finalised":report.status==="completed"?"Complete, not finalised":"Draft",
    events, exportedAt:new Date(), incomplete:events.length>1000,
  });
  return {filename:"In360View-Audit-"+reference.replace(/[^A-Za-z0-9_-]/g,"-").slice(0,70)+".pdf",base64:Buffer.from(bytes).toString("base64")};
 }),
};
