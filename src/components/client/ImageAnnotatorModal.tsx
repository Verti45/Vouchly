"use client";

import { useState, useEffect } from "react";
import { X, Undo2, Send, Pencil, Eraser, Mic, MicOff } from "lucide-react";
import {
  PreviewAnnotationCanvas,
  type AnnotationLine,
  type AnnotationText,
  type AnnotationTool,
} from "@/components/client/PreviewAnnotationCanvas";
import { useVoiceDictation } from "@/hooks/useVoiceDictation";

export type { AnnotationLine, AnnotationText };

interface ImageAnnotatorModalProps {
  open: boolean;
  title: string;
  mediaUrl?: string;
  mediaType?: "image" | "video";
  posterUrl?: string;
  inkColor?: string;
  initialComment?: string;
  initialLines?: AnnotationLine[];
  initialTexts?: AnnotationText[];
  onClose: () => void;
  onSubmit: (payload: {
    comment: string;
    lines: AnnotationLine[];
    texts: AnnotationText[];
  }) => void;
}

export function ImageAnnotatorModal({
  open,
  title,
  mediaUrl,
  mediaType = "image",
  posterUrl,
  inkColor = "#f59e0b",
  initialComment = "",
  initialLines = [],
  initialTexts = [],
  onClose,
  onSubmit,
}: ImageAnnotatorModalProps) {
  const [lines, setLines] = useState<AnnotationLine[]>(initialLines);
  const [texts, setTexts] = useState<AnnotationText[]>(initialTexts);
  const [comment, setComment] = useState(initialComment);
  const [activeTool, setActiveTool] = useState<AnnotationTool>("draw");

  const voice = useVoiceDictation((spoken) => {
    setComment((prev) => {
      if (!prev) return spoken;
      return spoken.startsWith(prev) ? spoken : `${prev} ${spoken}`.trim();
    });
  });

  useEffect(() => {
    if (open) {
      setLines(initialLines);
      setTexts(initialTexts);
      setComment(initialComment);
      setActiveTool("draw");
    } else {
      voice.stop();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  function handleUndo() {
    if (texts.length > 0 && (lines.length === 0 || activeTool === "text")) {
      setTexts((prev) => prev.slice(0, -1));
    } else {
      setLines((prev) => prev.slice(0, -1));
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    voice.stop();
    const finalComment = comment.trim();
    if (!finalComment && lines.length === 0 && texts.length === 0) return;
    onSubmit({ comment: finalComment, lines, texts });
    setComment("");
    setLines([]);
    setTexts([]);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex h-[100dvh] flex-col bg-zinc-950 text-zinc-50">
      {/* Top bar */}
      <header className="flex shrink-0 items-center justify-between border-b border-zinc-800/80 bg-zinc-950/95 px-4 py-3">
        <div className="min-w-0 pr-3">
          <h2 className="text-sm font-semibold text-zinc-50">
            Annotate &amp; Request Changes
          </h2>
          <p className="truncate text-xs text-zinc-400">{title}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      {/* Full-screen uncropped media + Konva annotation canvas */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black">
        {mediaUrl ? (
          mediaType === "video" ? (
            <video
              src={mediaUrl}
              poster={posterUrl}
              muted
              loop
              playsInline
              autoPlay
              className="pointer-events-none max-h-full max-w-full object-contain"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={mediaUrl}
              alt={title}
              draggable={false}
              className="pointer-events-none max-h-full max-w-full select-none object-contain"
            />
          )
        ) : (
          <div className="pointer-events-none flex h-full items-center justify-center p-6 text-center">
            <p className="text-xs text-zinc-600">
              {activeTool === "text"
                ? "Tap anywhere on the canvas to place text"
                : activeTool === "eraser"
                ? "Drag to erase doodles or tap text to remove"
                : "Doodle directly on the canvas"}
            </p>
          </div>
        )}

        <PreviewAnnotationCanvas
          activeTool={activeTool}
          color={inkColor}
          lines={lines}
          texts={texts}
          onLinesChange={setLines}
          onTextsChange={setTexts}
        />

        {/* Messenger-style floating icon buttons on the right (icon backgrounds only) */}
        <div
          className={`absolute top-4 right-4 z-30 flex flex-col items-center gap-2.5 transition-opacity duration-200 ${
            activeTool ? "opacity-100" : "opacity-40 hover:opacity-80"
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveTool("draw")}
            aria-label="Draw tool"
            title="Draw"
            className={`flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-md transition ${
              activeTool === "draw"
                ? "bg-amber-400 text-zinc-950 shadow-md"
                : "bg-black/60 text-white hover:bg-black/80"
            }`}
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveTool("text")}
            aria-label="Text tool"
            title="Add text"
            className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold tracking-tight backdrop-blur-md transition ${
              activeTool === "text"
                ? "bg-amber-400 text-zinc-950 shadow-md"
                : "bg-black/60 text-white hover:bg-black/80"
            }`}
          >
            Aa
          </button>
          <button
            type="button"
            onClick={() => setActiveTool("eraser")}
            aria-label="Eraser tool"
            title="Eraser"
            className={`flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-md transition ${
              activeTool === "eraser"
                ? "bg-amber-400 text-zinc-950 shadow-md"
                : "bg-black/60 text-white hover:bg-black/80"
            }`}
          >
            <Eraser className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={lines.length === 0 && texts.length === 0}
            aria-label="Undo"
            title="Undo"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md transition hover:bg-black/80 disabled:opacity-35"
          >
            <Undo2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bottom feedback & submit bar */}
      <form
        onSubmit={handleSubmit}
        className="mx-auto w-full max-w-xl shrink-0 space-y-2.5 border-t border-zinc-800/80 bg-zinc-950 px-4 py-3"
      >
        <div className="relative">
          <textarea
            id="revision-feedback-comment"
            name="revision-feedback-comment"
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Speak with the mic or type the changes you'd like..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 pr-12 pl-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={voice.toggle}
            aria-label={voice.isListening ? "Stop voice input" : "Start voice input"}
            className={`absolute right-2.5 bottom-2.5 flex h-8 w-8 items-center justify-center rounded-full transition ${
              voice.isListening
                ? "animate-pulse bg-red-500 text-white"
                : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
            }`}
          >
            {voice.isListening ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>
        </div>
        {voice.error && (
          <p className="text-[11px] text-red-400">{voice.error}</p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800"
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
  );
}
