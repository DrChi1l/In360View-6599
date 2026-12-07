import { gunzipSync } from "node:zlib";
import { ukPostcode } from "./uk-postcode";

export type PostcodeStatus = "recognised" | "not_found" | "unavailable" | "format_only";
declare const __IN360VIEW_CODEPOINT__: { gzipBase64: string; release: string } | undefined;
const width = 7;
let index: Buffer | null | undefined;

function postcodeIndex() {
  if (index !== undefined) return index;
  index = null;
  if (typeof __IN360VIEW_CODEPOINT__ === "undefined") return null;
  const decoded = gunzipSync(Buffer.from(__IN360VIEW_CODEPOINT__.gzipBase64, "base64"), {maxOutputLength:20_000_000});
  if (decoded.length % width !== 0 || decoded.length < 1_500_000 * width) throw new Error("Invalid GB postcode index");
  return index = decoded;
}

export function searchCodePoint(value: string, data: Buffer | null): PostcodeStatus {
  const postcode = ukPostcode(value);
  if (!postcode) return "not_found";
  // Code-Point Open does not cover Northern Ireland. Don't say the postcode is wrong.
  if (postcode.startsWith("BT")) return "format_only";
  if (!data) return "unavailable";
  const query = postcode.replace(" ", "").padEnd(width, " ");
  let low = 0, high = data.length / width - 1;
  while (low <= high) {
    const mid = (low + high) >>> 1, offset = mid * width;
    const found = data.toString("ascii", offset, offset + width);
    if (found === query) return "recognised";
    if (found < query) low = mid + 1; else high = mid - 1;
  }
  return "not_found";
}

export function checkUkPostcode(value: string) {
  return searchCodePoint(value, postcodeIndex());
}
