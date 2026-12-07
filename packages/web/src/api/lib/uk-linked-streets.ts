import { ukPostcode } from "./uk-postcode";
import { gunzipSync } from "node:zlib";
import pilotData from "./uk-linked-streets-data.json";
import type { UkAddressSuggestion } from "./uk-address-search";

type Streets = Record<string, string[] | undefined>;
declare const __IN360VIEW_LINKED_AREAS__: Readonly<Record<string, string | undefined>>;
const areas = typeof __IN360VIEW_LINKED_AREAS__ === "undefined" ? {} : __IN360VIEW_LINKED_AREAS__;
const decode = (data: string): Streets => JSON.parse(gunzipSync(Buffer.from(data, "base64")).toString("utf8"));
let pilot: Streets | undefined;
const loaded = new Map<string, Streets>();

export function streetsInArea(postcode: string, shards: Readonly<Record<string, string | undefined>>, cache: Map<string, Streets>) {
  const area = /^[A-Z]+/.exec(postcode)?.[0];
  if (!area || !Object.hasOwn(shards, area) || !shards[area]) return undefined;
  const warm = cache.get(area);
  if (warm) {
    cache.delete(area);
    cache.set(area, warm);
    return warm[postcode];
  }
  if (cache.size >= 12) cache.delete(cache.keys().next().value!);
  const result = decode(shards[area]);
  cache.set(area, result);
  return result[postcode];
}

/** Road names linked to premises, not postal delivery points or premise numbers. */
export function ukLinkedStreets(q: string): UkAddressSuggestion[] {
  const postcode = ukPostcode(q);
  if (!postcode) return [];
  let streets = streetsInArea(postcode, areas, loaded);
  if (!streets?.length) {
    pilot ??= decode(pilotData);
    streets = pilot[postcode];
  }
  return (streets ?? []).slice(0, 12).map(line => ({ kind: "street", line, postcode, city: "" }));
}
