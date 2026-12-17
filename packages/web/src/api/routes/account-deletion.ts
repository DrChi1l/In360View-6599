import { ORPCError } from "@orpc/server";
import { asc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../database";
import { accountDeletionRequests as requests } from "../database/schema";
import { adminEmails, authed } from "../middleware/auth";
import { emailConfigured, notify, NOTIFY_EMAIL, sendEmail } from "../lib/email";

const enabled = () => process.env.ACCOUNT_DELETION_ENABLED === "1";
const available = () => enabled() && emailConfigured();
const operator = (email: string) => adminEmails().has(email.toLowerCase());
const requireAvailable = () => {
  if (!available()) throw new ORPCError("SERVICE_UNAVAILABLE", { message: "Account deletion requests are temporarily unavailable. Please try again later." });
};
const operatorsOnly = authed.use(async ({ context, next }) => {
  if (!operator(context.user.email)) throw new ORPCError("FORBIDDEN");
  if (!enabled()) throw new ORPCError("SERVICE_UNAVAILABLE");
  return next({ context });
});
const receipt = { id: requests.id, requestedAt: requests.requestedAt };

export const accountDeletion = {
  status: authed.handler(async ({ context }) => {
    if (!enabled()) return { available: false, canProcess: false, request: null };
    const [request] = await db.select(receipt).from(requests).where(eq(requests.userId, context.user.id));
    return { available: available(), canProcess: operator(context.user.email), request: request ?? null };
  }),
  request: authed.input(z.object({ confirmation: z.literal("DELETE") }).strict()).handler(async ({ context }) => {
    requireAvailable();
    const email = z.string().email().max(254).safeParse(context.user.email);
    if (!email.success) throw new ORPCError("BAD_REQUEST", { message: "This account needs a valid sign-in email to receive confirmation." });
    const [created] = await db.insert(requests).values({ userId: context.user.id, contactEmail: email.data })
      .onConflictDoNothing({ target: requests.userId }).returning(receipt);
    const [existing] = created ? [] : await db.select(receipt).from(requests).where(eq(requests.userId, context.user.id));
    const request = created ?? existing;
    if (!request) throw new ORPCError("CONFLICT", { message: "Please refresh to check the request status." });
    if (created) await notify({
      to: NOTIFY_EMAIL,
      subject: "New In360View account deletion request",
      text: "A verified account requested deletion. Open the private queue: https://www.in360view.co.uk/account/deletion-requests",
      idempotencyKey: `account-deletion-new/${created.id}`,
      signal: AbortSignal.timeout(5000),
    });
    return request;
  }),
  queue: operatorsOnly.handler(async () => ({
    rows: await db.select().from(requests).where(isNull(requests.completedAt)).orderBy(asc(requests.requestedAt)).limit(100),
  })),
  confirmCompletion: operatorsOnly.input(z.object({ id: z.uuid(), dataReviewed: z.literal(true) }).strict()).handler(async ({ input }) => {
    requireAvailable();
    // Serialise retries for this receipt. Never delete a login or a report from this endpoint.
    return db.transaction(async (tx) => {
      const [row] = await tx.select().from(requests).where(eq(requests.id, input.id)).for("update");
      if (!row) throw new ORPCError("NOT_FOUND");
      if (row.completedAt) return { complete: true };
      if (!row.userId || !row.contactEmail) throw new ORPCError("CONFLICT");
      const [result] = await tx.select({ accountExists: sql<boolean>`exists (select 1 from auth.users where id = ${row.userId}::uuid)` }).from(sql`(select 1) as guard`);
      if (result?.accountExists !== false) throw new ORPCError("CONFLICT", { message: "The sign-in account still exists or its deletion could not be verified." });
      await sendEmail({
        to: row.contactEmail,
        subject: "Your In360View account deletion is complete",
        text: `Your In360View sign-in account and its associated personal data have been deleted, except for any records we are required to retain. Request reference: ${row.id}.`,
        idempotencyKey: `account-deletion-complete/${row.id}`,
        signal: AbortSignal.timeout(5000),
      });
      await tx.update(requests).set({ userId: null, contactEmail: null, completedAt: new Date() }).where(eq(requests.id, row.id));
      return { complete: true };
    });
  }),
};
