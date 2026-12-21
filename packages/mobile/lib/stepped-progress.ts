export function progressTarget(value: number, total: number) {
  if (!Number.isFinite(value) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.floor(Math.max(0, Math.min(100, (value / total) * 100)));
}

// Interpolate only up to verified completion. Decreases (reset or removal)
// apply immediately, so an old batch cannot pass its replacement's progress.
export function nextProgressPercent(displayed: number, target: number, immediately: boolean) {
  return immediately || displayed >= target ? target : displayed + 1;
}
