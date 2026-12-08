"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Minus, Plus, X } from "lucide-react";

const MIN_ZOOM = 1;
const MAX_ZOOM = 8;
const ZOOM_STOPS = [1, 1.5, 2, 3, 4, 6, 8];
const DOUBLE_TAP_MS = 280;
const TAP_SLOP_PX = 12;

type Point = { x: number; y: number };
type Transform = { zoom: number; x: number; y: number };

type PanGesture = {
  kind: "pan";
  pointerId: number;
  startX: number;
  startY: number;
  origin: Transform;
  moved: boolean;
};

type PinchGesture = {
  kind: "pinch";
  startDistance: number;
  startPoint: Point;
  origin: Transform;
  moved: boolean;
};

type Gesture = PanGesture | PinchGesture;

type FullscreenImageViewerProps = {
  url: string;
  legend: string;
  /** Preferred download stem (without extension). Falls back to the legend. */
  downloadName?: string;
  onClose: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
};

const fitted: Transform = { zoom: 1, x: 0, y: 0 };

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function clampZoom(zoom: number) {
  return clamp(zoom, MIN_ZOOM, MAX_ZOOM);
}

function formatZoom(zoom: number) {
  return `${Math.round(zoom * 100)} %`;
}

function clampTransform(next: Transform, image: HTMLImageElement | null): Transform {
  const zoom = clampZoom(next.zoom);
  const width = image?.offsetWidth ?? 0;
  const height = image?.offsetHeight ?? 0;
  if (zoom <= 1.001 || width === 0 || height === 0) {
    return { zoom: zoom <= 1.001 ? 1 : zoom, x: 0, y: 0 };
  }
  const maxX = (width * (zoom - 1)) / 2;
  const maxY = (height * (zoom - 1)) / 2;
  return {
    zoom,
    x: clamp(next.x, -maxX, maxX),
    y: clamp(next.y, -maxY, maxY),
  };
}

function zoomAround(origin: Transform, nextZoom: number, point: Point): Transform {
  const zoom = clampZoom(nextZoom);
  const ratio = zoom / origin.zoom;
  return {
    zoom,
    x: point.x - (point.x - origin.x) * ratio,
    y: point.y - (point.y - origin.y) * ratio,
  };
}

function pinchTransform(
  origin: Transform,
  nextZoom: number,
  startPoint: Point,
  currentPoint: Point,
): Transform {
  const zoom = clampZoom(nextZoom);
  const ratio = zoom / origin.zoom;
  return {
    zoom,
    x: currentPoint.x - (startPoint.x - origin.x) * ratio,
    y: currentPoint.y - (startPoint.y - origin.y) * ratio,
  };
}

function stepZoom(zoom: number, direction: 1 | -1) {
  if (direction > 0) {
    return ZOOM_STOPS.find((stop) => stop > zoom + 0.02) ?? MAX_ZOOM;
  }
  for (let index = ZOOM_STOPS.length - 1; index >= 0; index -= 1) {
    if (ZOOM_STOPS[index] < zoom - 0.02) return ZOOM_STOPS[index];
  }
  return MIN_ZOOM;
}

function toCenterPoint(clientX: number, clientY: number, viewport: HTMLElement): Point {
  const rect = viewport.getBoundingClientRect();
  return {
    x: clientX - rect.left - rect.width / 2,
    y: clientY - rect.top - rect.height / 2,
  };
}

function extensionFromUrl(url: string) {
  try {
    const base = decodeURIComponent(
      new URL(url, window.location.origin).pathname.split("/").pop() || "",
    );
    const match = base.match(/\.(jpe?g|png|gif|webp)$/i);
    if (match) return match[0].toLowerCase();
  } catch {
    // Fall through to the default extension.
  }
  return ".jpg";
}

function slugifyFilename(value: string) {
  return value
    .trim()
    .split("\n")[0]
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function filenameFromUrl(url: string, legend: string, downloadName?: string) {
  const stem = slugifyFilename(downloadName || legend) || "image";
  return `${stem}${extensionFromUrl(url)}`;
}

async function downloadImage(url: string, legend: string, downloadName?: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("download failed");
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filenameFromUrl(url, legend, downloadName);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

const roundButtonClass =
  "inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/95 text-[#3d3428] shadow-lg transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40";

export function FullscreenImageViewer({
  url,
  legend,
  downloadName,
  onClose,
  onPrevious,
  onNext,
}: FullscreenImageViewerProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  const onPreviousRef = useRef(onPrevious);
  const onNextRef = useRef(onNext);
  const transformRef = useRef<Transform>(fitted);
  const pointersRef = useRef(new Map<number, Point>());
  const gestureRef = useRef<Gesture | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const [transform, setTransform] = useState<Transform>(fitted);
  const [animate, setAnimate] = useState(false);
  const [panning, setPanning] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [seenUrl, setSeenUrl] = useState(url);

  if (url !== seenUrl) {
    setSeenUrl(url);
    pointersRef.current.clear();
    gestureRef.current = null;
    lastTapRef.current = null;
    transformRef.current = fitted;
    setTransform(fitted);
    setAnimate(false);
    setDownloadError(null);
    setPanning(false);
  }

  const apply = useCallback((next: Transform, withAnimation: boolean) => {
    const clamped = clampTransform(next, imageRef.current);
    transformRef.current = clamped;
    setAnimate(withAnimation);
    setTransform(clamped);
  }, []);

  onCloseRef.current = onClose;
  onPreviousRef.current = onPrevious;
  onNextRef.current = onNext;

  useEffect(() => {
    closeButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const current = transformRef.current;
      let delta = event.deltaY;
      if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) delta *= 16;
      if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) delta *= 800;
      const factor = Math.exp(-delta * 0.0016);
      const point = toCenterPoint(event.clientX, event.clientY, viewport);
      apply(zoomAround(current, current.zoom * factor, point), false);
    };

    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", onWheel);
  }, [apply]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        onCloseRef.current();
        return;
      }
      if (event.key === "ArrowLeft" && onPreviousRef.current) {
        event.preventDefault();
        event.stopImmediatePropagation();
        onPreviousRef.current();
        return;
      }
      if (event.key === "ArrowRight" && onNextRef.current) {
        event.preventDefault();
        event.stopImmediatePropagation();
        onNextRef.current();
        return;
      }
      if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        const current = transformRef.current;
        apply(zoomAround(current, stepZoom(current.zoom, 1), { x: 0, y: 0 }), true);
        return;
      }
      if (event.key === "-" || event.key === "_") {
        event.preventDefault();
        const current = transformRef.current;
        apply(zoomAround(current, stepZoom(current.zoom, -1), { x: 0, y: 0 }), true);
        return;
      }
      if (event.key === "0") {
        event.preventDefault();
        apply(fitted, true);
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [apply]);

  const zoomBy = (direction: 1 | -1) => {
    const current = transformRef.current;
    apply(zoomAround(current, stepZoom(current.zoom, direction), { x: 0, y: 0 }), true);
  };

  const handleDoubleTap = (clientX: number, clientY: number) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const now = performance.now();
    const last = lastTapRef.current;
    if (
      last &&
      now - last.time < DOUBLE_TAP_MS &&
      Math.hypot(clientX - last.x, clientY - last.y) < 36
    ) {
      lastTapRef.current = null;
      const current = transformRef.current;
      if (current.zoom > 1.05) {
        apply(fitted, true);
      } else {
        apply(zoomAround(current, 2.5, toCenterPoint(clientX, clientY, viewport)), true);
      }
      return;
    }
    lastTapRef.current = { time: now, x: clientX, y: clientY };
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    try {
      viewport.setPointerCapture(event.pointerId);
    } catch {
      // The pointer can already be inactive if the gesture ends immediately.
    }
    const points = [...pointersRef.current.values()];

    if (points.length >= 2) {
      const [first, second] = points;
      const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
      gestureRef.current = {
        kind: "pinch",
        startDistance: Math.max(1, Math.hypot(first.x - second.x, first.y - second.y)),
        startPoint: toCenterPoint(midpoint.x, midpoint.y, viewport),
        origin: transformRef.current,
        moved: false,
      };
      lastTapRef.current = null;
      setPanning(false);
      return;
    }

    gestureRef.current = {
      kind: "pan",
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: transformRef.current,
      moved: false,
    };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const gesture = gestureRef.current;
    const viewport = viewportRef.current;
    if (!gesture || !viewport) return;

    if (gesture.kind === "pinch") {
      const points = [...pointersRef.current.values()];
      if (points.length < 2) return;
      const [first, second] = points;
      const distance = Math.hypot(first.x - second.x, first.y - second.y);
      const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
      if (Math.abs(distance - gesture.startDistance) > 4) gesture.moved = true;
      apply(
        pinchTransform(
          gesture.origin,
          gesture.origin.zoom * (distance / gesture.startDistance),
          gesture.startPoint,
          toCenterPoint(midpoint.x, midpoint.y, viewport),
        ),
        false,
      );
      return;
    }

    if (gesture.pointerId !== event.pointerId) return;
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    if (!gesture.moved && Math.hypot(dx, dy) < TAP_SLOP_PX) return;
    gesture.moved = true;
    lastTapRef.current = null;
    if (gesture.origin.zoom <= 1.001) return;
    if (!panning) setPanning(true);
    apply(
      {
        zoom: gesture.origin.zoom,
        x: gesture.origin.x + dx,
        y: gesture.origin.y + dy,
      },
      false,
    );
  };

  const endPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = gestureRef.current;
    pointersRef.current.delete(event.pointerId);
    const viewport = viewportRef.current;
    if (viewport?.hasPointerCapture(event.pointerId)) {
      try {
        viewport.releasePointerCapture(event.pointerId);
      } catch {
        // Already released.
      }
    }

    const remaining = [...pointersRef.current.entries()];
    if (remaining.length >= 2) return;
    if (remaining.length === 1) {
      const [pointerId, point] = remaining[0];
      gestureRef.current = {
        kind: "pan",
        pointerId,
        startX: point.x,
        startY: point.y,
        origin: transformRef.current,
        moved: true,
      };
      return;
    }

    gestureRef.current = null;
    setPanning(false);
    if (gesture?.kind === "pan" && !gesture.moved) {
      handleDoubleTap(event.clientX, event.clientY);
    }
  };

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      await downloadImage(url, legend, downloadName);
    } catch {
      setDownloadError("Impossible de télécharger l'image.");
    } finally {
      setDownloading(false);
    }
  };

  const zoomLabel = formatZoom(transform.zoom);
  const atMinZoom = transform.zoom <= 1.01;
  const atMaxZoom = transform.zoom >= MAX_ZOOM - 0.01;
  const cursor = panning ? "cursor-grabbing" : atMinZoom ? "cursor-zoom-in" : "cursor-grab";

  return (
    <div
      className="fixed inset-0 z-[70] flex h-[100dvh] flex-col bg-[#1f1a14]/92"
      role="dialog"
      aria-modal="true"
      aria-label="Image en plein écran"
    >
      <div className="flex justify-end px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          className={roundButtonClass}
          aria-label="Quitter"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        {onPrevious ? (
          <button
            type="button"
            onClick={onPrevious}
            className={`${roundButtonClass} absolute left-2 top-1/2 z-20 -translate-y-1/2`}
            aria-label="Image précédente"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        ) : null}
        {onNext ? (
          <button
            type="button"
            onClick={onNext}
            className={`${roundButtonClass} absolute right-2 top-1/2 z-20 -translate-y-1/2`}
            aria-label="Image suivante"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        ) : null}

        <div
          ref={viewportRef}
          className={`absolute inset-0 z-0 flex touch-none items-center justify-center overflow-hidden select-none ${
            onPrevious || onNext ? "px-14" : "px-3"
          } ${cursor}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
        >
          <img
            ref={imageRef}
            src={url}
            alt={legend.trim() || "Image d'archive"}
            draggable={false}
            onLoad={() => apply(transformRef.current, false)}
            className="h-auto max-h-full w-auto min-h-0 max-w-full min-w-0 object-contain [-webkit-touch-callout:none]"
            style={{
              transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.zoom})`,
              transition: animate ? "transform 180ms ease-out" : "none",
            }}
          />
        </div>
      </div>

      {legend.trim() ? (
        <p className="mx-auto max-h-24 w-full max-w-3xl overflow-y-auto px-4 pt-2 text-center text-sm leading-relaxed whitespace-pre-line text-[#fffef9]">
          {legend}
        </p>
      ) : null}

      <div className="flex flex-col items-center gap-2 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {downloadError ? (
          <p role="alert" className="text-center text-sm text-[#f3d2c4]">
            {downloadError}
          </p>
        ) : null}
        <div className="flex max-w-full flex-wrap items-center justify-center gap-2">
          <div
            className="flex items-center gap-1 rounded-full bg-black/30 p-1"
            role="group"
            aria-label="Zoom de l'image"
          >
            <button
              type="button"
              onClick={() => zoomBy(-1)}
              disabled={atMinZoom}
              className={roundButtonClass}
              aria-label="Dézoomer"
            >
              <Minus className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => apply(fitted, true)}
              disabled={atMinZoom}
              className="inline-flex h-12 min-w-20 items-center justify-center rounded-full bg-white/95 px-3 text-sm font-semibold text-[#3d3428] tabular-nums shadow-lg transition-colors hover:bg-white disabled:cursor-default disabled:opacity-100"
              aria-label={
                atMinZoom
                  ? `Zoom actuel ${zoomLabel}`
                  : `Zoom actuel ${zoomLabel}. Réinitialiser`
              }
            >
              {zoomLabel}
            </button>
            <button
              type="button"
              onClick={() => zoomBy(1)}
              disabled={atMaxZoom}
              className={roundButtonClass}
              aria-label="Zoomer"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={downloading}
            className="inline-flex h-12 items-center gap-1.5 rounded-full bg-white/95 px-3.5 text-sm font-medium text-[#3d3428] shadow-lg transition-colors hover:bg-white disabled:opacity-60"
            aria-label="Télécharger l'image"
          >
            <Download className="h-4 w-4" aria-hidden />
            {downloading ? "Téléchargement…" : "Télécharger"}
          </button>
        </div>
      </div>
    </div>
  );
}
