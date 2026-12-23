/** Shared touch/pointer zoom state for inspection photo viewers.
 * Translations use viewport pixels and scale is relative to the contained image.
 */
export type PhotoZoomPoint = { x: number; y: number };
export type PhotoZoomTransform = { scale: number; x: number; y: number };
export type PhotoZoomGeometry = { width: number; height: number; imageWidth: number; imageHeight: number };
export type PhotoZoomAction = "previous" | "next" | "close";
export const PHOTO_ZOOM_MAX = 4;
export const PHOTO_ZOOM_FIT: PhotoZoomTransform = { scale: 1, x: 0, y: 0 };
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const midpoint = (points: readonly PhotoZoomPoint[]) => points.length === 1 ? points[0]! : {
  x: (points[0]!.x + points[1]!.x) / 2, y: (points[0]!.y + points[1]!.y) / 2,
};
const distance = (points: readonly PhotoZoomPoint[]) => points.length < 2 ? 0 :
  Math.hypot(points[0]!.x - points[1]!.x, points[0]!.y - points[1]!.y);

export function clampPhotoZoom(transform: PhotoZoomTransform, geometry: PhotoZoomGeometry): PhotoZoomTransform {
  const scale = clamp(Number.isFinite(transform.scale) ? transform.scale : 1, 1, PHOTO_ZOOM_MAX);
  if (scale === 1) return { ...PHOTO_ZOOM_FIT };
  const { width, height, imageWidth, imageHeight } = geometry;
  if (width <= 0 || height <= 0) return { scale, x: 0, y: 0 };
  const ratio = imageWidth > 0 && imageHeight > 0 ? Math.min(width / imageWidth, height / imageHeight) : 1;
  const containedWidth = imageWidth > 0 && imageHeight > 0 ? imageWidth * ratio : width;
  const containedHeight = imageWidth > 0 && imageHeight > 0 ? imageHeight * ratio : height;
  const limitX = Math.max(0, (containedWidth * scale - width) / 2);
  const limitY = Math.max(0, (containedHeight * scale - height) / 2);
  return { scale, x: clamp(transform.x, -limitX, limitX), y: clamp(transform.y, -limitY, limitY) };
}

export function photoZoomSwipe(dx: number, dy: number, horizontalThreshold = 48): PhotoZoomAction | null {
  const horizontal = Math.abs(dx), vertical = Math.abs(dy);
  if (horizontal >= horizontalThreshold && horizontal >= vertical * 1.3) return dx < 0 ? "next" : "previous";
  if (dy <= -64 && vertical >= horizontal * 1.3) return "close";
  return null;
}

/**
 * One state machine handles pointer/touch count changes, focal-point pinch and
 * panning. Any gesture that ever involved two fingers or began zoomed can
 * never become a swipe, even if one finger is lifted or zoom returns to 100%.
 */
export class PhotoZoomSession {
  private geometry: PhotoZoomGeometry = { width: 0, height: 0, imageWidth: 0, imageHeight: 0 };
  private anchor: { count: number; midpoint: PhotoZoomPoint; distance: number; transform: PhotoZoomTransform } | null = null;
  private blockedSwipe = false;
  private dx = 0;
  private dy = 0;
  transform: PhotoZoomTransform = { ...PHOTO_ZOOM_FIT };

  setGeometry(geometry: PhotoZoomGeometry) {
    this.geometry = geometry;
    this.transform = clampPhotoZoom(this.transform, geometry);
    return this.transform;
  }

  setScale(scale: number, focal?: PhotoZoomPoint) {
    this.cancel();
    const ratio = clamp(scale, 1, PHOTO_ZOOM_MAX) / this.transform.scale;
    const x = focal ? focal.x - this.geometry.width / 2 : 0;
    const y = focal ? focal.y - this.geometry.height / 2 : 0;
    this.transform = clampPhotoZoom({ scale, x: x + (this.transform.x - x) * ratio, y: y + (this.transform.y - y) * ratio }, this.geometry);
    return this.transform;
  }

  reset() {
    this.cancel();
    this.transform = { ...PHOTO_ZOOM_FIT };
    return this.transform;
  }

  cancel() {
    this.anchor = null;
    this.blockedSwipe = false;
    this.dx = 0;
    this.dy = 0;
  }

  get dragX() {
    return !this.blockedSwipe && Math.abs(this.dx) >= Math.abs(this.dy) * 1.3 ? this.dx : 0;
  }

  update(points: readonly PhotoZoomPoint[]) {
    if (!points.length) return this.transform;
    const center = midpoint(points);
    if (!this.anchor || this.anchor.count !== points.length) {
      if (points.length > 1 || this.transform.scale > 1 || this.anchor) this.blockedSwipe = true;
      this.anchor = { count: points.length, midpoint: center, distance: distance(points), transform: this.transform };
      this.dx = this.dy = 0;
      return this.transform;
    }
    const base = this.anchor;
    const dx = center.x - base.midpoint.x, dy = center.y - base.midpoint.y;
    if (points.length > 1) {
      this.blockedSwipe = true;
      if (base.distance > 0.5) {
        const scale = clamp(base.transform.scale * distance(points) / base.distance, 1, PHOTO_ZOOM_MAX);
        const ratio = scale / base.transform.scale;
        // Keep the point beneath the pinch stationary relative to the fingers.
        const cx = this.geometry.width / 2, cy = this.geometry.height / 2;
        this.transform = clampPhotoZoom({
          scale,
          x: center.x - cx + (base.transform.x - (base.midpoint.x - cx)) * ratio,
          y: center.y - cy + (base.transform.y - (base.midpoint.y - cy)) * ratio,
        }, this.geometry);
      }
    } else if (base.transform.scale > 1) {
      this.blockedSwipe = true;
      this.transform = clampPhotoZoom({ scale: base.transform.scale, x: base.transform.x + dx, y: base.transform.y + dy }, this.geometry);
    } else {
      this.dx = dx;
      this.dy = dy;
    }
    return this.transform;
  }

  finish(horizontalThreshold = 48, travel?: { dx: number; dy: number }): PhotoZoomAction | null {
    const action = this.anchor && !this.blockedSwipe && this.transform.scale === 1
      ? photoZoomSwipe(travel?.dx ?? this.dx, travel?.dy ?? this.dy, horizontalThreshold)
      : null;
    this.cancel();
    return action;
  }
}
