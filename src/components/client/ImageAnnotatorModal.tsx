"use client";

import { useState, useRef } from "react";
import { Stage, Layer, Line } from "react-konva";
import type { KonvaEventObject } from "konva/lib/Node";
import { X, Undo2, Send } from "lucide-react";

export interface AnnotationLine {
  points: number[];
  color: string;
}

interface ImageAnnotatorModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  onSubmit: (payload: { comment: string; lines: AnnotationLine[] }) => void;
}

export function ImageAnnotatorModal({
  open,
  title,
  onClose,
  onSubmit,
}: ImageAnnotatorModalProps) {
  const [lines, setLines] = useState<AnnotationLine[]>([]);
  const [comment, setComment] = useState("");
  const isDrawing = useRef(false);

  if (!open) return null;

  function handlePointerDown(e: KonvaEventObject<MouseEvent | TouchEvent>) {
    isDrawing.current = true;
    const pos = e.target.getStage()?.getPointerPosition();
    if (!pos) return;
    setLines((prev) => [...prev, { points: [pos.x, pos.y], color: "#f59e0b" }]);
  }

  function handlePointerMove(e: KonvaEventObject<MouseEvent | TouchEvent>) {
    if (!isDrawing.current) return;
    const pos = e.target.getStage()?.getPointerPosition();
    if (!pos) return;
    setLines((prev) => {
      const last = prev[prev.length - 1];
      if (!last) return prev;
      const updated = { ...last, points: [...last.points, pos.x, pos.y] };
      return [...prev.slice(0, -1), updated];
    });
  }

  function handlePointerUp() {
    isDrawing.current = false;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!comment.trim() && lines.length === 0) return;
    onSubmit({ comment: comment.trim(), lines });
    setComment("");
    setLines([]);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-50">
              Annotate &amp; Request Changes
            </h2>
            <p className="text-xs text-zinc-400">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Draw on the canvas to mark areas needing changes</span>
            <button
              type="button"
              onClick={() => setLines((prev) => prev.slice(0, -1))}
              disabled={lines.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-40"
            >
              <Undo2 className="h-3 w-3" />
              <span>Undo</span>
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
            <Stage
              width={360}
              height={220}
              onMouseDown={handlePointerDown}
              onMouseMove={handlePointerMove}
              onMouseUp={handlePointerUp}
              onTouchStart={handlePointerDown}
              onTouchMove={handlePointerMove}
              onTouchEnd={handlePointerUp}
              className="mx-auto cursor-crosshair touch-none"
            >
              <Layer>
                {lines.map((line, idx) => (
                  <Line
                    key={idx}
                    points={line.points}
                    stroke={line.color}
                    strokeWidth={3}
                    tension={0.5}
                    lineCap="round"
                    lineJoin="round"
                  />
                ))}
              </Layer>
            </Stage>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <textarea
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Describe the changes you'd like..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-400"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Submit Feedback</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
