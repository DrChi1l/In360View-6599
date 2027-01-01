import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

const issuer = "https://appleid.apple.com";
const keys = createRemoteJWKSet(new URL(issuer + "/auth/keys"));
const tokenPattern = /^[A-Za-z0-9._~+/=-]{1,4096}$/;
export type AppleRevocationConfig = { clientId: string; clientSecret: string; encryptionKey: Buffer };

/** This is the OAuth Services ID and matching Sign in with Apple client secret.
 * It is not an App Store Connect key or an APNs key. Never send it to clients. */
export function appleRevocationConfig(env = process.env): AppleRevocationConfig | null {
  const clientId = env.APPLE_REVOCATION_CLIENT_ID?.trim();
  const clientSecret = env.APPLE_REVOCATION_CLIENT_SECRET?.trim();
  const key = env.APPLE_REVOCATION_ENCRYPTION_KEY?.trim();
  if (!clientId || !/^[A-Za-z0-9._-]{1,255}$/.test(clientId) || !clientSecret ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(clientSecret) ||
      !key || !/^[A-Fa-f0-9]{64}$/.test(key)) return null;
  return { clientId, clientSecret, encryptionKey: Buffer.from(key, "hex") };
}
export function validAppleRefreshToken(token: string) { return tokenPattern.test(token); }
function associatedData(userId: string, subject: string, clientId: string) {
  return Buffer.from(JSON.stringify(["in360view/apple-revocation/v1", userId, subject, clientId]), "utf8");
}
export function sealAppleRefreshToken(token: string, userId: string, subject: string, config: AppleRevocationConfig) {
  if (!validAppleRefreshToken(token)) throw new Error("Invalid Apple credential.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", config.encryptionKey, iv);
  cipher.setAAD(associatedData(userId, subject, config.clientId));
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(".");
}
export function openAppleRefreshToken(envelope: string, userId: string, subject: string, config: AppleRevocationConfig) {
  try {
    const [version, nonce, authTag, bytes, ...rest] = envelope.split(".");
    if (version !== "v1" || !nonce || !authTag || !bytes || rest.length) throw new Error();
    const iv = Buffer.from(nonce, "base64url"), tag = Buffer.from(authTag, "base64url");
    if (iv.length !== 12 || tag.length !== 16) throw new Error();
    const decipher = createDecipheriv("aes-256-gcm", config.encryptionKey, iv);
    decipher.setAAD(associatedData(userId, subject, config.clientId));
    decipher.setAuthTag(tag);
    const token = Buffer.concat([decipher.update(Buffer.from(bytes, "base64url")), decipher.final()]).toString("utf8");
    if (!validAppleRefreshToken(token)) throw new Error();
    return token;
  } catch { throw new Error("Apple credential cannot be opened."); }
}

/** Authenticate a refresh grant with Apple and validate the returned signed ID
 * token against Apple's JWKS, the configured client's audience and the exact
 * linked Apple subject. A caller cannot associate somebody else's token by
 * claiming an arbitrary user ID or passing an unrelated signed ID token. */
export async function verifiedAppleRefreshToken(candidate: string, expectedSubject: string,
    config: AppleRevocationConfig, fetcher: typeof fetch = fetch, getKey: JWTVerifyGetKey = keys) {
  if (!validAppleRefreshToken(candidate) || !expectedSubject) return null;
  try {
    const response = await fetcher(issuer + "/auth/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret,
        grant_type: "refresh_token", refresh_token: candidate }),
      redirect: "error", signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const body = await response.json() as { id_token?: unknown; refresh_token?: unknown };
    if (typeof body.id_token !== "string") return null;
    const { payload } = await jwtVerify(body.id_token, getKey, {
      issuer, audience: config.clientId, algorithms: ["RS256"], requiredClaims: ["sub", "iat", "exp"],
    });
    if (payload.sub !== expectedSubject) return null;
    if (typeof body.refresh_token === "string" && validAppleRefreshToken(body.refresh_token)) return body.refresh_token;
    return candidate;
  } catch {
    // Never log OAuth request, response, token, proof or provider errors.
    return null;
  }
}

/** Apple's revoke endpoint is idempotent; HTTP success acknowledges revocation.
 * Network, invalid client and other non-success responses remain unresolved. */
export async function revokeAppleRefreshToken(token: string, config: AppleRevocationConfig, fetcher: typeof fetch = fetch) {
  if (!validAppleRefreshToken(token)) return false;
  try {
    const response = await fetcher(issuer + "/auth/revoke", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret,
        token_type_hint: "refresh_token", token }),
      redirect: "error", signal: AbortSignal.timeout(5000),
    });
    return response.ok;
  } catch { return false; }
}
