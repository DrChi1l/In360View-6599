import { CONDITIONS, CLEANLINESS, type Condition, type Cleanliness } from "../api/lib/domain";

export type OverallAssessment = { generalCondition: Condition; generalCleanliness: Cleanliness };
type ReportRatings = { generalCondition?: string | null; generalCleanliness?: string | null };
type RoomRatings = { condition?: string | null; cleanliness?: string | null };
export function validCondition(value: unknown): value is Condition {
  return typeof value === "string" && (CONDITIONS as readonly string[]).includes(value);
}
export function validCleanliness(value: unknown): value is Cleanliness {
  return typeof value === "string" && (CLEANLINESS as readonly string[]).includes(value);
}

/** One vote per rated room. Never count N/A or missing values as evidence.
 * Ties favour the less favourable grade. A suggestion is not an inspection finding.
 */
function suggest<T extends string>(values: readonly (string | null | undefined)[], grades: readonly T[]) {
  const ranked = grades.filter(g => g !== "na");
  const counts = ranked.map(value => ({ value, count: values.filter(v => v === value).length }));
  const best = counts.reduce<{value: T; count: number} | null>((winner, candidate) =>
    candidate.count > 0 && (!winner || candidate.count >= winner.count) ? candidate : winner, null);
  return { value: best?.value ?? null, assessed: counts.reduce((n, c) => n + c.count, 0) };
}
export function overallSuggestions(report: ReportRatings, rooms: readonly RoomRatings[]) {
  const condition = suggest(rooms.map(r => r.condition), CONDITIONS);
  const cleanliness = suggest(rooms.map(r => r.cleanliness), CLEANLINESS);
  return {
    condition, cleanliness, total: rooms.length,
    generalCondition: validCondition(report.generalCondition) ? report.generalCondition : condition.value,
    generalCleanliness: validCleanliness(report.generalCleanliness) ? report.generalCleanliness : cleanliness.value,
    hasSavedCondition: validCondition(report.generalCondition),
    hasSavedCleanliness: validCleanliness(report.generalCleanliness),
  };
}
export function confirmedOverall(condition: unknown, cleanliness: unknown): OverallAssessment | null {
  return validCondition(condition) && validCleanliness(cleanliness)
    ? { generalCondition: condition, generalCleanliness: cleanliness } : null;
}
