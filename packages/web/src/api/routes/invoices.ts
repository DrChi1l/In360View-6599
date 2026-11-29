import { ORPCError } from "@orpc/server";
import { and, desc, eq, gte, inArray, lt, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../database";
import * as schema from "../database/schema";
import { loadLogoBytes } from "../lib/brand";
import { getObjectBytes, presignGet } from "../lib/s3";
import { buildInvoicePdf } from "../lib/invoice-pdf";
import { newId } from "../lib/ids";
import { DEFAULT_RATES, paymentInfo } from "../lib/invoice-config";
import { REPORT_TYPE_LABELS, canIssueInvoices, canManageInvoice, isClerkInvoice, type ReportType } from "../lib/domain";
import { authed } from "../middleware/auth";

const invoiceIssuer = authed.use(async ({ context, next }) => {
  if (!canIssueInvoices(context.user.role)) throw new ORPCError("FORBIDDEN", { message: "Invoice creation requires an admin or clerk account." });
  return next({ context });
});
type InvoiceUser = { id: string; role?: string | null };
const eligibleStatus = () => inArray(schema.reports.status, ["completed", "signed"]);
function clientMatch(client: { id: string; email: string; role: string }) {
  return or(
    eq(schema.properties.agencyUserId, client.id),
    client.role === "landlord" && client.email.trim()
      ? sql`lower(trim(${schema.properties.landlordEmail})) = ${client.email.trim().toLowerCase()}`
      : undefined
  )!;
}
// The clerk may select only accounts associated with their properties or inspections.
async function clerkClients(userId: string) {
  return db.selectDistinct({
    id: schema.profiles.id, name: schema.profiles.name, email: schema.profiles.email,
    companyName: schema.profiles.companyName, role: schema.profiles.role,
  }).from(schema.profiles).innerJoin(schema.properties, or(
    sql`${schema.properties.agencyUserId} = ${schema.profiles.id}::text`,
    sql`${schema.profiles.role} = 'landlord' and trim(${schema.profiles.email}) <> '' and lower(trim(${schema.properties.landlordEmail})) = lower(trim(${schema.profiles.email}))`
  )).where(and(
    ne(schema.profiles.id, userId),
    or(eq(schema.properties.userId, userId), sql`exists (select 1 from ${schema.reports} where ${schema.reports.propertyId} = ${schema.properties.id} and ${schema.reports.userId} = ${userId})`)
  )).orderBy(schema.profiles.companyName, schema.profiles.name);
}
async function clerkClient(userId: string, clientId: string) {
  const client = (await clerkClients(userId)).find(c => c.id === clientId);
  if (!client) throw new ORPCError("FORBIDDEN", { message: "Choose a client linked to your properties or inspections." });
  return client;
}
function manageableBy(user: InvoiceUser, id: string) {
  return and(eq(schema.invoices.id, id), user.role === "admin" ? undefined : eq(schema.invoices.createdBy, user.id));
}


const lineSchema = z.object({
  reportId: z.string().optional().nullable(),
  description: z.string().min(1).max(300),
  rate: z.number().min(0).max(100_000),
  qty: z.number().int().min(1).max(1000),
});

const round2 = (n: number) => Math.round(n * 100) / 100;

function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  return { start: new Date(Date.UTC(y, m - 1, 1)), end: new Date(Date.UTC(y, m, 1)) };
}

async function nextNumber(clerk: boolean) {
  const [row] = await db
    .select({ max: clerk
      ? sql<number>`coalesce(max(cast(substring(${schema.invoices.number} from 4) as integer)), 0)`
      : sql<number>`coalesce(max(cast(${schema.invoices.number} as integer)), 0)` })
    .from(schema.invoices)
    .where(clerk ? sql`${schema.invoices.number} ~ '^CL-[0-9]+

/** Completed/signed jobs that could go on an invoice, with a suggested line for each. */
async function jobLines(where: ReturnType<typeof and>) {
  const rows = await db
    .select({ report: schema.reports, property: schema.properties })
    .from(schema.reports)
    .innerJoin(schema.properties, eq(schema.properties.id, schema.reports.propertyId))
    .where(where)
    .orderBy(schema.reports.inspectionDate);
  return rows.map(({ report, property }) => ({
    reportId: report.id,
    inspectionDate: report.inspectionDate,
    reference: report.reference,
    type: report.type,
    description: `${[property.addressLine1, property.city].filter(Boolean).join(", ")} (${
      REPORT_TYPE_LABELS[report.type as ReportType] ?? report.type
    })`,
    rate: DEFAULT_RATES[report.type] ?? 0,
    qty: 1,
  }));
}

/** Admins see all; clerks see their issued invoices and non-draft invoices addressed to them. */
function visibleTo(user: { id: string; role?: string | null }, id?: string) {
  if (user.role === "admin") return id ? eq(schema.invoices.id, id) : undefined;
  const received = and(eq(schema.invoices.clientUserId, user.id), ne(schema.invoices.status, "draft"));
  const own = user.role === "clerk" ? or(eq(schema.invoices.createdBy, user.id), received) : received;
  return id ? and(eq(schema.invoices.id, id), own) : own;
}

// Branding comes from the issuer, never the viewing customer.
async function issuerDetails(createdBy: string | null) {
  if (!createdBy || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(createdBy)) return null;
  const [issuer] = await db.select({ logo: schema.profiles.reportLogo, name: schema.profiles.name, companyName: schema.profiles.companyName }).from(schema.profiles).where(eq(schema.profiles.id, createdBy));
  return issuer ?? null;
}
function invoicePaymentInfo(number: string, issuer: Awaited<ReturnType<typeof issuerDetails>>) {
  // Never disclose or direct independent clerk invoices to the In360View operator bank account.
  if (!isClerkInvoice(number)) return paymentInfo();
  return [issuer?.companyName || issuer?.name || "Inventory clerk", "Contact the invoice issuer for payment details."];
}
export const invoices = {
  /** Accounts that have jobs, to pick a client from. */
  clients: invoiceIssuer.handler(async ({ context }) => {
    if (context.user.role === "clerk") return clerkClients(context.user.id);
    return db
      .select({
        id: schema.profiles.id,
        name: schema.profiles.name,
        email: schema.profiles.email,
        companyName: schema.profiles.companyName,
        role: schema.profiles.role,
      })
      .from(schema.profiles)
      .orderBy(schema.profiles.companyName, schema.profiles.name);
  }),

  /** Billable jobs for a client: one month (`month`, YYYY-MM) or a single job (`reportId`). */
  candidates: invoiceIssuer
    .input(
      z.object({
        clientUserId: z.string(),
        month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
        reportId: z.string().optional(),
      }),
    )
    .handler(async ({ input }) => {
      const client = context.user.role === "clerk" ? await clerkClient(context.user.id, input.clientUserId) : null;
      const conds = [
        client ? clientMatch(client) : or(eq(schema.properties.agencyUserId, input.clientUserId), eq(schema.reports.userId, input.clientUserId))!,
        eligibleStatus(),
      ];
      if (client) conds.push(eq(schema.reports.userId, context.user.id));
      if (input.reportId) conds.push(eq(schema.reports.id, input.reportId));
      else if (input.month) {
        const { start, end } = monthRange(input.month);
        conds.push(gte(schema.reports.inspectionDate, start), lt(schema.reports.inspectionDate, end));
      } else throw new ORPCError("BAD_REQUEST", { message: "Choose a month or a job." });
      return jobLines(and(...conds));
    }),

  list: authed.handler(async ({ context }) => {
    return db
      .select()
      .from(schema.invoices)
      .where(visibleTo(context.user))
      .orderBy(desc(schema.invoices.issueDate), desc(schema.invoices.createdAt))
      .limit(200);
  }),

  get: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const [row] = await db.select().from(schema.invoices).where(visibleTo(context.user, input.id));
    if (!row) throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
    const issuer = await issuerDetails(row.createdBy);
    const key = issuer?.logo;
    return { ...row, canManage: canManageInvoice(context.user.role, context.user.id, row.createdBy), paymentInfo: invoicePaymentInfo(row.number, issuer), logoUrl: key ? await presignGet(key) : null };
  }),

  /** The invoice as a PDF, base64-encoded for the browser to save. */
  pdf: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const [row] = await db.select().from(schema.invoices).where(visibleTo(context.user, input.id));
    if (!row) throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
    const issuer = await issuerDetails(row.createdBy);
    const key = issuer?.logo;
    const logo = key ? await getObjectBytes(key) : null;
    if (key && !logo) throw new ORPCError("PRECONDITION_FAILED", { message: "The issuer's logo could not be loaded. Please retry." });
    const bytes = await buildInvoicePdf({
      number: row.number,
      clientName: row.clientName,
      clientAddress: row.clientAddress,
      issueDate: row.issueDate,
      lines: row.lines,
      total: row.total,
      paymentInfo: invoicePaymentInfo(row.number, issuer),
      logoBytes: logo ?? await loadLogoBytes(),
    });
    return { filename: `Invoice ${row.number} - ${row.clientName}.pdf`.replace(/[\\/:*?"<>|]/g, ""), base64: Buffer.from(bytes).toString("base64") };
  }),

  create: invoiceIssuer
    .input(
      z.object({
        clientUserId: z.string().optional().nullable(),
        clientName: z.string().min(1).max(200),
        clientAddress: z.string().max(500).optional().nullable(),
        issueDate: z.coerce.date().optional(),
        kind: z.enum(["month", "job", "custom"]),
        periodMonth: z.string().regex(/^\d{4}-\d{2}$/).optional().nullable(),
        lines: z.array(lineSchema).min(1).max(200),
      }),
    )
    .handler(async ({ input, context }) => {
      const clerk = context.user.role === "clerk";
      if (clerk) {
        const client = input.clientUserId ? await clerkClient(context.user.id, input.clientUserId) : null;
        const refs = [...new Set(input.lines.flatMap(l => l.reportId ? [l.reportId] : []))];
        if (refs.length) {
          const jobs = await db.select({ id: schema.reports.id }).from(schema.reports)
            .innerJoin(schema.properties, eq(schema.reports.propertyId, schema.properties.id))
            .where(and(inArray(schema.reports.id, refs), eq(schema.reports.userId, context.user.id), eligibleStatus(), client ? clientMatch(client) : undefined));
          if (jobs.length !== refs.length) throw new ORPCError("FORBIDDEN", { message: "Only your own completed inspections for this client may be invoiced." });
        }
      }
      const total = round2(input.lines.reduce((sum, l) => sum + round2(l.rate) * l.qty, 0));
      // Retry on a number clash (two admins issuing at the same moment).
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const [row] = await db
            .insert(schema.invoices)
            .values({
              id: newId("inv"),
              number: await nextNumber(clerk),
              clientUserId: input.clientUserId ?? null,
              clientName: input.clientName,
              clientAddress: input.clientAddress ?? null,
              issueDate: input.issueDate ?? new Date(),
              kind: input.kind,
              periodMonth: input.periodMonth ?? null,
              lines: input.lines.map((l) => ({ ...l, rate: round2(l.rate) })),
              total,
              createdBy: context.user.id,
            })
            .returning();
          await db.insert(schema.auditLog).values({
            id: newId("aud"),
            userId: context.user.id,
            entityType: "invoice",
            entityId: row.id,
            action: "created",
            detail: `${row.number} · ${row.clientName} · £${total.toFixed(2)}`,
          });
          return row;
        } catch (error) {
          if (attempt === 2) throw error;
        }
      }
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }),

  setStatus: invoiceIssuer
    .input(z.object({ id: z.string(), status: z.enum(["draft", "sent", "paid"]) }))
    .handler(async ({ input, context }) => {
      const [row] = await db
        .update(schema.invoices)
        .set({ status: input.status, updatedAt: new Date() })
        .where(manageableBy(context.user, input.id))
        .returning();
      if (!row) throw new ORPCError("NOT_FOUND");
      return row;
    }),

  remove: invoiceIssuer.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const removed = await db.delete(schema.invoices).where(and(manageableBy(context.user, input.id),
      context.user.role === "clerk" ? eq(schema.invoices.status, "draft") : undefined)).returning({ id: schema.invoices.id });
    if (!removed.length) throw new ORPCError("NOT_FOUND", { message: "Invoice not found or not eligible for deletion." });
    return { ok: true };
  }),
};
` : sql`${schema.invoices.number} ~ '^[0-9]+

/** Completed/signed jobs that could go on an invoice, with a suggested line for each. */
async function jobLines(where: ReturnType<typeof and>) {
  const rows = await db
    .select({ report: schema.reports, property: schema.properties })
    .from(schema.reports)
    .innerJoin(schema.properties, eq(schema.properties.id, schema.reports.propertyId))
    .where(where)
    .orderBy(schema.reports.inspectionDate);
  return rows.map(({ report, property }) => ({
    reportId: report.id,
    inspectionDate: report.inspectionDate,
    reference: report.reference,
    type: report.type,
    description: `${[property.addressLine1, property.city].filter(Boolean).join(", ")} (${
      REPORT_TYPE_LABELS[report.type as ReportType] ?? report.type
    })`,
    rate: DEFAULT_RATES[report.type] ?? 0,
    qty: 1,
  }));
}

/** Admins see every invoice; anyone else only their own, and never a draft. */
function visibleTo(user: { id: string; role?: string | null }, id?: string) {
  if (user.role === "admin") return id ? eq(schema.invoices.id, id) : undefined;
  const own = and(eq(schema.invoices.clientUserId, user.id), ne(schema.invoices.status, "draft"))!;
  return id ? and(eq(schema.invoices.id, id), own) : own;
}

// Branding comes from the issuer, never the viewing customer.
async function issuerLogo(createdBy: string | null) {
  if (!createdBy || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(createdBy)) return null;
  const [issuer] = await db.select({ logo: schema.profiles.reportLogo }).from(schema.profiles).where(eq(schema.profiles.id, createdBy));
  return issuer?.logo ?? null;
}
export const invoices = {
  /** Accounts that have jobs, to pick a client from. */
  clients: invoiceIssuer.handler(async () => {
    return db
      .select({
        id: schema.profiles.id,
        name: schema.profiles.name,
        email: schema.profiles.email,
        companyName: schema.profiles.companyName,
        role: schema.profiles.role,
      })
      .from(schema.profiles)
      .orderBy(schema.profiles.companyName, schema.profiles.name);
  }),

  /** Billable jobs for a client: one month (`month`, YYYY-MM) or a single job (`reportId`). */
  candidates: invoiceIssuer
    .input(
      z.object({
        clientUserId: z.string(),
        month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
        reportId: z.string().optional(),
      }),
    )
    .handler(async ({ input }) => {
      const conds = [
        // Jobs for an agency are the properties linked to it; the inspector owns the reports.
        or(eq(schema.properties.agencyUserId, input.clientUserId), eq(schema.reports.userId, input.clientUserId))!,
        inArray(schema.reports.status, ["completed", "signed"]),
      ];
      if (input.reportId) conds.push(eq(schema.reports.id, input.reportId));
      else if (input.month) {
        const { start, end } = monthRange(input.month);
        conds.push(gte(schema.reports.inspectionDate, start), lt(schema.reports.inspectionDate, end));
      } else throw new ORPCError("BAD_REQUEST", { message: "Choose a month or a job." });
      return jobLines(and(...conds));
    }),

  list: authed.handler(async ({ context }) => {
    return db
      .select()
      .from(schema.invoices)
      .where(visibleTo(context.user))
      .orderBy(desc(schema.invoices.issueDate), desc(schema.invoices.createdAt))
      .limit(200);
  }),

  get: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const [row] = await db.select().from(schema.invoices).where(visibleTo(context.user, input.id));
    if (!row) throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
    const key = await issuerLogo(row.createdBy);
    return { ...row, paymentInfo: paymentInfo(), logoUrl: key ? await presignGet(key) : null };
  }),

  /** The invoice as a PDF, base64-encoded for the browser to save. */
  pdf: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const [row] = await db.select().from(schema.invoices).where(visibleTo(context.user, input.id));
    if (!row) throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
    const key = await issuerLogo(row.createdBy);
    const logo = key ? await getObjectBytes(key) : null;
    if (key && !logo) throw new ORPCError("PRECONDITION_FAILED", { message: "The issuer's logo could not be loaded. Please retry." });
    const bytes = await buildInvoicePdf({
      number: row.number,
      clientName: row.clientName,
      clientAddress: row.clientAddress,
      issueDate: row.issueDate,
      lines: row.lines,
      total: row.total,
      paymentInfo: paymentInfo(),
      logoBytes: logo ?? await loadLogoBytes(),
    });
    return { filename: `Invoice ${row.number} - ${row.clientName}.pdf`.replace(/[\\/:*?"<>|]/g, ""), base64: Buffer.from(bytes).toString("base64") };
  }),

  create: invoiceIssuer
    .input(
      z.object({
        clientUserId: z.string().optional().nullable(),
        clientName: z.string().min(1).max(200),
        clientAddress: z.string().max(500).optional().nullable(),
        issueDate: z.coerce.date().optional(),
        kind: z.enum(["month", "job", "custom"]),
        periodMonth: z.string().regex(/^\d{4}-\d{2}$/).optional().nullable(),
        lines: z.array(lineSchema).min(1).max(200),
      }),
    )
    .handler(async ({ input, context }) => {
      const total = round2(input.lines.reduce((sum, l) => sum + l.rate * l.qty, 0));
      // Retry on a number clash (two admins issuing at the same moment).
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const [row] = await db
            .insert(schema.invoices)
            .values({
              id: newId("inv"),
              number: await nextNumber(),
              clientUserId: input.clientUserId ?? null,
              clientName: input.clientName,
              clientAddress: input.clientAddress ?? null,
              issueDate: input.issueDate ?? new Date(),
              kind: input.kind,
              periodMonth: input.periodMonth ?? null,
              lines: input.lines.map((l) => ({ ...l, rate: round2(l.rate) })),
              total,
              createdBy: context.user.id,
            })
            .returning();
          await db.insert(schema.auditLog).values({
            id: newId("aud"),
            userId: context.user.id,
            entityType: "invoice",
            entityId: row.id,
            action: "created",
            detail: `${row.number} · ${row.clientName} · £${total.toFixed(2)}`,
          });
          return row;
        } catch (error) {
          if (attempt === 2) throw error;
        }
      }
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }),

  setStatus: invoiceIssuer
    .input(z.object({ id: z.string(), status: z.enum(["draft", "sent", "paid"]) }))
    .handler(async ({ input }) => {
      const [row] = await db
        .update(schema.invoices)
        .set({ status: input.status, updatedAt: new Date() })
        .where(eq(schema.invoices.id, input.id))
        .returning();
      if (!row) throw new ORPCError("NOT_FOUND");
      return row;
    }),

  remove: invoiceIssuer.input(z.object({ id: z.string() })).handler(async ({ input }) => {
    await db.delete(schema.invoices).where(eq(schema.invoices.id, input.id));
    return { ok: true };
  }),
};
`);
  return (clerk ? "CL-" : "") + String(Number(row?.max ?? 0) + 1).padStart(5, "0");
}

/** Completed/signed jobs that could go on an invoice, with a suggested line for each. */
async function jobLines(where: ReturnType<typeof and>) {
  const rows = await db
    .select({ report: schema.reports, property: schema.properties })
    .from(schema.reports)
    .innerJoin(schema.properties, eq(schema.properties.id, schema.reports.propertyId))
    .where(where)
    .orderBy(schema.reports.inspectionDate);
  return rows.map(({ report, property }) => ({
    reportId: report.id,
    inspectionDate: report.inspectionDate,
    reference: report.reference,
    type: report.type,
    description: `${[property.addressLine1, property.city].filter(Boolean).join(", ")} (${
      REPORT_TYPE_LABELS[report.type as ReportType] ?? report.type
    })`,
    rate: DEFAULT_RATES[report.type] ?? 0,
    qty: 1,
  }));
}

/** Admins see every invoice; anyone else only their own, and never a draft. */
function visibleTo(user: { id: string; role?: string | null }, id?: string) {
  if (user.role === "admin") return id ? eq(schema.invoices.id, id) : undefined;
  const own = and(eq(schema.invoices.clientUserId, user.id), ne(schema.invoices.status, "draft"))!;
  return id ? and(eq(schema.invoices.id, id), own) : own;
}

// Branding comes from the issuer, never the viewing customer.
async function issuerLogo(createdBy: string | null) {
  if (!createdBy || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(createdBy)) return null;
  const [issuer] = await db.select({ logo: schema.profiles.reportLogo }).from(schema.profiles).where(eq(schema.profiles.id, createdBy));
  return issuer?.logo ?? null;
}
export const invoices = {
  /** Accounts that have jobs, to pick a client from. */
  clients: invoiceIssuer.handler(async () => {
    return db
      .select({
        id: schema.profiles.id,
        name: schema.profiles.name,
        email: schema.profiles.email,
        companyName: schema.profiles.companyName,
        role: schema.profiles.role,
      })
      .from(schema.profiles)
      .orderBy(schema.profiles.companyName, schema.profiles.name);
  }),

  /** Billable jobs for a client: one month (`month`, YYYY-MM) or a single job (`reportId`). */
  candidates: invoiceIssuer
    .input(
      z.object({
        clientUserId: z.string(),
        month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
        reportId: z.string().optional(),
      }),
    )
    .handler(async ({ input }) => {
      const conds = [
        // Jobs for an agency are the properties linked to it; the inspector owns the reports.
        or(eq(schema.properties.agencyUserId, input.clientUserId), eq(schema.reports.userId, input.clientUserId))!,
        inArray(schema.reports.status, ["completed", "signed"]),
      ];
      if (input.reportId) conds.push(eq(schema.reports.id, input.reportId));
      else if (input.month) {
        const { start, end } = monthRange(input.month);
        conds.push(gte(schema.reports.inspectionDate, start), lt(schema.reports.inspectionDate, end));
      } else throw new ORPCError("BAD_REQUEST", { message: "Choose a month or a job." });
      return jobLines(and(...conds));
    }),

  list: authed.handler(async ({ context }) => {
    return db
      .select()
      .from(schema.invoices)
      .where(visibleTo(context.user))
      .orderBy(desc(schema.invoices.issueDate), desc(schema.invoices.createdAt))
      .limit(200);
  }),

  get: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const [row] = await db.select().from(schema.invoices).where(visibleTo(context.user, input.id));
    if (!row) throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
    const key = await issuerLogo(row.createdBy);
    return { ...row, paymentInfo: paymentInfo(), logoUrl: key ? await presignGet(key) : null };
  }),

  /** The invoice as a PDF, base64-encoded for the browser to save. */
  pdf: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const [row] = await db.select().from(schema.invoices).where(visibleTo(context.user, input.id));
    if (!row) throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
    const key = await issuerLogo(row.createdBy);
    const logo = key ? await getObjectBytes(key) : null;
    if (key && !logo) throw new ORPCError("PRECONDITION_FAILED", { message: "The issuer's logo could not be loaded. Please retry." });
    const bytes = await buildInvoicePdf({
      number: row.number,
      clientName: row.clientName,
      clientAddress: row.clientAddress,
      issueDate: row.issueDate,
      lines: row.lines,
      total: row.total,
      paymentInfo: paymentInfo(),
      logoBytes: logo ?? await loadLogoBytes(),
    });
    return { filename: `Invoice ${row.number} - ${row.clientName}.pdf`.replace(/[\\/:*?"<>|]/g, ""), base64: Buffer.from(bytes).toString("base64") };
  }),

  create: invoiceIssuer
    .input(
      z.object({
        clientUserId: z.string().optional().nullable(),
        clientName: z.string().min(1).max(200),
        clientAddress: z.string().max(500).optional().nullable(),
        issueDate: z.coerce.date().optional(),
        kind: z.enum(["month", "job", "custom"]),
        periodMonth: z.string().regex(/^\d{4}-\d{2}$/).optional().nullable(),
        lines: z.array(lineSchema).min(1).max(200),
      }),
    )
    .handler(async ({ input, context }) => {
      const total = round2(input.lines.reduce((sum, l) => sum + l.rate * l.qty, 0));
      // Retry on a number clash (two admins issuing at the same moment).
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const [row] = await db
            .insert(schema.invoices)
            .values({
              id: newId("inv"),
              number: await nextNumber(),
              clientUserId: input.clientUserId ?? null,
              clientName: input.clientName,
              clientAddress: input.clientAddress ?? null,
              issueDate: input.issueDate ?? new Date(),
              kind: input.kind,
              periodMonth: input.periodMonth ?? null,
              lines: input.lines.map((l) => ({ ...l, rate: round2(l.rate) })),
              total,
              createdBy: context.user.id,
            })
            .returning();
          await db.insert(schema.auditLog).values({
            id: newId("aud"),
            userId: context.user.id,
            entityType: "invoice",
            entityId: row.id,
            action: "created",
            detail: `${row.number} · ${row.clientName} · £${total.toFixed(2)}`,
          });
          return row;
        } catch (error) {
          if (attempt === 2) throw error;
        }
      }
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }),

  setStatus: invoiceIssuer
    .input(z.object({ id: z.string(), status: z.enum(["draft", "sent", "paid"]) }))
    .handler(async ({ input }) => {
      const [row] = await db
        .update(schema.invoices)
        .set({ status: input.status, updatedAt: new Date() })
        .where(eq(schema.invoices.id, input.id))
        .returning();
      if (!row) throw new ORPCError("NOT_FOUND");
      return row;
    }),

  remove: invoiceIssuer.input(z.object({ id: z.string() })).handler(async ({ input }) => {
    await db.delete(schema.invoices).where(eq(schema.invoices.id, input.id));
    return { ok: true };
  }),
};
