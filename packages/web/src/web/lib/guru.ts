import { CLEANLINESS_LABELS, CONDITION_LABELS } from "../../api/lib/domain";

export const OBSERVATIONS = [
  "Light scratches", "Scuff marks", "Chipped finish", "Staining",
  "Cracking", "Discolouration", "Dust present", "Residue present",
] as const;

export function guruNote(condition: string | null, cleanliness: string | null, observed: readonly string[]) {
  const parts: string[] = [];
  if (condition && condition !== "na" && Object.hasOwn(CONDITION_LABELS, condition)) {
    parts.push("Condition recorded as " + CONDITION_LABELS[condition as keyof typeof CONDITION_LABELS].toLowerCase() + ".");
  }
  if (cleanliness && cleanliness !== "na" && Object.hasOwn(CLEANLINESS_LABELS, cleanliness)) {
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
