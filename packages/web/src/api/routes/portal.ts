import { desc, eq, ne, and, isNotNull, sql } from "drizzle-orm";
import { db } from "../database";
import * as schema from "../database/schema";
import { authed } from "../middleware/auth";

/**
 * The agency portal: what an agency account can follow without any inspection tools.
 * Bookings are matched by the account's email (the one used on the booking form); reports and
 * invoices by the agency link on the property and the invoice.
 */
async function requestsFor(email: string) {
  return db
      .select({
        id: schema.bookingRequests.id,
        reference: schema.bookingRequests.reference,
        status: schema.bookingRequests.status,
        propertyAddress: schema.bookingRequests.propertyAddress,
        inspectionType: schema.bookingRequests.inspectionType,
        requestedDate: schema.bookingRequests.requestedDate,
        requestedTime: schema.bookingRequests.requestedTime,
        confirmedDate: schema.bookingRequests.confirmedDate,
        confirmedTime: schema.bookingRequests.confirmedTime,
        createdAt: schema.bookingRequests.createdAt,
      })
      .from(schema.bookingRequests)
      .where(sql`lower(${schema.bookingRequests.contactEmail}) = ${email}`)
      .orderBy(desc(schema.bookingRequests.createdAt))
      .limit(100);
}

export const portal = {
  requests: authed.handler(({ context }) => requestsFor(context.user.email.trim().toLowerCase())),
  overview: authed.handler(async ({ context }) => {
    const email = context.user.email.trim().toLowerCase();

    const bookings = await requestsFor(email);

    const reports = await db
      .select({
        id: schema.reports.id,
        ownReport: sql<boolean>`${schema.reports.userId} = ${context.user.id}`,
        type: schema.reports.type,
        status: schema.reports.status,
        reference: schema.reports.reference,
        inspectionDate: schema.reports.inspectionDate,
        completedAt: schema.reports.completedAt,
        addressLine1: schema.properties.addressLine1,
        city: schema.properties.city,
        postcode: schema.properties.postcode,
        roomCount: sql<number>`(select count(*) from rooms where rooms.report_id = reports.id)`,
        completedRooms: sql<number>`(select count(*) from rooms where rooms.report_id = reports.id and rooms.completed = true)`,
      })
      .from(schema.reports)
      .innerJoin(schema.properties, eq(schema.properties.id, schema.reports.propertyId))
      .where(eq(schema.reports.userId, context.user.id))
      .orderBy(desc(schema.reports.inspectionDate))
      .limit(100);

    const [latestInvoice] = await db
      .select()
      .from(schema.invoices)
      .where(and(eq(schema.invoices.clientUserId, context.user.id), ne(schema.invoices.status, "draft")))
      .orderBy(desc(schema.invoices.issueDate), desc(schema.invoices.createdAt))
      .limit(1);

    // Only an explicitly assigned agency sees a countdown before publication.
    const assignedTenantReviews=context.user.role==="agency"?await db.select({
      id:schema.reports.id,reference:schema.reports.reference,addressLine1:schema.properties.addressLine1,city:schema.properties.city,
      dueAt:schema.tenantReports.reviewDueAt,submittedAt:schema.tenantReports.submittedAt,finalisedAt:sql<string|null>`(select e.detail::jsonb->>'at' from audit_log e where e.entity_type='tenant_review' and e.entity_id=${schema.tenantReports.id} and e.action in ('finalised','finalised_no_response') order by e.created_at desc limit 1)`,
    }).from(schema.reports)
      .innerJoin(schema.properties,eq(schema.properties.id,schema.reports.propertyId))
      .innerJoin(schema.tenantReports,sql`${schema.tenantReports.id}=(select t.id from tenant_reports t where t.source_report_id=${schema.reports.id} order by t.created_at desc limit 1)`)
      .where(and(eq(schema.properties.agencyUserId,context.user.id),isNotNull(schema.tenantReports.reviewDueAt)))
      .orderBy(desc(schema.tenantReports.createdAt)).limit(100):[];
    const now=Date.now();
    const tenantReviewTracking=assignedTenantReviews.map(({submittedAt,dueAt,...row})=>({...row,dueAt:dueAt?.toISOString()??null,
      status:submittedAt?"submitted" as const:dueAt&&dueAt.getTime()<=now?"deadline_passed" as const:"open" as const}));
    return {
      tenantReviewTracking,
      account: { name: context.user.name, email: context.user.email, companyName: context.user.companyName ?? null, phone: context.user.phone ?? null },
      bookings,
      reports,
      latestInvoice: latestInvoice ?? null,
    };
  }),
};
