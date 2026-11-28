import { ORPCError } from "@orpc/server";
import { BRANDING_FIELD, ownsLogoKey, parseBranding, type Branding } from "./checklist";
import { getObjectBytes } from "./s3";
import { supabaseUrl } from "./supabase-auth";

/**
 * The signed-in person's report branding and logo, read fresh from their account
 * with their own access token (the copy inside the token can be an hour old).
 * Any failure stops the report: it must never go out under old or missing branding.
 */
export async function loadBranding(headers: Headers, userId: string): Promise<{ branding: Branding; logo: Uint8Array | null }> {
  const unavailable = (message: string) => new ORPCError("SERVICE_UNAVAILABLE", { message });
  const url = supabaseUrl();
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw unavailable("Report branding is not set up on this server.");

  let user: { user_metadata?: Record<string, unknown> };
  try {
    const res = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: key, Authorization: headers.get("authorization") ?? "" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    user = (await res.json()) as typeof user;
  } catch (e) {
    console.error("Report branding could not be read", e);
    throw unavailable("Your report branding could not be loaded. Please try again.");
  }

  const branding = parseBranding(user.user_metadata?.[BRANDING_FIELD]);
  if (!branding.logoKey) return { branding, logo: null };
  const logo = ownsLogoKey(userId, branding.logoKey) ? await getObjectBytes(branding.logoKey) : null;
  if (!logo) throw unavailable("Your logo could not be loaded. Upload it again under Report branding.");
  return { branding, logo };
}
