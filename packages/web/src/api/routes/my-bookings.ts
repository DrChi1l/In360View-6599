import { createHash } from "node:crypto";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { bookingLinkId, bookingProgress, linkType, reportLinkId } from "../lib/booking-progress";
import { bookingDownloadAllowed, bookingPropertyMatches, bookingReportType, requiredEmails } from "../lib/booking-progress-policy";
import { adminOnly } from "../middleware/auth";
import { presignGet } from "../lib/s3";
import { base } from "../__core/app";
import { db } from "../database";
import * as schema from "../database/schema";
import {
  bookingsForEmail,
  customerView,
  emailForToken,
  normaliseEmail,
  sendLinkEmail,
  siteOrigin,
} from "../lib/booking-customer";

const digest = (s: string) => createHash("sha256").update(s).digest("hex");

/** Hourly counter in the shared rate-limit table; returns false once `max` is passed. */
async function underLimit(key: string, max: number) {
  const hour = Math.floor(Date.now() / 3_600_000);
  const [rate] = await db
    .insert(schema.tenantRateLimits)
    .values({ key: `${key}:${hour}`, hits: 1, expiresAt: new Date((hour + 2) * 3_600_000) })
    .onConflictDoUpdate({
      target: schema.tenantRateLimits.key,
      set: { hits: sql`${schema.tenantRateLimits.hits} + 1` },
    })
    .returning();
  return rate.hits <= max;
}

async function staffBooking(id:string){
  const [booking]=await db.select().from(schema.bookingRequests).where(eq(schema.bookingRequests.id,id));
  if(!booking || !["confirmed","done"].includes(booking.status))throw new ORPCError("NOT_FOUND");
  return booking;
}

async function bookingCandidates(booking:typeof schema.bookingRequests.$inferSelect, owner:string, id?:string){
  const r=schema.reports,p=schema.properties;
  const type=bookingReportType(booking.inspectionType);
  if(!type)return [];
  const rows=await db.select({report:{id:r.id,type:r.type,inspectionDate:r.inspectionDate,reference:r.reference,status:r.status},property:p})
    .from(r).innerJoin(p,and(eq(p.id,r.propertyId),eq(p.userId,owner)))
    .where(and(eq(r.userId,owner),eq(r.type,type),id?eq(r.id,id):undefined,
      sql`lower(trim(${p.landlordEmail})) = ${normaliseEmail(booking.contactEmail)}`,
      sql`not exists(select 1 from ${schema.auditLog} where ${schema.auditLog.id} = 'report-booking:' || ${r.id})`))
    .orderBy(desc(r.inspectionDate)).limit(id?1:50);
  return rows.filter(x=>bookingPropertyMatches(booking,x.property)).map(x=>x.report);
}

/**
 * Public "My bookings" for people who booked through the website. They have
 * no account: they ask for a link by email, or use the one in any booking email.
 */
export const myBookings = {
  /**
   * Emails a fresh private link — only if that address has bookings, and the
   * answer is the same either way so nobody can probe who has booked.
   */
  requestLink: base
    .input(z.object({ email: z.string().email().max(200), locale: z.enum(["en", "es"]).default("en") }))
    .handler(async ({ input, context }) => {
      const email = normaliseEmail(input.email);
      const allowed =
        (await underLimit(`booking-link:${digest(email)}`, 3)) && (await underLimit("booking-link:all", 200));
      if (!allowed) {
        throw new ORPCError("TOO_MANY_REQUESTS", {
          message:
            input.locale === "es"
              ? "Ha pedido demasiados enlaces. Inténtelo de nuevo dentro de una hora."
              : "Too many link requests. Please try again in an hour.",
        });
      }
      const rows = await bookingsForEmail(email);
      if (rows.length) await sendLinkEmail(email, input.locale, siteOrigin(context.headers), rows.length);
      return { ok: true };
    }),

  /** The bookings behind a private link. */
  list: base.input(z.object({ token: z.string().max(100) })).handler(async ({ input }) => {
    const email = await emailForToken(input.token);
    if (!email) {
      throw new ORPCError("NOT_FOUND", { message: "This link has expired or is not valid." });
    }
    const rows = await bookingsForEmail(email);
    const progress=await bookingProgress(rows);
    return { email, freshForDownload: await emailForToken(input.token,30)===email, bookings: rows.map(b=>{
      const p=progress.get(b.id);
      return {...customerView(b),trackingId:b.id,reportStage:b.status==="done"?p?.stage??null:null,reportSentAt:p?.sentAt??null,canDownload:!!p?.key};
    }) };
  }),
  download:base.input(z.object({token:z.string().max(100),bookingId:z.string().min(1).max(100)})).handler(async({input})=>{
    const email=await emailForToken(input.token,30);
    if(!email)throw new ORPCError("NOT_FOUND");
    const [booking]=await db.select().from(schema.bookingRequests).where(and(eq(schema.bookingRequests.id,input.bookingId),eq(schema.bookingRequests.contactEmail,normaliseEmail(email))));
    if(!booking||!bookingDownloadAllowed(booking.contactEmail,email))throw new ORPCError("NOT_FOUND");
    const release=(await bookingProgress([booking])).get(booking.id);
    if(!release?.key)throw new ORPCError("NOT_FOUND");
    return {url:await presignGet(release.key,60,true)};
  }),
  progressForStaff:adminOnly.input(z.object({bookingId:z.string().max(100)})).handler(async({input,context})=>{
    const booking=await staffBooking(input.bookingId);
    const progress=(await bookingProgress([booking])).get(booking.id);
    const [assigned]=await db.select({owner:schema.auditLog.userId}).from(schema.auditLog).where(eq(schema.auditLog.id,bookingLinkId(booking.id)));
    if(assigned&&assigned.owner!==context.user.id)throw new ORPCError("FORBIDDEN");
    return {reportId:progress?.reportId??null,stage:progress?.stage??null,requiredRecipients:requiredEmails(booking),
      candidates:assigned?[]:await bookingCandidates(booking,context.user.id)};
  }),
  linkReport:adminOnly.input(z.object({bookingId:z.string().max(100),reportId:z.string().max(100)})).handler(async({input,context})=>{
    const booking=await staffBooking(input.bookingId);
    const [candidate]=await bookingCandidates(booking,context.user.id,input.reportId);
    if(!candidate)throw new ORPCError("CONFLICT",{message:"This report does not match the booking or is already linked."});
    await db.transaction(async tx=>{
      const [bookingLink]=await tx.insert(schema.auditLog).values({id:bookingLinkId(booking.id),userId:context.user.id,
        entityType:linkType,entityId:booking.id,action:"linked",detail:candidate.id}).onConflictDoNothing().returning({id:schema.auditLog.id});
      if(!bookingLink)throw new ORPCError("CONFLICT",{message:"This booking is already linked to a report."});
      const [reportLink]=await tx.insert(schema.auditLog).values({id:reportLinkId(candidate.id),userId:context.user.id,
        entityType:linkType,entityId:candidate.id,action:"linked",detail:booking.id}).onConflictDoNothing().returning({id:schema.auditLog.id});
      if(!reportLink)throw new ORPCError("CONFLICT",{message:"This report is already linked to another booking."});
    });
    return {ok:true};
  }),
  unlinkReport:adminOnly.input(z.object({bookingId:z.string().max(100),reportId:z.string().max(100)})).handler(async({input,context})=>{
    await db.transaction(async tx=>{
      const [removed]=await tx.delete(schema.auditLog).where(and(eq(schema.auditLog.id,bookingLinkId(input.bookingId)),
        eq(schema.auditLog.userId,context.user.id),eq(schema.auditLog.detail,input.reportId))).returning({id:schema.auditLog.id});
      if(!removed)throw new ORPCError("NOT_FOUND");
      await tx.delete(schema.auditLog).where(and(eq(schema.auditLog.id,reportLinkId(input.reportId)),
        eq(schema.auditLog.userId,context.user.id),eq(schema.auditLog.detail,input.bookingId)));
    });
    return {ok:true};
  }),
};
