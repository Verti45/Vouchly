"use client";

import { useRef, useState, useEffect } from "react";
import { Stage, Layer, Line, Text as KonvaText } from "react-konva";
import type Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";

export type AnnotationTool = "draw" | "text" | "eraser" | null;

export interface AnnotationLine {
  points: number[];
  color: string;
  tool: "draw" | "eraser";
  strokeWidth?: number;
  timestamp?: number;
  slideIndex?: number;
}

export interface AnnotationText {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  timestamp?: number;
  slideIndex?: number;
}

interface PreviewAnnotationCanvasProps {
  activeTool: AnnotationTool;
  color: string;
  lines: AnnotationLine[];
  texts: AnnotationText[];
  onLinesChange: React.Dispatch<React.SetStateAction<AnnotationLine[]>>;
  onTextsChange: React.Dispatch<React.SetStateAction<AnnotationText[]>>;
  onTextDragStateChange?: (dragging: boolean) => void;
  currentVideoTime?: number;
  onDrawStart?: () => void;
  sourceWidth?: number;
  sourceHeight?: number;
  /** Put new text where the user taps (tall scrolling pages) instead of the centre. */
  placeTextAtTap?: boolean;
}

export function PreviewAnnotationCanvas({
  activeTool,
  color,
  lines,
  texts,
  onLinesChange,
  onTextsChange,
  onTextDragStateChange,
  currentVideoTime,
  onDrawStart,
  sourceWidth,
  sourceHeight,
  placeTextAtTap,
}: PreviewAnnotationCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);
  const [size, setSize] = useState({ width: 320, height: 400 });
  const isDrawing = useRef(false);
  const [pendingTextPos, setPendingTextPos] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  // True once the current text box has been saved or dropped, so a late blur
  // from its input can't save it a second time
  const draftHandledRef = useRef(true);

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

  // iOS blanks canvases over ~16M pixels, so lower the sharpness on very tall pages
  const layerRef = useRef<Konva.Layer>(null);
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer
      .getCanvas()
      .setPixelRatio(
        Math.min(
          window.devicePixelRatio || 1,
          Math.sqrt(12_000_000 / (size.width * size.height))
        )
      );
    layer.batchDraw();
  }, [size]);

  const uniformScale =
    sourceWidth && sourceWidth > 0 && sourceHeight && sourceHeight > 0
      ? Math.min(size.width / sourceWidth, size.height / sourceHeight)
      : sourceWidth && sourceWidth > 0
      ? size.width / sourceWidth
      : 1;

  /** Pointer position in the coordinates the marks are stored in. */
  function pointerPos(e: KonvaEventObject<MouseEvent | TouchEvent>) {
    const pos = e.target.getStage()?.getPointerPosition();
    return pos ? { x: pos.x / uniformScale, y: pos.y / uniformScale } : null;
  }

  function handlePointerDown(e: KonvaEventObject<MouseEvent | TouchEvent>) {
    if (!activeTool || activeTool === "text") return;
    const pos = pointerPos(e);
    if (!pos) return;

    if (activeTool === "eraser") {
      // Remove any text label near tap point
      onTextsChange((prev) =>
        prev.filter(
          (t) => Math.hypot(t.x - pos.x, t.y - pos.y) > 28
        )
      );
    }

    onDrawStart?.();
    isDrawing.current = true;
    onLinesChange((prev) => [
      ...prev,
      {
        points: [pos.x, pos.y],
        color,
        tool: activeTool === "eraser" ? "eraser" : "draw",
        strokeWidth: activeTool === "eraser" ? 18 : 3.5,
        timestamp:
          currentVideoTime !== undefined
            ? Number(currentVideoTime.toFixed(2))
            : undefined,
      },
    ]);
  }

  function handleStageClick(e: KonvaEventObject<MouseEvent | TouchEvent>) {
    if (activeTool !== "text") return;
    // On touch screens the tap arrives before the open input blurs, so a tap
    // while typing saves what was typed instead of replacing it with a new box
    if (pendingTextPos) {
      commitText();
      return;
    }
    onDrawStart?.();
    draftHandledRef.current = false;
    setEditingTextId(null);
    const tap = placeTextAtTap ? pointerPos(e) : null;
    setPendingTextPos(
      tap ?? {
        x: Math.max(16, Math.round(size.width / 2 - 40)),
        y: Math.round(size.height * 0.42),
      }
    );
    setDraftText("");
  }

  function startEditingText(item: AnnotationText) {
    onDrawStart?.();
    draftHandledRef.current = false;
    setEditingTextId(item.id);
    setPendingTextPos({ x: item.x, y: item.y });
    setDraftText(item.text);
  }

  function handlePointerMove(e: KonvaEventObject<MouseEvent | TouchEvent>) {
    if (!isDrawing.current || !activeTool || activeTool === "text") return;
    const pos = pointerPos(e);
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
    if (draftHandledRef.current) return;
    draftHandledRef.current = true;
    const trimmed = draftText.trim();
    if (editingTextId) {
      if (trimmed) {
        onTextsChange((prev) =>
          prev.map((t) =>
            t.id === editingTextId ? { ...t, text: trimmed } : t
          )
        );
      } else {
        onTextsChange((prev) => prev.filter((t) => t.id !== editingTextId));
      }
    } else if (pendingTextPos && trimmed) {
      onTextsChange((prev) => [
        ...prev,
        {
          id: `txt-${Date.now()}`,
          x: pendingTextPos.x,
          y: pendingTextPos.y,
          text: trimmed,
          color,
          timestamp:
            currentVideoTime !== undefined
              ? Number(currentVideoTime.toFixed(2))
              : undefined,
        },
      ]);
    }
    setEditingTextId(null);
    setPendingTextPos(null);
    setDraftText("");
  }

  const interactive = activeTool !== null;
  const visibleLines =
    currentVideoTime === undefined
      ? lines
      : lines.filter(
          (l) =>
            l.timestamp === undefined ||
            (currentVideoTime >= l.timestamp - 0.08 &&
              currentVideoTime <= l.timestamp + 1.0)
        );
  const visibleTexts =
    currentVideoTime === undefined
      ? texts
      : texts.filter(
          (t) =>
            t.timestamp === undefined ||
            (currentVideoTime >= t.timestamp - 0.08 &&
              currentVideoTime <= t.timestamp + 1.0)
        );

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
          ref={layerRef}
          scaleX={uniformScale}
          scaleY={uniformScale}
        >
          {visibleLines.map((line, idx) => (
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
          {visibleTexts.map((item) => (
            <KonvaText
              key={item.id}
              x={item.x}
              y={item.y}
              text={item.text}
              fill={item.color}
              fontSize={16}
              fontStyle="bold"
              visible={item.id !== editingTextId}
              draggable={activeTool !== "eraser"}
              onClick={(e) => {
                if (activeTool === "eraser") return;
                e.cancelBubble = true;
                startEditingText(item);
              }}
              onTap={(e) => {
                if (activeTool === "eraser") return;
                e.cancelBubble = true;
                startEditingText(item);
              }}
              onMouseDown={(e) => {
                if (activeTool !== "eraser") {
                  e.cancelBubble = true;
                }
              }}
              onTouchStart={(e) => {
                if (activeTool !== "eraser") {
                  e.cancelBubble = true;
                }
              }}
              onDragEnd={(e) => {
                const newX = e.target.x();
                const newY = e.target.y();
                onTextsChange(
                  texts.map((t) =>
                    t.id === item.id ? { ...t, x: newX, y: newY } : t
                  )
                );
              }}
            />
          ))}
        </Layer>
      </Stage>

      {/* Drag handles for placed text when no tool is active (so text is always draggable without blocking card swipe) */}
      {!interactive &&
        visibleTexts.map((item) => {
          const sx = sourceWidth && sourceWidth > 0 ? size.width / sourceWidth : 1;
          const sy = sourceHeight && sourceHeight > 0 ? size.height / sourceHeight : 1;
          return (
            <div
              key={`drag-${item.id}`}
              style={{
                left: item.x * sx,
                top: item.y * sy,
                minWidth: Math.max(48, item.text.length * 9.5),
                height: 24,
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
              }}
              onTouchStart={(e) => {
                e.stopPropagation();
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.nativeEvent.stopImmediatePropagation();
                e.preventDefault();
                onTextDragStateChange?.(true);
                e.currentTarget.setPointerCapture?.(e.pointerId);
                const startX = e.clientX;
                const startY = e.clientY;
                const origX = item.x;
                const origY = item.y;
                let moved = false;
                const onMove = (ev: PointerEvent) => {
                  ev.stopPropagation();
                  const dx = (ev.clientX - startX) / sx;
                  const dy = (ev.clientY - startY) / sy;
                  if (Math.hypot(dx, dy) > 4) moved = true;
                  if (!moved) return;
                  onTextsChange(
                    texts.map((t) =>
                      t.id === item.id ? { ...t, x: origX + dx, y: origY + dy } : t
                    )
                  );
                };
                const onUp = () => {
                  onTextDragStateChange?.(false);
                  window.removeEventListener("pointermove", onMove);
                  window.removeEventListener("pointerup", onUp);
                  window.removeEventListener("pointercancel", onUp);
                  if (!moved) {
                    startEditingText(item);
                  }
                };
                window.addEventListener("pointermove", onMove);
                window.addEventListener("pointerup", onUp);
                window.addEventListener("pointercancel", onUp);
              }}
              className="pointer-events-auto absolute z-20 cursor-grab touch-none active:cursor-grabbing"
            />
          );
        })}

      {pendingTextPos && (() => {
        const lastSpaceIdx = draftText.lastIndexOf(" ");
        const completedPrefix =
          lastSpaceIdx >= 0 ? draftText.slice(0, lastSpaceIdx + 1) : "";
        const activeWord =
          lastSpaceIdx >= 0 ? draftText.slice(lastSpaceIdx + 1) : draftText;
        return (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={
              placeTextAtTap
                ? {
                    left: Math.max(
                      0,
                      Math.min(pendingTextPos.x * uniformScale, size.width - 130)
                    ),
                    top: pendingTextPos.y * uniformScale,
                  }
                : {
                    left: "50%",
                    top: "42%",
                    transform: "translate(-50%, -50%)",
                  }
            }
            className="absolute z-20"
          >
            <div className="relative inline-grid min-w-[120px] max-w-[260px] items-center">
              {/* Styled mirror showing completed words plain + only the active word underlined */}
              <span
                aria-hidden="true"
                style={{ color }}
                className="pointer-events-none col-start-1 row-start-1 whitespace-pre text-base font-bold"
              >
                {draftText.length === 0 ? (
                  <span className="opacity-45">Type...</span>
                ) : (
                  <>
                    <span>{completedPrefix}</span>
                    {activeWord && (
                      <span className="underline decoration-2 underline-offset-4">
                        {activeWord}
                      </span>
                    )}
                  </>
                )}
              </span>
              <input
                ref={textInputRef}
                id="inline-annotation-text"
                name="inline-annotation-text"
                type="text"
                spellCheck={false}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitText();
                  } else if (e.key === "Escape") {
                    draftHandledRef.current = true;
                    setPendingTextPos(null);
                  }
                }}
                onBlur={commitText}
                style={{ caretColor: color }}
                className="col-start-1 row-start-1 w-full border-0 bg-transparent p-0 text-base font-bold text-transparent focus:outline-none"
              />
            </div>
          </div>
        );
      })()}
    </div>
  );
}
