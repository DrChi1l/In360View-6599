import { ORPCError } from "@orpc/server";
import { asc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../database";
import { accountDeletionRequests as requests, appleAccountRevocationTokens as credentials } from "../database/schema";
import { appleRevocationConfig, openAppleRefreshToken, revokeAppleRefreshToken } from "../lib/apple-account-revocation";
import { appleManualRevocationNotice } from "../../shared/account-deletion";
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
const receipt = { id: requests.id, requestedAt: requests.requestedAt, appleRevocationStatus: requests.appleRevocationStatus };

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
    const [identity] = await db.select({
      linked: sql<boolean>`exists (select 1 from auth.identities where user_id = ${context.user.id}::uuid and provider = 'apple')`,
    }).from(sql`(select 1) as guard`);
    const [created] = await db.insert(requests).values({ userId: context.user.id, contactEmail: email.data,
      appleRevocationStatus: identity?.linked ? "pending" : "none" })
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
  /** Separate Apple revocation from account deletion. The operator takes this
   * action during an already requested deletion, before removing sign-in data. */
  prepareAppleRevocation: operatorsOnly.input(z.object({id:z.uuid(), dataReviewed:z.literal(true)}).strict()).handler(async ({input}) => {
    requireAvailable();
    return db.transaction(async tx => {
      const [row] = await tx.select().from(requests).where(eq(requests.id,input.id)).for("update");
      if (!row || row.completedAt || !row.userId) throw new ORPCError("NOT_FOUND");
      if (row.appleRevocationStatus === "none" || row.appleRevocationStatus === "revoked") return {status:row.appleRevocationStatus};
      // The owner may already have been removed. Never block a legitimate
      // deletion merely because no provider credential remains available.
      const [stored] = await tx.select().from(credentials).where(eq(credentials.userId,row.userId)).for("update");
      const config = appleRevocationConfig();
      let revoked = false;
      if (stored && config && stored.clientId === config.clientId) {
        try {
          const identity = await tx.select({ subject: sql<string>`provider_id` }).from(sql`auth.identities`)
            .where(sql`user_id = ${row.userId}::uuid AND provider = 'apple'`).limit(2);
          if (identity.length === 1 && identity[0]?.subject === stored.appleSubject) {
            const token = openAppleRefreshToken(stored.encryptedToken,row.userId,stored.appleSubject,config);
            revoked = await revokeAppleRefreshToken(token,config);
          }
        } catch {/* Never log or return provider credentials. */}
      }
      const status = revoked ? "revoked" : "manual_required";
      if (revoked) await tx.delete(credentials).where(eq(credentials.userId,row.userId));
      await tx.update(requests).set({appleRevocationStatus:status}).where(eq(requests.id,row.id));
      return {status};
    });
  }),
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
      // Never claim an Apple revocation succeeded unless Apple accepted it.
      // Include Apple's manual path even for older requests where the original
      // linked identities are no longer available to verify.
      const manual = row.appleRevocationStatus !== "revoked";
      const appleNote = manual ? "\n\n" + appleManualRevocationNotice : "\n\nYour linked Apple access has been revoked.";
      await sendEmail({
        to: row.contactEmail,
        subject: "Your In360View account deletion is complete",
        text: `Your In360View sign-in account and its associated personal data have been deleted, except for any records we are required to retain. Request reference: ${row.id}.` + appleNote,
        idempotencyKey: `account-deletion-complete/${row.id}`,
        signal: AbortSignal.timeout(5000),
      });
      await tx.update(requests).set({ userId: null, contactEmail: null, completedAt: new Date(), appleRevocationStatus: row.appleRevocationStatus === "pending" ? "manual_required" : row.appleRevocationStatus }).where(eq(requests.id, row.id));
      return { complete: true };
    });
  }),
};
