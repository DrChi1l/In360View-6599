import { CLEANLINESS_LABELS, CONDITION_LABELS } from "../../api/lib/domain";

export const OBSERVATIONS = [
  "Light scratches", "Scuff marks", "Chipped finish", "Staining",
  "Cracking", "Discolouration", "Dust present", "Residue present",
] as const;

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
