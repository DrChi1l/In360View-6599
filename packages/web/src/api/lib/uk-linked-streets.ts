import { ukPostcode } from "./uk-postcode";
import {gunzipSync} from "node:zlib";
import encoded from "./uk-linked-streets-data.json";
import type { UkAddressSuggestion } from "./uk-address-search";

let linked: Record<string, string[] | undefined> | undefined;

/** Road names linked to premises in the ONS sample, not postal delivery points. */
export function ukLinkedStreets(q: string): UkAddressSuggestion[] {
  const postcode = ukPostcode(q);
  if (!postcode) return [];
  linked ??= JSON.parse(gunzipSync(Buffer.from(encoded, "base64")).toString("utf8"));
  const streets = linked?.[postcode];
  if (!streets) return [];
  return streets.slice(0, 8).map(line => ({ kind: "street", line, postcode, city: "" }));
}
