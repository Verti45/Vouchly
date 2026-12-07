"use client";

import { useRef, useState, useEffect } from "react";
import { Stage, Layer, Line, Text as KonvaText } from "react-konva";
import type { KonvaEventObject } from "konva/lib/Node";

export type AnnotationTool = "draw" | "text" | "eraser" | null;

export interface AnnotationLine {
  points: number[];
  color: string;
  tool: "draw" | "eraser";
  strokeWidth?: number;
}

export interface AnnotationText {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
}

interface PreviewAnnotationCanvasProps {
  activeTool: AnnotationTool;
  color: string;
  lines: AnnotationLine[];
  texts: AnnotationText[];
  onLinesChange: React.Dispatch<React.SetStateAction<AnnotationLine[]>>;
  onTextsChange: React.Dispatch<React.SetStateAction<AnnotationText[]>>;
  sourceWidth?: number;
  sourceHeight?: number;
}

export function PreviewAnnotationCanvas({
  activeTool,
  color,
  lines,
  texts,
  onLinesChange,
  onTextsChange,
  sourceWidth,
  sourceHeight,
}: PreviewAnnotationCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);
  const [size, setSize] = useState({ width: 320, height: 400 });
  const isDrawing = useRef(false);
  const [pendingTextPos, setPendingTextPos] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [draftText, setDraftText] = useState("");

  useEffect(() => {
    if (!pendingTextPos) return;
    const id = requestAnimationFrame(() => {
      textInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [pendingTextPos]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      setSize({
        width: Math.max(1, Math.round(el.clientWidth)),
        height: Math.max(1, Math.round(el.clientHeight)),
      });
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function handlePointerDown(e: KonvaEventObject<MouseEvent | TouchEvent>) {
    if (!activeTool || activeTool === "text") return;
    const pos = e.target.getStage()?.getPointerPosition();
    if (!pos) return;

    if (activeTool === "eraser") {
      // Remove any text label near tap point
      onTextsChange((prev) =>
        prev.filter(
          (t) => Math.hypot(t.x - pos.x, t.y - pos.y) > 28
        )
      );
    }

    isDrawing.current = true;
    onLinesChange((prev) => [
      ...prev,
      {
        points: [pos.x, pos.y],
        color,
        tool: activeTool === "eraser" ? "eraser" : "draw",
        strokeWidth: activeTool === "eraser" ? 18 : 3.5,
      },
    ]);
  }

  function handleStageClick(e: KonvaEventObject<MouseEvent | TouchEvent>) {
    if (activeTool !== "text") return;
    const pos = e.target.getStage()?.getPointerPosition();
    if (!pos) return;
    setPendingTextPos({ x: pos.x, y: pos.y });
    setDraftText("");
  }

  function handlePointerMove(e: KonvaEventObject<MouseEvent | TouchEvent>) {
    if (!isDrawing.current || !activeTool || activeTool === "text") return;
    const pos = e.target.getStage()?.getPointerPosition();
    if (!pos) return;
    onLinesChange((prev) => {
      const last = prev[prev.length - 1];
      if (!last) return prev;
      return [
        ...prev.slice(0, -1),
        { ...last, points: [...last.points, pos.x, pos.y] },
      ];
    });
  }

  function handlePointerUp() {
    isDrawing.current = false;
  }

  function commitText() {
    if (pendingTextPos && draftText.trim()) {
      onTextsChange((prev) => [
        ...prev,
        {
          id: `txt-${Date.now()}`,
          x: pendingTextPos.x,
          y: pendingTextPos.y,
          text: draftText.trim(),
          color,
        },
      ]);
    }
    setPendingTextPos(null);
    setDraftText("");
  }

  const interactive = activeTool !== null;

  return (
    <div
      ref={containerRef}
      className={`absolute inset-0 z-10 ${
        interactive ? "pointer-events-auto" : "pointer-events-none"
      }`}
    >
      <Stage
        width={size.width}
        height={size.height}
        onMouseDown={handlePointerDown}
        onMouseMove={handlePointerMove}
        onMouseUp={handlePointerUp}
        onTouchStart={handlePointerDown}
        onTouchMove={handlePointerMove}
        onTouchEnd={handlePointerUp}
        onClick={handleStageClick}
        onTap={handleStageClick}
        className={
          activeTool === "text"
            ? "cursor-text touch-none"
            : interactive
            ? "cursor-crosshair touch-none"
            : ""
        }
      >
        <Layer
          scaleX={sourceWidth && sourceWidth > 0 ? size.width / sourceWidth : 1}
          scaleY={sourceHeight && sourceHeight > 0 ? size.height / sourceHeight : 1}
        >
          {lines.map((line, idx) => (
            <Line
              key={idx}
              points={line.points}
              stroke={line.tool === "eraser" ? "#000000" : line.color}
              strokeWidth={line.strokeWidth ?? 3.5}
              tension={0.5}
              lineCap="round"
              lineJoin="round"
              globalCompositeOperation={
                line.tool === "eraser" ? "destination-out" : "source-over"
              }
            />
          ))}
          {texts.map((item) => (
            <KonvaText
              key={item.id}
              x={item.x}
              y={item.y}
              text={item.text}
              fill={item.color}
              fontSize={16}
              fontStyle="bold"
              shadowColor="#000000"
              shadowBlur={6}
              shadowOpacity={0.85}
            />
          ))}
        </Layer>
      </Stage>

      {pendingTextPos && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          style={{
            left: Math.min(pendingTextPos.x, Math.max(12, size.width - 180)),
            top: Math.min(pendingTextPos.y, Math.max(12, size.height - 44)),
          }}
          className="absolute z-20 flex items-center gap-1 rounded-lg border border-amber-400/70 bg-zinc-950/95 px-2.5 py-1.5 shadow-xl"
        >
          <input
            ref={textInputRef}
            id="inline-annotation-text"
            name="inline-annotation-text"
            type="text"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitText();
              } else if (e.key === "Escape") {
                setPendingTextPos(null);
              }
            }}
            onBlur={commitText}
            placeholder="Type note..."
            className="w-32 bg-transparent text-xs font-semibold text-zinc-50 placeholder:text-zinc-500 focus:outline-none"
          />
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              commitText();
            }}
            className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-zinc-950 hover:bg-amber-300"
          >
            OK
          </button>
        </div>
      )}
    </div>
  );
}
