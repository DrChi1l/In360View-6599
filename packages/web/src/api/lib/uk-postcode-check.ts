import { ukPostcode } from "./uk-postcode";

export type PostcodeStatus = "recognised" | "not_found" | "unavailable";

const cache = new Map<string, { status: PostcodeStatus; expires: number }>();
const limit = 512;
export async function checkUkPostcode(value: string, request = fetch): Promise<PostcodeStatus> {
  const postcode = ukPostcode(value);
  if (!postcode) return "not_found";
  const cached = cache.get(postcode);
  if (cached && cached.expires > Date.now()) return cached.status;
  try {
    const response = await request(
      `https://api.postcodes.io/postcodes/${encodeURIComponent(postcode.replace(" ", ""))}`,
      { headers: { Accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(5000) },
    );
    if (response.status !== 200 && response.status !== 404) return "unavailable";
    const data = await response.json() as { status?: unknown; error?: unknown; result?: { postcode?: unknown } };
    const status =
      response.status === 200 && data?.status === 200 && typeof data.result?.postcode === "string" && ukPostcode(data.result.postcode) === postcode ? "recognised" :
      response.status === 404 && data?.status === 404 && data.error === "Postcode not found" ? "not_found" :
      "unavailable";
    if (status !== "unavailable") {
      if (cache.size >= limit) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
      cache.set(postcode, { status, expires: Date.now() + (status === "recognised" ? 3600_000 : 300_000) });
    }
    return status;
  } catch {
    return "unavailable";
  }
}
