type Point = { pageX: number; pageY: number };
export type Pinch = { distance: number; zoom: number };

export function pinchDistance(touches: readonly Point[]) {
  if (touches.length !== 2) return null;
  const [a, b] = touches;
  const distance = Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
  return Number.isFinite(distance) && distance >= 8 ? distance : null;
}

// Expo Camera's zoom is a fraction of the model's maximum, not a lens multiplier.
// Rebase on each move so reversing direction at a limit responds immediately.
export function stepPinch(previous: Pinch, distance: number): Pinch {
  if (!Number.isFinite(distance) || distance < 8 || previous.distance < 8 || !Number.isFinite(previous.distance)) return previous;
  const zoom = Math.min(1, Math.max(0, previous.zoom + Math.log2(distance / previous.distance) * 0.24));
  return { distance, zoom };
}
