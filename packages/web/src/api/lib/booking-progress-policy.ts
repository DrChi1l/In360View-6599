import { createHash } from "node:crypto";
import type { BookingRow } from "./booking-customer";

export const emailKey = (s?: string | null) => s?.trim().toLowerCase() || "";
export const bookingReportType = (type: string | null) => (({
  "check-in inventory": "check_in", "check-out inventory": "check_out",
  "inventory only": "inventory_only", "mid-term inspection": "mid_term",
}) as Record<string,string | undefined>)[type?.trim().toLowerCase() ?? ""];

export const recipientProof = (address:string) => createHash("sha256").update(emailKey(address)).digest("hex");

const addressKey = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export function bookingPropertyMatches(b: Pick<BookingRow,"reference"|"propertyAddress"|"contactEmail">, p: {reference:string|null;addressLine1:string;addressLine2:string|null;city:string|null;postcode:string;landlordEmail:string|null}) {
  return !!emailKey(b.contactEmail) && emailKey(b.contactEmail) === emailKey(p.landlordEmail) &&
    (p.reference === b.reference ||
      addressKey(b.propertyAddress) === addressKey([p.addressLine1,p.addressLine2,p.city,p.postcode].filter(x=>x && x!=="—").join(", ")));
}

export function finalLock(r: {status:string; type:string; lockedAt:Date|null}) {
  return !!r.lockedAt && (r.status==="signed" || (r.type==="mid_term" && r.status==="completed"));
}

export function dispatchMatches(raw: string | null, key: string, lockedAt: Date, required: string[]) {
  try {
    const event = JSON.parse(raw ?? "");
    return event.key === key && event.lock === lockedAt.toISOString() && Array.isArray(event.recipients)
      && required.every(address => event.recipients.includes(recipientProof(address)));
  } catch {return false;}
}

export function requiredEmails(b: Pick<BookingRow,"contactEmail"|"tenantEmail">) {
  return [...new Set([emailKey(b.contactEmail),emailKey(b.tenantEmail)].filter(Boolean))];
}


export function bookingDownloadAllowed(bookingEmail:string, tokenEmail:string|null) {
  return !!tokenEmail && emailKey(bookingEmail) === emailKey(tokenEmail);
}
