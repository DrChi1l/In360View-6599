import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Trash2, X, ZoomIn, ZoomOut } from "lucide-react";
import { Input } from "./ui/field";
import { Button } from "./ui/button";
import { PHOTO_ZOOM_MAX, PhotoZoomSession, type PhotoZoomGeometry, type PhotoZoomPoint } from "../../shared/photo-zoom";

export type LightboxPhoto = {
  id: string;
  caption?: string | null;
  thumbUrl: string;
  fullUrl?: string;
  /** Free-text context shown beside the caption, e.g. the room name. */
  context?: string | null;
};

/** Past this much horizontal travel a drag counts as a swipe, not a wobble. */
const SWIPE_MIN = 56;

/**
 * Full-screen photo inspector: swipe or drag sideways to move through every
 * photograph in report order. Arrow keys and buttons do the same. Use the
 * zoom controls or pinch to magnify, pan at any magnification, swipe up or Esc to close. Pass `onDelete` / `onCaptionSave` to let
 * the viewer edit the photograph it is showing.
 */
export function PhotoLightbox({
  photos,
  index,
  onIndexChange,
  onClose,
  onDelete,
  deleting,
  onCaptionSave,
  savingCaption,
}: {
  photos: LightboxPhoto[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  onDelete?: (photo: LightboxPhoto) => void;
  deleting?: boolean;
  onCaptionSave?: (photo: LightboxPhoto, caption: string | null) => void;
  savingCaption?: boolean;
}) {
  const [session] = useState(() => new PhotoZoomSession());
  const [transform, setTransform] = useState(() => session.transform);
  const [drag, setDrag] = useState(0);
  const [dragging, setDragging] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const geometry = useRef<PhotoZoomGeometry>({ width: 0, height: 0, imageWidth: 0, imageHeight: 0 });
  const points = useRef(new Map<number, PhotoZoomPoint>());
  const reset = useCallback(() => {
    points.current.clear();
    setTransform(session.reset());
    setDrag(0);
    setDragging(false);
  }, [session]);
  const zoomStep = useCallback((delta: number) => {
    points.current.clear();
    setTransform(session.setScale(session.transform.scale + delta));
    setDrag(0);
    setDragging(false);
  }, [session]);
  const photo = photos[index];
  const [caption, setCaption] = useState(photo?.caption ?? "");

  const step = useCallback(
    (delta: number) => {
      if (!photos.length) return;
      reset();
      onIndexChange((index + delta + photos.length) % photos.length);
    },
    [index, photos.length, onIndexChange, reset],
  );

  useEffect(() => {
    setCaption(photo?.caption ?? "");
  }, [photo?.id, photo?.caption]);

  useEffect(() => {
    reset();
    const element = viewport.current;
    if (!element) return;
    function measure() {
      geometry.current = { ...geometry.current, width: element!.clientWidth, height: element!.clientHeight };
      setTransform(session.setGeometry(geometry.current));
    }
    function trackpadPinch(event: WheelEvent) {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const rect = element!.getBoundingClientRect();
      points.current.clear();
      setTransform(session.setScale(session.transform.scale * Math.exp(-event.deltaY * .01), {
        x: event.clientX - rect.left, y: event.clientY - rect.top,
      }));
      setDrag(0);
      setDragging(false);
    }
    geometry.current = { ...geometry.current, imageWidth: 0, imageHeight: 0 };
    const image = element.querySelector("img");
    if (image?.naturalWidth) geometry.current = { ...geometry.current, imageWidth: image.naturalWidth, imageHeight: image.naturalHeight };
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(element);
    element.addEventListener("wheel", trackpadPinch, { passive: false });
    return () => { observer?.disconnect(); element.removeEventListener("wheel", trackpadPinch); };
  }, [photo?.id, reset, session]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const typing = target?.closest("input, textarea, [contenteditable]");
      if (event.key === "Escape") onClose();
      if (typing) return;
      if (event.key === "ArrowRight") step(1);
      if (event.key === "ArrowLeft") step(-1);
      if (event.key === "+" || event.key === "=") { event.preventDefault(); zoomStep(.5); }
      if (event.key === "-" || event.key === "_") { event.preventDefault(); zoomStep(-.5); }
      if (event.key === " " && !target?.closest("button, a")) {
        event.preventDefault();
        if (session.transform.scale > 1) reset(); else zoomStep(1);
      }
    };
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, step, reset, zoomStep, session]);

  if (!photo) return null;
  const src = photo.fullUrl ?? photo.thumbUrl;
  const prev = photos.length > 1 ? photos[(index - 1 + photos.length) % photos.length] : null;
  const next = photos.length > 1 ? photos[(index + 1) % photos.length] : null;

  /* ------------------------------------------------------------- gestures */

  function point(event: React.PointerEvent): PhotoZoomPoint {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function updatePointers() {
    setTransform(session.update([...points.current.values()]));
    setDrag(session.dragX);
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if ((event.target as Element).closest("button, a") || (event.pointerType === "mouse" && event.button !== 0)) return;
    if (!points.current.size) session.cancel();
    setDragging(true);
    points.current.set(event.pointerId, point(event));
    updatePointers();
    // Capture each finger; otherwise leaving the image midway breaks a pinch.
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!points.current.has(event.pointerId)) return;
    points.current.set(event.pointerId, point(event));
    updatePointers();
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (!points.current.has(event.pointerId)) return;
    points.current.set(event.pointerId, point(event));
    updatePointers();
    points.current.delete(event.pointerId);
    if (points.current.size) { updatePointers(); return; }
    const action = session.finish(Math.max(SWIPE_MIN, geometry.current.width * .16));
    setDrag(0);
    setDragging(false);
    if (action === "close") onClose();
    else if (photos.length > 1 && action) step(action === "next" ? 1 : -1);
  }

  function onPointerCancel(event: React.PointerEvent<HTMLDivElement>) {
    // A cancelled pointer must never navigate, even if another finger remains.
    if (!points.current.has(event.pointerId)) return;
    points.current.clear();
    session.cancel();
    setDrag(0);
    setDragging(false);
  }

  return (
    <dialog
      open
      className="fixed inset-0 z-50 m-0 flex h-full max-h-none w-full max-w-none flex-col border-0 bg-ink-900/92 p-0 backdrop-blur-sm print:hidden"
      aria-modal="true"
      aria-label="Photograph viewer"
    >
      {/* top bar */}
      <div className="flex shrink-0 items-center gap-1 px-2 py-3 text-white/80 sm:gap-3 sm:px-6">
        <span className="min-w-0 flex-1 text-[11px] font-medium leading-tight tracking-[0.04em] uppercase sm:text-[12px] sm:tracking-[0.08em]">
          Photograph {index + 1} of {photos.length}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
          {onDelete && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-white/80 hover:bg-white/10 hover:text-white"
              disabled={deleting}
              aria-label="Delete photograph"
              onClick={() => onDelete(photo)}
            >
              <Trash2 className="size-4" />
              <span className="hidden sm:inline">Delete</span>
            </Button>
          )}
          <button
            type="button"
            onClick={() => zoomStep(-.5)}
            disabled={transform.scale <= 1}
            className="grid size-9 shrink-0 place-items-center rounded-full text-white/80 transition hover:bg-white/10 hover:text-white disabled:opacity-35"
            aria-label="Zoom out"
          >
            <ZoomOut className="size-4.5" />
          </button>
          <button type="button" onClick={reset} disabled={transform.scale <= 1}
            className="hidden min-w-10 rounded-md px-1 py-2 text-center text-[11px] tabular-nums hover:bg-white/10 disabled:opacity-60 sm:inline"
            aria-label={`Fit to screen (current zoom ${Math.round(transform.scale * 100)} percent)`}>
            {Math.round(transform.scale * 100)}%
          </button>
          <button
            type="button"
            onClick={() => zoomStep(.5)}
            disabled={transform.scale >= PHOTO_ZOOM_MAX}
            className="grid size-9 shrink-0 place-items-center rounded-full text-white/80 transition hover:bg-white/10 hover:text-white disabled:opacity-35"
            aria-label="Zoom in"
          >
            <ZoomIn className="size-4.5" />
          </button>
          <a
            href={src}
            target="_blank"
            rel="noreferrer"
            className="grid size-9 place-items-center rounded-full text-white/80 transition hover:bg-white/10 hover:text-white"
            aria-label="Open the original file"
          >
            <Download className="size-4.5" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="grid size-9 place-items-center rounded-full text-white/80 transition hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </div>
      </div>

      {/* stage */}
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-2 select-none sm:px-16"
      >
        {photos.length > 1 && (
          <button
            type="button"
            onClick={() => step(-1)}
            className="absolute left-1 z-10 grid size-11 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20 sm:left-4"
            aria-label="Previous photograph"
          >
            <ChevronLeft className="size-6" />
          </button>
        )}

        <div
          ref={viewport}
          className="relative h-full min-w-0 w-full overflow-hidden select-none"
          style={{ touchAction: "none", cursor: transform.scale > 1 ? (dragging ? "grabbing" : "grab") : undefined }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onLostPointerCapture={onPointerCancel}
          onDoubleClick={() => { if (session.transform.scale > 1) reset(); else zoomStep(1); }}
        >
          <img
            key={photo.id}
            src={src}
            alt={photo.caption ?? "Inspection photograph"}
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full object-contain"
            style={{
              transform: `translate(${transform.x + drag}px, ${transform.y}px) scale(${transform.scale})`,
              transition: dragging ? "none" : "transform 180ms cubic-bezier(0.2,0.8,0.2,1)",
            }}
            onLoad={event => {
              geometry.current = { ...geometry.current, imageWidth: event.currentTarget.naturalWidth, imageHeight: event.currentTarget.naturalHeight };
              setTransform(session.setGeometry(geometry.current));
            }}
          />
        </div>

        {/* neighbours warmed up so a swipe lands on a photo, not a blank */}
        {prev && <img src={prev.fullUrl ?? prev.thumbUrl} alt="" aria-hidden className="hidden" />}
        {next && <img src={next.fullUrl ?? next.thumbUrl} alt="" aria-hidden className="hidden" />}

        {photos.length > 1 && (
          <button
            type="button"
            onClick={() => step(1)}
            className="absolute right-1 z-10 grid size-11 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20 sm:right-4"
            aria-label="Next photograph"
          >
            <ChevronRight className="size-6" />
          </button>
        )}
      </div>

      {/* caption + filmstrip */}
      <div className="shrink-0 px-4 pt-3 pb-4 sm:px-6">
        <p className="min-h-5 text-center text-[13px] leading-snug text-white/85">
          {photo.caption || photo.context || ""}
          {photo.caption && photo.context && <span className="text-white/45"> · {photo.context}</span>}
        </p>
        {photos.length > 1 && !onCaptionSave && (
          <p className="mt-1 text-center text-[11px] text-white/55 sm:hidden">Pinch to zoom · Swipe left or right for photos · Swipe up to close</p>
        )}

        {onCaptionSave && (
          <form
            className="mx-auto mt-3 flex w-full max-w-lg gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              onCaptionSave(photo, caption.trim() || null);
            }}
          >
            <Input
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              placeholder="Add a caption"
              className="h-10 border-white/20 bg-white/10 text-white placeholder:text-white/50"
            />
            <Button type="submit" size="sm" className="h-10 px-4" disabled={savingCaption}>
              Save
            </Button>
          </form>
        )}

        {photos.length > 1 && (
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
            {photos.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  reset();
                  onIndexChange(i);
                }}
                className={`size-14 shrink-0 overflow-hidden rounded-[8px] border-2 transition ${
                  i === index ? "border-white" : "border-transparent opacity-55 hover:opacity-100"
                }`}
                aria-label={`Photograph ${i + 1}`}
                aria-current={i === index ? "true" : undefined}
              >
                <img src={p.thumbUrl} alt="" className="size-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
    </dialog>
  );
}
