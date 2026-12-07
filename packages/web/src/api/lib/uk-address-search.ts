import { ukPostcode } from "./uk-postcode";
import { ukLinkedStreets } from "./uk-linked-streets";

export type UkAddressSuggestion = {
  kind: "building" | "street";
  line: string;
  city: string;
  postcode: string;
};

type Feature = { properties?: Record<string, unknown>; geometry?: { coordinates?: unknown } };
const clean = (value: unknown) => typeof value === "string" ? value.trim().slice(0, 120) : "";
const number = (s: string) => s.match(/^\s*(\d+[a-z]?\b)(?:\s|,|$)/i)?.[1]?.toLowerCase();
const parse = (query: string) => {
  const ending = query.match(/(?:^|[\s,])([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})$/i)?.[1];
  const postcode = ukPostcode(query) ?? ukPostcode(ending ?? "");
  const addressPart = postcode && ending ? query.slice(0, -ending.length).replace(/[\s,]+$/, "") : query;
  return { postcode, houseNumber: postcode && ukPostcode(query) ? undefined : number(addressPart) };
};

export function ukAddressSuggestions(features: unknown, query: string): UkAddressSuggestion[] {
  const wanted = parse(query);
  const hits = new Map<string, UkAddressSuggestion>();
  for (const feature of (Array.isArray(features) ? features : []).slice(0, 60) as Feature[]) {
    const p = feature?.properties;
    if (!p || clean(p.countrycode).toUpperCase() !== "GB") continue;
    const type = clean(p.type);
    const city = clean(p.city) || clean(p.locality) || clean(p.district);
    const street = clean(p.street) || (type === "street" ? clean(p.name) : "");
    if (!street || !city) continue;
    const postcode = ukPostcode(clean(p.postcode)) ?? "";
    const house = clean(p.housenumber);
    if (type === "house" && house && postcode &&
        (!wanted.postcode || postcode === wanted.postcode) &&
        (!wanted.houseNumber || wanted.houseNumber === house.toLowerCase())) {
      const line = `${house} ${street}`;
      hits.set(`b:${line}:${city}:${postcode}`.toLowerCase(), { kind: "building", line, city, postcode });
    }
    // Do not borrow a property's postcode for an entire street.
    // For a full postcode only offer mapped buildings with an exact postcode match.
    if (!wanted.postcode && (type === "street" || type === "house")) {
      hits.set(`s:${street}:${city}`.toLowerCase(), { kind: "street", line: street, city, postcode: "" });
    }
  }
  const all = [...hits.values()];
  const buildings = all.filter(row => row.kind === "building").slice(0, 8);
  const streets = all.filter(row => row.kind === "street").slice(0, 4);
  return wanted.postcode || wanted.houseNumber ? [...buildings, ...streets] : [...streets, ...buildings];
}

const endpoint = "https://photon.komoot.io";
const options = () => ({
  signal: AbortSignal.timeout(4500),
  redirect: "error" as const,
  headers: { Accept: "application/json", "User-Agent": "In360View address search (+https://www.in360view.co.uk)" },
});
let nextRequestAt = 0;
let pausedUntil = 0;

async function features(path: "/api/" | "/reverse", params: Record<string, string>, fetcher: typeof fetch) {
  const response = await fetcher(`${endpoint}${path}?${new URLSearchParams(params)}`, options());
  if (!response.ok) throw new Error("Open map search unavailable");
  const data = await response.json() as { features?: Feature[] };
  return Array.isArray(data?.features) ? data.features : [];
}

export async function searchUkAddresses(q: string, fetcher = fetch, now = Date.now) {
  // A known postcode can return real linked roads without sending a query off-site.
  const local = ukLinkedStreets(q);
  if (local.length) return { available: true, results: local };
  if (now() < pausedUntil || now() < nextRequestAt) return { available: false, results: [] as UkAddressSuggestion[] };
  nextRequestAt = now() + 1000;
  try {
    const forward = await features("/api/", { q, countrycode: "GB", limit: "20" }, fetcher);
    let results = ukAddressSuggestions(forward, q);
    const code = ukPostcode(q);
    if (code && !results.length) {
      const point = forward.find(f => ukPostcode(clean(f?.properties?.name)) === code &&
        clean(f?.properties?.countrycode).toUpperCase() === "GB")?.geometry?.coordinates;
      if (Array.isArray(point) && point.length === 2 &&
        typeof point[0] === "number" && point[0] >= -9 && point[0] <= 2 &&
        typeof point[1] === "number" && point[1] >= 49 && point[1] <= 61) {
        const near = await features("/reverse", { lon: String(point[0]), lat: String(point[1]),
          radius: "0.5", limit: "50", layer: "house" }, fetcher);
        results = ukAddressSuggestions(near, q);
      }
    }
    return { available: true, results };
  } catch {
    pausedUntil = now() + 5000;
    return { available: false, results: [] as UkAddressSuggestion[] };
  }
}
