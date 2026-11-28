import { ORPCError, call, type AnyProcedure } from "@orpc/server";
import type { Context } from "hono";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "../database";
import * as schema from "../database/schema";
import { CERT_KINDS, CERT_KIND_KEYS, canManageProperty, expiryStatus, daysUntil, suggestExpiry, type CertKind } from "../lib/compliance";
import { runComplianceReminders } from "../lib/compliance-reminders";
import { emailConfigured, escapeHtml, sendEmail } from "../lib/email";
import { newId } from "../lib/ids";
import { complianceShareUrl } from "../lib/links";
import { deleteObject, presignGet, presignPut } from "../lib/s3";
import { TENANCY_TEMPLATES, renderTemplate } from "../lib/tenancy-templates";
import { tenantLimit } from "../lib/tenant-store";
import { adminEmails, authed } from "../middleware/auth";

const MAX_BYTES = 15 * 1024 * 1024;
const TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date");

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

type Who = { id: string; role?: string | null };

/** SQL form of canManageProperty. */
function propertyScope(who: Who) {
  if (who.role === "admin") return undefined;
  const own = eq(schema.properties.userId, who.id);
  return who.role === "agency" ? or(own, eq(schema.properties.agencyUserId, who.id)) : own;
}

async function managedProperty(propertyId: string, who: Who) {
  const [property] = await db.select().from(schema.properties).where(eq(schema.properties.id, propertyId));
  if (!property) throw new ORPCError("NOT_FOUND", { message: "Property not found" });
  if (!canManageProperty(property, who)) throw new ORPCError("FORBIDDEN");
  return property;
}

async function managedDoc(id: string, who: Who) {
  const [doc] = await db.select().from(schema.complianceDocuments).where(eq(schema.complianceDocuments.id, id));
  if (!doc) throw new ORPCError("NOT_FOUND", { message: "Document not found" });
  await managedProperty(doc.propertyId, who);
  return doc;
}

function present(d: typeof schema.complianceDocuments.$inferSelect) {
  return {
    ...d,
    kindLabel: CERT_KINDS[d.kind as CertKind]?.label ?? d.kind,
    status: expiryStatus(d.expiryDate),
    daysLeft: d.expiryDate ? daysUntil(d.expiryDate) : null,
  };
}

export const compliance = {
  kinds: authed.handler(async () =>
    CERT_KIND_KEYS.map((k) => ({ key: k, label: CERT_KINDS[k].label, validityMonths: CERT_KINDS[k].validityMonths })),
  ),

  /** Suggested expiry date for a kind and issue date. */
  suggest: authed.input(z.object({ kind: z.enum(CERT_KIND_KEYS), issueDate: isoDate })).handler(async ({ input }) => ({
    expiryDate: suggestExpiry(input.kind, input.issueDate),
  })),

  /** The properties this account can attach certificates to (own, or managed for an agency). */
  properties: authed.handler(async ({ context }) =>
    db
      .select({
        id: schema.properties.id,
        addressLine1: schema.properties.addressLine1,
        postcode: schema.properties.postcode,
        landlordName: schema.properties.landlordName,
        tenantName: schema.properties.tenantName,
        tenantEmail: schema.properties.tenantEmail,
      })
      .from(schema.properties)
      .where(and(propertyScope(context.user), eq(schema.properties.archived, false)))
      .orderBy(schema.properties.addressLine1)
      .limit(500),
  ),

  list: authed
    .input(z.object({ propertyId: z.string().optional() }).default({}))
    .handler(async ({ input, context }) => {
      const rows = await db
        .select({ doc: schema.complianceDocuments })
        .from(schema.complianceDocuments)
        .innerJoin(schema.properties, eq(schema.properties.id, schema.complianceDocuments.propertyId))
        .where(and(propertyScope(context.user), input.propertyId ? eq(schema.properties.id, input.propertyId) : undefined))
        .orderBy(schema.complianceDocuments.expiryDate, desc(schema.complianceDocuments.createdAt));
      return rows.map((r) => present(r.doc));
    }),

  /** Documents expired or expiring within `days`, soonest first (the dashboard "needs attention" list). */
  due: authed.input(z.object({ days: z.number().int().min(1).max(365).default(60) }).default({ days: 60 })).handler(async ({ input, context }) => {
    const rows = await db
      .select({ doc: schema.complianceDocuments, address: schema.properties.addressLine1, postcode: schema.properties.postcode })
      .from(schema.complianceDocuments)
      .innerJoin(schema.properties, eq(schema.properties.id, schema.complianceDocuments.propertyId))
      .where(propertyScope(context.user));
    return rows
      .filter((r) => r.doc.expiryDate && daysUntil(r.doc.expiryDate) <= input.days)
      .map((r) => ({ ...present(r.doc), address: `${r.address}, ${r.postcode}` }))
      .sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));
  }),

  /** Step 1 of an upload: a presigned PUT URL inside the owner's own folder. */
  presign: authed
    .input(z.object({ propertyId: z.string(), contentType: z.string(), size: z.number().int().min(1).max(MAX_BYTES) }))
    .handler(async ({ input, context }) => {
      const ext = TYPES[input.contentType];
      if (!ext) throw new ORPCError("BAD_REQUEST", { message: "Upload a PDF, JPG, PNG or WebP file." });
      const property = await managedProperty(input.propertyId, context.user);
      const storageKey = `${property.userId}/compliance/${property.id}/${newId("cd")}.${ext}`;
      return { storageKey, uploadUrl: await presignPut(storageKey, input.contentType) };
    }),

  /** Step 2: record the uploaded file. The key must be one this user's presign issued. */
  register: authed
    .input(
      z.object({
        propertyId: z.string(),
        kind: z.enum(CERT_KIND_KEYS),
        title: z.string().min(1).max(160),
        issueDate: isoDate.optional().nullable(),
        expiryDate: isoDate.optional().nullable(),
        storageKey: z.string().max(300),
        fileName: z.string().min(1).max(200),
        contentType: z.string(),
        size: z.number().int().min(0).max(MAX_BYTES),
        notes: z.string().max(2000).optional().nullable(),
      }),
    )
    .handler(async ({ input, context }) => {
      const property = await managedProperty(input.propertyId, context.user);
      if (!TYPES[input.contentType]) throw new ORPCError("BAD_REQUEST", { message: "Unsupported file type." });
      if (!input.storageKey.startsWith(`${property.userId}/compliance/${property.id}/`) || input.storageKey.includes(".."))
        throw new ORPCError("BAD_REQUEST", { message: "Invalid upload." });
      if (input.issueDate && input.expiryDate && input.expiryDate < input.issueDate)
        throw new ORPCError("BAD_REQUEST", { message: "The expiry date is before the issue date." });
      const id = newId("cdoc");
      await db.insert(schema.complianceDocuments).values({
        id,
        userId: property.userId,
        propertyId: property.id,
        kind: input.kind,
        title: input.title,
        issueDate: input.issueDate ?? null,
        expiryDate: input.expiryDate ?? null,
        storageKey: input.storageKey,
        fileName: input.fileName.replace(/[\\/\r\n]/g, "_"),
        contentType: input.contentType,
        size: input.size,
        notes: input.notes ?? null,
      });
      const [row] = await db.select().from(schema.complianceDocuments).where(eq(schema.complianceDocuments.id, id));
      return present(row);
    }),

  update: authed
    .input(
      z.object({
        id: z.string(),
        title: z.string().min(1).max(160).optional(),
        kind: z.enum(CERT_KIND_KEYS).optional(),
        issueDate: isoDate.optional().nullable(),
        expiryDate: isoDate.optional().nullable(),
        notes: z.string().max(2000).optional().nullable(),
      }),
    )
    .handler(async ({ input, context }) => {
      const doc = await managedDoc(input.id, context.user);
      const { id, ...patch } = input;
      const issue = patch.issueDate === undefined ? doc.issueDate : patch.issueDate;
      const expiry = patch.expiryDate === undefined ? doc.expiryDate : patch.expiryDate;
      if (issue && expiry && expiry < issue) throw new ORPCError("BAD_REQUEST", { message: "The expiry date is before the issue date." });
      await db.update(schema.complianceDocuments).set({ ...patch, updatedAt: new Date() }).where(eq(schema.complianceDocuments.id, id));
      const [row] = await db.select().from(schema.complianceDocuments).where(eq(schema.complianceDocuments.id, id));
      return present(row);
    }),

  open: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const doc = await managedDoc(input.id, context.user);
    return { url: await presignGet(doc.storageKey, 600), fileName: doc.fileName };
  }),

  remove: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const doc = await managedDoc(input.id, context.user);
    await db.delete(schema.complianceDocuments).where(eq(schema.complianceDocuments.id, doc.id));
    await deleteObject(doc.storageKey);
    return { ok: true };
  }),

  shares: {
    create: authed
      .input(
        z.object({
          documentIds: z.array(z.string()).min(1).max(30),
          label: z.string().max(120).optional(),
          days: z.number().int().min(1).max(90).default(14),
          /** When given, the link is emailed to this person (usually the tenant). */
          recipientEmail: z.string().email().max(254).optional(),
        }),
      )
      .handler(async ({ input, context }) => {
        const docs = await db.select().from(schema.complianceDocuments).where(inArray(schema.complianceDocuments.id, input.documentIds));
        if (docs.length !== new Set(input.documentIds).size) throw new ORPCError("NOT_FOUND", { message: "Document not found" });
        for (const propertyId of new Set(docs.map((d) => d.propertyId))) await managedProperty(propertyId, context.user);
        const raw = crypto.getRandomValues(new Uint8Array(32));
        const token = btoa(String.fromCharCode(...raw)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
        const expiresAt = new Date(Date.now() + input.days * 86_400_000);
        const id = newId("csh");
        await db.insert(schema.complianceShares).values({
          id,
          userId: context.user.id,
          tokenHash: await sha256(token),
          label: input.label ?? null,
          documentIds: input.documentIds,
          expiresAt,
        });
        let emailedTo: string | null = null;
        let emailError: string | null = null;
        const to = input.recipientEmail?.trim().toLowerCase();
        if (to) {
          if (!emailConfigured()) emailError = "Email is not set up on this site. Copy the link and send it yourself.";
          else
            try {
              await tenantLimit(context.headers, "compliance-email", 30, context.user.id);
              const url = complianceShareUrl(token);
              const until = expiresAt.toLocaleDateString("en-GB");
              const who = context.user.companyName || context.user.name;
              await sendEmail({
                to,
                replyTo: context.user.email,
                subject: "Your property safety certificates",
                text: `${who} has shared ${docs.length} property certificate(s) with you.\n\nView them here (link valid until ${until}):\n${url}\n`,
                html: `<p>${escapeHtml(who)} has shared ${docs.length} property certificate(s) with you.</p><p><a href="${escapeHtml(url)}">View the certificates</a> (link valid until ${until}).</p>`,
              });
              emailedTo = to;
            } catch (e) {
              console.error("compliance share email failed", e);
              emailError = "The email could not be sent. Copy the link and send it yourself.";
            }
        }
        // The token is shown once: only its hash is stored.
        return { id, token, path: `/shared/compliance/${token}`, expiresAt, emailedTo, emailError };
      }),
    list: authed.handler(async ({ context }) =>
      (
        await db
          .select({
            id: schema.complianceShares.id,
            label: schema.complianceShares.label,
            documentIds: schema.complianceShares.documentIds,
            expiresAt: schema.complianceShares.expiresAt,
            revokedAt: schema.complianceShares.revokedAt,
            createdAt: schema.complianceShares.createdAt,
          })
          .from(schema.complianceShares)
          .where(eq(schema.complianceShares.userId, context.user.id))
          .orderBy(desc(schema.complianceShares.createdAt))
      ),
    ),
    revoke: authed.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
      await db
        .update(schema.complianceShares)
        .set({ revokedAt: new Date() })
        .where(and(eq(schema.complianceShares.id, input.id), eq(schema.complianceShares.userId, context.user.id)));
      return { ok: true };
    }),
  },

  templates: {
    list: authed.handler(async () => TENANCY_TEMPLATES.map(({ body: _b, ...t }) => t)),
    render: authed
      .input(z.object({ templateId: z.string(), values: z.record(z.string(), z.string().max(300)) }))
      .handler(async ({ input }) => {
        const t = TENANCY_TEMPLATES.find((x) => x.id === input.templateId);
        if (!t) throw new ORPCError("NOT_FOUND", { message: "Template not found" });
        return renderTemplate(t, input.values);
      }),
  },
};

/** Public, token-only view of a shared set of documents (no sign-in). */
export async function streamComplianceShare(c: Context) {
  c.header("Cache-Control", "no-store");
  c.header("X-Robots-Tag", "noindex, nofollow");
  c.header("Referrer-Policy", "no-referrer");
  const token = c.req.param("token") ?? "";
  if (token.length < 30 || token.length > 100) return c.json({ error: "This link is not valid." }, 404);
  const [share] = await db.select().from(schema.complianceShares).where(eq(schema.complianceShares.tokenHash, await sha256(token)));
  if (!share || share.revokedAt || share.expiresAt < new Date()) return c.json({ error: "This link is not valid or has expired." }, 404);
  const found = share.documentIds.length
    ? await db.select().from(schema.complianceDocuments).where(inArray(schema.complianceDocuments.id, share.documentIds))
    : [];
  const props = found.length
    ? await db.select().from(schema.properties).where(inArray(schema.properties.id, [...new Set(found.map((d) => d.propertyId))]))
    : [];
  // A link stops showing a property's documents once its creator can no longer manage that property.
  const [creator] = await db.select().from(schema.profiles).where(eq(schema.profiles.id, share.userId));
  if (!creator || creator.disabled) return c.json({ error: "This link is not valid or has expired." }, 404);
  const who = { id: share.userId, role: adminEmails().has(creator.email.toLowerCase()) ? "admin" : creator.role };
  const docs = found.filter((d) => props.some((p) => p.id === d.propertyId && canManageProperty(p, who)));
  return c.json({
    label: share.label,
    expiresAt: share.expiresAt,
    documents: await Promise.all(
      docs.map(async (d) => {
        const p = props.find((x) => x.id === d.propertyId);
        const { status, daysLeft, kindLabel } = present(d);
        return {
          title: d.title, kindLabel, status, daysLeft, issueDate: d.issueDate, expiryDate: d.expiryDate, fileName: d.fileName,
          property: p ? `${p.addressLine1}, ${p.postcode}` : null,
          url: await presignGet(d.storageKey, 900),
        };
      }),
    ),
  });
}

/** What the inspector app may call, mapped to the same procedures (and access rules) as the website. */
const APP_ACTIONS: Record<string, AnyProcedure> = {
  properties: compliance.properties,
  kinds: compliance.kinds,
  suggest: compliance.suggest,
  list: compliance.list,
  presign: compliance.presign,
  register: compliance.register,
  open: compliance.open,
  remove: compliance.remove,
  share: compliance.shares.create,
  shares: compliance.shares.list,
  revoke: compliance.shares.revoke,
};

/** POST /api/app/compliance/:action -> { data } (Supabase bearer token, checked by each procedure). */
export async function appCompliance(c: Context) {
  c.header("Cache-Control", "no-store");
  const action = c.req.param("action") ?? "";
  if (!Object.prototype.hasOwnProperty.call(APP_ACTIONS, action)) return c.json({ error: "Not found." }, 404);
  const input = await c.req.json().catch(() => ({}));
  try {
    const data = await call(APP_ACTIONS[action], input, { context: { headers: c.req.raw.headers } });
    // The app has no site origin of its own, so give it the full link to send.
    if (action === "share") return c.json({ data: { ...(data as object), url: complianceShareUrl((data as { token: string }).token) } });
    return c.json({ data });
  } catch (error) {
    if (error instanceof ORPCError) {
      const message = error.code === "BAD_REQUEST" && error.message === "Input validation failed" ? "Check the details and try again." : error.message;
      return c.json({ error: message }, error.status as 400);
    }
    console.error("app compliance failed", action, error);
    return c.json({ error: "Something went wrong. Please try again." }, 500);
  }
}

/** Daily job. Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. */
export async function cronComplianceReminders(c: Context) {
  const secret = process.env.CRON_SECRET?.trim();
  const given = c.req.header("authorization") ?? "";
  if (!secret || given !== `Bearer ${secret}`) return c.json({ error: "unauthorised" }, 401);
  return c.json(await runComplianceReminders());
}
