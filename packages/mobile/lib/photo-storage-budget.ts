const MiB = 1024 ** 2;
export const PHOTO_REPORT_RECOMMENDED_BYTES = 1024 * MiB;
const SAFETY_RESERVE = 128 * MiB;

// Allow room for temporary camera/resize files and SQLite's write journal.
export function photoStorageLevel(available: unknown, incomingBytes = 0) {
  if (typeof available !== "number" || !Number.isFinite(available) || available < 0) return "unknown";
  if (available < SAFETY_RESERVE + incomingBytes * 3) return "critical";
  return available < PHOTO_REPORT_RECOMMENDED_BYTES ? "low" : "ready";
}
