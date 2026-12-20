export type InspectionPhotoSwipe = "previous" | "next" | "close";

const dominantAxis = 1.3;

export function inspectionPhotoSwipe(dx: number, dy: number, tracking = false): InspectionPhotoSwipe | null {
  const horizontal = Math.abs(dx);
  const vertical = Math.abs(dy);
  if (horizontal >= (tracking ? 14 : 48) && horizontal >= vertical * dominantAxis) {
    return dx < 0 ? "next" : "previous";
  }
  if (dy <= -(tracking ? 14 : 64) && vertical >= horizontal * dominantAxis) {
    return "close";
  }
  return null;
}
