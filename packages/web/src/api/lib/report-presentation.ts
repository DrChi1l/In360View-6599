/** Presentation only: never infer the presence, condition or cleanliness of an item. */
export type PresentationItem = { id: string; name: string; condition?: string | null; cleanliness?: string | null; description?: string | null; notes?: string | null; changeStatus?: string | null; previousItemId?: string | null };
const normalized = (value?: string | null) => (value ?? "").trim().replace(/[.!?]+$/, "").replace(/\s+/g, " ").toLowerCase();
export function distinctDescription(item: PresentationItem) {
 const desc = item.description?.trim();
 return desc && normalized(desc) !== normalized(item.name) ? desc : "";
}
export function hasRecordedItem(item: PresentationItem, photoIds: ReadonlySet<string>) {
 return Boolean(item.condition || item.cleanliness || distinctDescription(item) || item.notes?.trim() || item.changeStatus || item.previousItemId || photoIds.has(item.id));
}
export function splitInventoryItems<T extends PresentationItem>(items: T[], photoIds: ReadonlySet<string>) {
 return { recorded: items.filter(i => hasRecordedItem(i, photoIds)), unassessed: items.filter(i => !hasRecordedItem(i, photoIds)) };
}
export function cleanAddress(parts: (string | null | undefined)[]) {
 return parts.map(p => p?.trim() ?? "").filter(p => p && !/^(?:[-—–]+|n\/?a)$/i.test(p)).join(", ");
}
export const REPORT_READING_NOTE = "Ratings and notes reflect only the recorded observations. An unassessed template item does not confirm presence, absence, condition or cleanliness. Room ratings do not establish the condition of each individual item.";
export const GRADE_GUIDE = "Condition: excellent (little or no visible wear), good (minor wear), fair (noticeable wear), poor (substantial deterioration), damaged (recorded damage). Cleanliness: clean (no significant visible soiling), generally clean (minor traces), fair (some visible dust or marks), poor (substantial soiling), very poor (extensive soiling). N/A means not applicable; not recorded means no assessment was supplied. Ratings do not guarantee safety or operation.";
export const SIGNATURE_GUIDE = "Each signature records the named person's own declaration. A signature by one party is not confirmation that other parties have agreed. A finalised report is locked; any later correction must be recorded separately.";
export function reportPurpose(type: string) {
 if (type === "inventory_only") return "Records the property, contents, condition and cleanliness as observed on the inspection date. This standalone inventory is a baseline for a new tenancy; it does not record a tenant check-in, key handover or tenant agreement.";
 if (type === "check_out") return "Records the property at the end of the tenancy and compares recorded findings with the available earlier inspection. Differences do not establish liability or the amount of a deposit deduction.";
 if (type === "mid_term") return "Records visible conditions and observations during the tenancy. It is not a full inventory or a compliance assessment.";
 return "Records the property, contents, condition and cleanliness at the start of the tenancy, as documented at the inspection. The record provides a baseline for later comparison.";
}
