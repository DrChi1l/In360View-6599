import { CLEANLINESS_LABELS, CONDITION_LABELS } from "../../api/lib/domain";

export const OBSERVATION_GROUPS = {
  general: ["Surface smudges", "Loose debris", "Drip marks", "Light scratches", "Scuff marks", "Chipped finish", "Staining", "Cracking", "Discolouration", "Dust present", "Residue present"],
  decoration: ["Paint flaking", "Picture hook holes", "Uneven paint finish", "Filled fixing holes", "Rawl plugs visible", "Patchy decoration", "Wallpaper lifting", "Indentations"],
  flooring: ["Wear to finish", "Loose floor covering", "Frayed edges", "Gaps between boards", "Missing grout", "Cracked floor tile", "Paint splashes", "Furniture indentations", "Indentations"],
  windows: ["Marks to glass", "Chipped sill", "Dust in window tracks", "Scratched frame", "Damaged seal", "Condensation between panes", "Frayed fabric", "Missing fitting"],
  kitchen: ["Grease deposits", "Food residue", "Burn marks", "Swollen edging", "Loose handle", "Chipped worktop edge", "Marks inside cupboard", "Worn cabinet finish"],
  bathroom: ["Limescale deposits", "Discoloured grout", "Split sealant", "Surface corrosion", "Water marks", "Missing grout", "Mould-like surface staining"],
  furniture: ["Fabric pilling", "Tears to fabric", "Loose fitting", "Indentations", "Wear to upholstery", "Surface scratches", "Loose upholstery seam", "Marks to mattress cover"],
  door: ["Tarnished handle", "Chipped frame", "Scratched door panel", "Rust to hinge", "Marks around lock", "Loose handle", "Deteriorated seal"],
  electrical: ["Marked faceplate", "Cracked casing", "Dust on fitting", "Missing cover", "Paint marks to fitting", "Paint transfer to faceplate", "Missing lightbulb", "Marks around fitting"],
  laundry: ["Residue in detergent drawer", "Mould visible on door seal", "Marks on drum", "Debris in filter", "Marks to casing"],
  appliances: ["Food residue", "Carbon deposits", "Grease on filter", "Marks to shelf", "Cracked drawer", "Discoloured seal", "Staining between oven glazing", "Wear to oven door seal", "Rust to appliance edge", "Residue on oven shelving"],
  outdoor: ["Weeds between paving", "Oil marks on surface", "Loose paving", "Weathered fencing", "Vegetation overgrowth", "Surface cracking"],
  sanitary: ["Soap residue", "Limescale on tap", "Discoloured sealant", "Marks to shower screen", "Stained grout", "Chipped sanitary surface"],
  heating: ["Chipped radiator paint", "Marks to radiator panel", "Dust between radiator fins", "Missing valve cap", "Visible staining below valve"],
  fabricDetail: ["Filled fixing holes", "Patchy paint finish", "Marks to skirting", "Cobwebs", "Chipped plaster", "Paint transfer"],
} as const;
export const OBSERVATIONS: readonly string[] = [...new Set(Object.values(OBSERVATION_GROUPS).flat())];

export function observationsForItem(name: string): readonly string[] {
  const groups: (keyof typeof OBSERVATION_GROUPS)[] = ["general"];
  const value = name.toLowerCase();
  if (/wall|ceiling|skirting|paint|decorat/.test(value)) groups.push("decoration");
  if (/floor|carpet|laminate|stair covering|rug|decking/.test(value)) groups.push("flooring");
  if (/window|blind|curtain|glass/.test(value)) groups.push("windows");
  if (/worktop|oven|hob|extractor|cupboard|fridge|freezer|dishwasher|microwave|washing machine|kitchen unit/.test(value)) groups.push("kitchen");
  if (/sink|basin|tap|bath|shower|toilet|\bwc\b|grout|sealant|tiling/.test(value)) groups.push("bathroom");
  if (/sofa|chair|bed|mattress|wardrobe|drawer|table|upholster/.test(value)) groups.push("furniture");
  if (/door|frame|lock|handle/.test(value)) groups.push("door");
  if (/socket|switch|cord|light|fuse|consumer unit|alarm|intercom/.test(value)) groups.push("electrical");
  if (/washing machine|tumble dryer|washer/.test(value)) groups.push("laundry");
  if (/oven|hob|extractor|fridge|freezer|dishwasher|microwave/.test(value)) groups.push("appliances");
  if (/driveway|garden|patio|deck|fenc|gate|external|exterior|parking/.test(value)) groups.push("outdoor");
  if (/sink|basin|bath|shower|toilet|wc|grout|sealant|bathroom fixings/.test(value)) groups.push("sanitary");
  if (/radiator|heating|boiler/.test(value)) groups.push("heating");
  if (/wall|ceiling|skirting|plaster|decorat/.test(value)) groups.push("fabricDetail");
  return [...new Set(groups.flatMap(group => [...OBSERVATION_GROUPS[group]]))].sort((a,b)=>a.localeCompare(b,"en-GB",{sensitivity:"base"}));
}

export function guruNote(condition: string | null, cleanliness: string | null, observed: readonly string[]) {
  const parts: string[] = [];
  if (condition && condition !== "na" && Object.prototype.hasOwnProperty.call(CONDITION_LABELS, condition)) {
    parts.push("Condition recorded as " + CONDITION_LABELS[condition as keyof typeof CONDITION_LABELS].toLowerCase() + ".");
  }
  if (cleanliness && cleanliness !== "na" && Object.prototype.hasOwnProperty.call(CLEANLINESS_LABELS, cleanliness)) {
    parts.push("Cleanliness recorded as " + CLEANLINESS_LABELS[cleanliness as keyof typeof CLEANLINESS_LABELS].toLowerCase() + ".");
  }
  const confirmed = OBSERVATIONS.filter((value) => observed.includes(value));
  if (confirmed.length) parts.push("Observed: " + confirmed.map((value) => value.toLowerCase()).join("; ") + ".");
  return parts.join(" ");
}

export function appendGuruNote(existing: string | null | undefined, suggestion: string) {
  const original = existing ?? "";
  if (!suggestion.trim() || original.includes(suggestion)) return original;
  return original.trim() ? original + (original.endsWith("\n") ? "" : "\n") + suggestion : suggestion;
}

// Conservative formatting only: preserve words, numbers, punctuation and line breaks.
export function tidyGuruNote(note: string) {
  return note.split("\n").map(line => line.trim().replace(/[ \t]+/g, " ")).join("\n").trim();
}

type ReviewItem = { name: string; condition: string | null; cleanliness: string | null; notes: string | null; description: string | null; changeStatus?: string | null; id: string };
type ReviewRoom = { id: string; name: string; completed: boolean; items: readonly ReviewItem[] };
type ReviewInput = {
  rooms: readonly ReviewRoom[];
  photos: readonly { itemId?: string | null; roomId?: string | null }[];
  reportType: string;
};

export type GuruFinding = { roomId?: string; label: string; count: number };
export function reviewGuruReport({ rooms, photos, reportType }: ReviewInput): GuruFinding[] {
  const findings: GuruFinding[] = [];
  if (!rooms.length) findings.push({ label: "No rooms recorded — confirm the inspection scope.", count: 1 });
  if (!photos.length) findings.push({ label: "No saved photos — check evidence and any pending uploads.", count: 1 });
  const itemPhotos = new Set(photos.map(p => p.itemId).filter(Boolean));
  for (const room of rooms) {
    const add = (label: string, count: number) => { if (count) findings.push({ roomId: room.id, label, count }); };
    if (!room.completed) add("Room not marked complete", 1);
    if (!room.items.length) add("No items listed — confirm whether applicable", 1);
    add("Items without condition rating", room.items.filter(i => !i.condition).length);
    add("Items without cleanliness rating", room.items.filter(i => i.condition !== "na" && !i.cleanliness).length);
    add("Poor or damaged items without notes — verify observations", room.items.filter(i => ["poor", "damaged"].includes(i.condition ?? "") && !i.notes?.trim()).length);
    add("Poor or damaged items without linked item photos — check available evidence", room.items.filter(i => ["poor", "damaged"].includes(i.condition ?? "") && !itemPhotos.has(i.id)).length);
    if (reportType === "check_out") add("Changed items without notes — verify differences", room.items.filter(i => i.changeStatus && i.changeStatus !== "unchanged" && !i.notes?.trim()).length);
  }
  return findings;
}

// Compare only explicitly recorded ratings. Never assume a change or its cause
// when either assessment is missing or not applicable.
export type GuruRatings = { condition: string | null; cleanliness: string | null };
type RatingKey = keyof GuruRatings;
export type GuruDifference = { label: string; before: string; after: string };
export function compareGuruRatings(previous: GuruRatings, current: GuruRatings): GuruDifference[] {
  const result: GuruDifference[] = [];
  const fields: { key: RatingKey; label: string; labels: Record<string, string> }[] = [
    { key: "condition", label: "Condition", labels: CONDITION_LABELS },
    { key: "cleanliness", label: "Cleanliness", labels: CLEANLINESS_LABELS },
  ];
  for (const { key, label, labels } of fields) {
    const before = previous[key];
    const after = current[key];
    if (!before || !after || before === "na" || after === "na" || before === after) continue;
    if (!Object.prototype.hasOwnProperty.call(labels, before) || !Object.prototype.hasOwnProperty.call(labels, after)) continue;
    result.push({ label, before: labels[before], after: labels[after] });
  }
  return result;
}
export function guruComparisonNote(differences: readonly GuruDifference[]) {
  return differences.map(d => d.label + " recorded as " + d.before.toLowerCase() + " at check-in and " + d.after.toLowerCase() + " at check-out.").join(" ");
}
