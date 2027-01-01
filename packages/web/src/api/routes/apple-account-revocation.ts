import type { Context } from "hono";
import { eq, sql } from "drizzle-orm";
import { db } from "../database";
import { accountDeletionRequests as requests, appleAccountRevocationTokens as credentials } from "../database/schema";
import { currentUser } from "../middleware/auth";
import { appleRevocationConfig, sealAppleRefreshToken, validAppleRefreshToken, verifiedAppleRefreshToken } from "../lib/apple-account-revocation";

/** Supabase identities are provider-verified, not user-editable metadata.
 * Refuse ambiguous identity matches; never guess the Apple account. */
export async function linkedAppleSubject(userId: string): Promise<string | null> {
  const result = await db.select({ subject: sql<string>`provider_id` })
    .from(sql`auth.identities`).where(sql`user_id = ${userId}::uuid AND provider = 'apple'`).limit(2);
  return result.length === 1 && typeof result[0]?.subject === "string" && result[0].subject ? result[0].subject : null;
}

/** Native PKCE Apple sign-in handoff. The account must already be authenticated.
 * Failure never makes ordinary login unusable. Supabase refresh tokens and ID
 * tokens are not accepted in place of verified Apple refresh credentials. */
export async function captureAppleRevocationToken(c: Context) {
  const config = appleRevocationConfig();
  if (!config) return c.json({ stored: false }, 503);
  const user = await currentUser(c.req.raw.headers);
  if (!user || user.disabled) return c.json({ stored: false }, 401);
  const body = await c.req.json().catch(() => null) as { refreshToken?: unknown } | null;
  if (!body || typeof body.refreshToken !== "string" || !validAppleRefreshToken(body.refreshToken))
    return c.json({ stored: false }, 400);
  try {
    const subject = await linkedAppleSubject(user.id);
    if (!subject) return c.json({ stored: false }, 403);
    const token = await verifiedAppleRefreshToken(body.refreshToken, subject, config);
    if (!token) return c.json({ stored: false }, 422);
    const encryptedToken = sealAppleRefreshToken(token, user.id, subject, config);
    await db.transaction(async tx => {
      // Serialise with deletion processing when an open request already exists.
      // A person who re-authorises Apple after revocation gets pending status.
      const [request] = await tx.select({ id: requests.id, status: requests.appleRevocationStatus })
        .from(requests).where(eq(requests.userId, user.id)).for("update");
      const currentIdentity = await tx.select({subject:sql<string>`provider_id`}).from(sql`auth.identities`)
        .where(sql`user_id = ${user.id}::uuid AND provider = 'apple'`).limit(2);
      if (currentIdentity.length !== 1 || currentIdentity[0]?.subject !== subject)
        throw new Error("Apple identity changed.");
      await tx.insert(credentials).values({userId: user.id, appleSubject: subject, clientId: config.clientId, encryptedToken})
        .onConflictDoUpdate({target: credentials.userId, set:{appleSubject:subject, clientId:config.clientId, encryptedToken, updatedAt:new Date()}});
      if (request && request.status !== "pending") await tx.update(requests)
        .set({appleRevocationStatus: "pending"}).where(eq(requests.id, request.id));
    });
    return c.json({ stored: true });
  } catch {
    // Avoid passing credentials or provider payloads into centralized exception logs.
    return c.json({ stored: false }, 503);
  }
}
