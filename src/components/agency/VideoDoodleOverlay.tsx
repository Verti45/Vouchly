"use client";

import { useRef, useState } from "react";
import type { NormalizedPoint, NormalizedStroke } from "@/types/videoAnnotation";

interface VideoDoodleOverlayProps {
  isDrawingEnabled: boolean;
  strokesToRender: NormalizedStroke[];
  activeColor: string;
  activeWidth: number;
  onStartDrawing: () => void;
  onCommitStroke: (stroke: NormalizedStroke) => void;
}

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function toSvgPath(points: NormalizedPoint[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x.toFixed(4)} ${p.y.toFixed(4)} L ${(p.x + 0.0001).toFixed(4)} ${(p.y + 0.0001).toFixed(4)}`;
  }
  return points
    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(4)} ${p.y.toFixed(4)}`)
    .join(" ");
}

export function VideoDoodleOverlay({
  isDrawingEnabled,
  strokesToRender,
  activeColor,
  activeWidth,
  onStartDrawing,
  onCommitStroke,
}: VideoDoodleOverlayProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [livePoints, setLivePoints] = useState<NormalizedPoint[] | null>(null);
  const activePointerId = useRef<number | null>(null);

  function getNormalizedPoint(e: React.PointerEvent<SVGSVGElement>): NormalizedPoint | null {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: clamp01((e.clientX - rect.left) / rect.width),
      y: clamp01((e.clientY - rect.top) / rect.height),
    };
  }

  function handlePointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (!isDrawingEnabled) return;
    e.preventDefault();
    e.stopPropagation();
    const pt = getNormalizedPoint(e);
    if (!pt) return;

    activePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    onStartDrawing();
    setLivePoints([pt]);
  }

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!isDrawingEnabled || activePointerId.current !== e.pointerId) return;
    const pt = getNormalizedPoint(e);
    if (!pt) return;
    setLivePoints((prev) => (prev ? [...prev, pt] : [pt]));
  }

  function finishStroke(e: React.PointerEvent<SVGSVGElement>) {
    if (activePointerId.current !== e.pointerId) return;
    activePointerId.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}

    if (livePoints && livePoints.length >= 2) {
      const first = livePoints[0];
      const maxDist = livePoints.reduce((acc, p) => {
        const d = Math.hypot(p.x - first.x, p.y - first.y);
        return Math.max(acc, d);
      }, 0);
      // Ignore accidental taps without meaningful movement
      if (maxDist >= 0.004) {
        onCommitStroke({
          id: `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          points: livePoints,
          color: activeColor,
          width: activeWidth,
        });
      }
    }
    setLivePoints(null);
  }

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishStroke}
      onPointerCancel={finishStroke}
      className={`absolute inset-0 z-20 h-full w-full touch-none ${
        isDrawingEnabled ? "cursor-crosshair" : "pointer-events-none"
      }`}
    >
      {strokesToRender.map((stroke) => (
        <path
          key={stroke.id}
          d={toSvgPath(stroke.points)}
          fill="none"
          stroke={stroke.color}
          strokeWidth={stroke.strokeWidth ?? stroke.width ?? 3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {livePoints && livePoints.length > 0 && (
        <path
          d={toSvgPath(livePoints)}
          fill="none"
          stroke={activeColor}
          strokeWidth={activeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}
