"use client";

import { useRef, useState } from "react";
import {
  isAnnotationVisibleAtTime,
  type NormalizedPoint,
  type NormalizedStroke,
  type VideoAnnotation,
} from "@/types/videoAnnotation";

interface VideoDrawingOverlayProps {
  isDrawActive: boolean;
  isEraserActive?: boolean;
  color: string;
  strokeWidth: number;
  currentTime: number;
  isPaused: boolean;
  draftStrokes: NormalizedStroke[];
  savedAnnotations: VideoAnnotation[];
  selectedAnnotationId: string | null;
  onAutoPauseAndLock: () => void;
  onAddDraftStroke: (stroke: NormalizedStroke) => void;
  onEraseAtPoint?: (pt: NormalizedPoint) => void;
}

const MIN_MOVE_DIST = 0.004;

function pointsToSvgPath(points: NormalizedPoint[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x} ${p.y} L ${p.x + 0.0001} ${p.y + 0.0001}`;
  }
  return points
    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(4)} ${p.y.toFixed(4)}`)
    .join(" ");
}

export function VideoDrawingOverlay({
  isDrawActive,
  isEraserActive = false,
  color,
  strokeWidth,
  currentTime,
  isPaused,
  draftStrokes,
  savedAnnotations,
  selectedAnnotationId,
  onAutoPauseAndLock,
  onAddDraftStroke,
  onEraseAtPoint,
}: VideoDrawingOverlayProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const [liveStroke, setLiveStroke] = useState<NormalizedStroke | null>(null);
  const liveStrokeRef = useRef<NormalizedStroke | null>(null);
  const movedEnoughRef = useRef(false);
  const isErasingRef = useRef(false);

  function toNormalizedPoint(clientX: number, clientY: number): NormalizedPoint | null {
    const el = overlayRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDrawActive && !isEraserActive) return;
    e.stopPropagation();
    const pt = toNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;

    e.currentTarget.setPointerCapture(e.pointerId);

    if (isEraserActive) {
      isErasingRef.current = true;
      onEraseAtPoint?.(pt);
      return;
    }

    onAutoPauseAndLock();

    const newStroke: NormalizedStroke = {
      id: `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      points: [pt],
      color,
      strokeWidth,
    };
    movedEnoughRef.current = false;
    liveStrokeRef.current = newStroke;
    setLiveStroke(newStroke);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (isErasingRef.current) {
      e.stopPropagation();
      const pt = toNormalizedPoint(e.clientX, e.clientY);
      if (pt) onEraseAtPoint?.(pt);
      return;
    }
    if (!liveStrokeRef.current) return;
    e.stopPropagation();
    const pt = toNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;

    const current = liveStrokeRef.current;
    const last = current.points[current.points.length - 1];
    const dist = Math.hypot(pt.x - last.x, pt.y - last.y);
    if (dist < 0.0015) return;

    if (dist >= MIN_MOVE_DIST || current.points.length >= 2) {
      movedEnoughRef.current = true;
    }

    const updated: NormalizedStroke = {
      ...current,
      points: [...current.points, pt],
    };
    liveStrokeRef.current = updated;
    setLiveStroke(updated);
  }

  function finishStroke(e?: React.PointerEvent<HTMLDivElement>) {
    if (e) e.stopPropagation();
    isErasingRef.current = false;
    const finished = liveStrokeRef.current;
    liveStrokeRef.current = null;
    setLiveStroke(null);

    // Discard accidental taps without movement
    if (finished && movedEnoughRef.current && finished.points.length >= 2) {
      onAddDraftStroke(finished);
    }
    movedEnoughRef.current = false;
  }

  return (
    <div
      ref={overlayRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishStroke}
      onPointerCancel={finishStroke}
      className={`absolute inset-0 z-10 ${
        isDrawActive || isEraserActive
          ? "pointer-events-auto cursor-crosshair touch-none"
          : "pointer-events-none"
      }`}
    >
      <svg
        viewBox="0 0 1 1"
        preserveAspectRatio="none"
        className="h-full w-full overflow-visible"
      >
        {/* Saved timestamped annotations with 3-second playback window & fade */}
        {savedAnnotations.map((annotation) => {
          const visible =
            (isPaused && selectedAnnotationId === annotation.id) ||
            isAnnotationVisibleAtTime(annotation, currentTime);
          const isHighlighted = selectedAnnotationId === annotation.id;
          return (
            <g
              key={annotation.id}
              style={{
                opacity: visible ? 1 : 0,
                transition: "opacity 240ms ease-out",
              }}
            >
              {annotation.strokes.map((stroke) => (
                <path
                  key={stroke.id}
                  d={pointsToSvgPath(stroke.points)}
                  fill="none"
                  stroke={stroke.color}
                  strokeWidth={
                    isHighlighted
                      ? (stroke.strokeWidth ?? 4.5) + 1
                      : (stroke.strokeWidth ?? 4.5)
                  }
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>
          );
        })}

        {/* Active paused session draft strokes (never auto-hidden while sketching/commenting) */}
        {draftStrokes.map((stroke) => (
          <path
            key={stroke.id}
            d={pointsToSvgPath(stroke.points)}
            fill="none"
            stroke={stroke.color}
            strokeWidth={stroke.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}

        {/* Currently active pointer stroke */}
        {liveStroke && (
          <path
            d={pointsToSvgPath(liveStroke.points)}
            fill="none"
            stroke={liveStroke.color}
            strokeWidth={liveStroke.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
    </div>
  );
}
