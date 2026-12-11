"use client";

import { useState, useEffect, useRef } from "react";
import { motion } from "motion/react";
import {
  ArrowLeft,
  Undo2,
  Send,
  Pencil,
  Eraser,
  MessageSquareText,
  Mic,
  MicOff,
  Play,
  Pause,
  Rewind,
  FastForward,
  Volume2,
  VolumeX,
} from "lucide-react";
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
  caption?: string;
  brandName?: string;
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
    voiceBlob?: Blob | null;
    voiceDurationSec?: number;
  }) => void;
}

export function ImageAnnotatorModal({
  open,
  title,
  caption,
  brandName,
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
  const [selectedColor, setSelectedColor] = useState<string>(inkColor);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showCommentInput, setShowCommentInput] = useState(false);

  const COLOR_SWATCHES = [
    { hex: "#f59e0b", label: "Yellow" },
    { hex: "#ef4444", label: "Red" },
    { hex: "#10b981", label: "Green" },
    { hex: "#3b82f6", label: "Blue" },
    { hex: "#ffffff", label: "White" },
    { hex: "#000000", label: "Black" },
  ];

  // Video editor transport state (only active when mediaType === "video")
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  function formatTime(sec: number) {
    if (!Number.isFinite(sec) || sec < 0) return "0:00";
    const mins = Math.floor(sec / 60);
    const secs = Math.floor(sec % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  }

  function togglePlay() {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }

  function seekBy(deltaSeconds: number) {
    const vid = videoRef.current;
    if (!vid) return;
    const next = Math.max(0, Math.min(vid.duration || 0, vid.currentTime + deltaSeconds));
    vid.currentTime = next;
    setCurrentTime(next);
  }

  function handleScrub(e: React.ChangeEvent<HTMLInputElement>) {
    const vid = videoRef.current;
    const next = Number(e.target.value);
    if (vid) {
      vid.currentTime = next;
    }
    setCurrentTime(next);
  }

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

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    const { blob, durationSec } = await voice.stopAndGetBlob();
    const hasVoice = Boolean(blob && blob.size > 0);
    const voiceLabel = hasVoice
      ? `Voice note (${Math.floor(durationSec / 60)}:${(durationSec % 60).toString().padStart(2, "0")})`
      : "";
    const finalComment = [voiceLabel, comment.trim()].filter(Boolean).join(" · ");
    if (!finalComment && lines.length === 0 && texts.length === 0 && !hasVoice) {
      return;
    }
    onSubmit({
      comment: finalComment,
      lines,
      texts,
      voiceBlob: blob,
      voiceDurationSec: durationSec,
    });
    setComment("");
    setLines([]);
    setTexts([]);
    voice.reset();
    onClose();
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, y: 18 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 30 }}
      className="fixed inset-0 z-50 flex h-[100dvh] flex-col bg-white text-neutral-950"
    >
      {/* Full-screen uncropped media + Konva annotation canvas */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-neutral-50">
        {/* Top-left floating Back button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="absolute top-[max(1rem,calc(env(safe-area-inset-top)+0.5rem))] left-4 z-30 flex h-10 w-10 items-center justify-center rounded-full bg-black/[0.07] text-neutral-900 backdrop-blur-md transition hover:bg-black/[0.12] cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        {/* Top-right Done button when a tool is active */}
        {activeTool && (
          <button
            type="button"
            onClick={() => setActiveTool(null)}
            className="absolute top-[max(1rem,calc(env(safe-area-inset-top)+0.5rem))] right-4 z-30 rounded-full bg-neutral-900 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-neutral-800 cursor-pointer"
          >
            Done
          </button>
        )}
        {mediaUrl ? (
          mediaType === "video" ? (
            <video
              ref={videoRef}
              src={mediaUrl}
              poster={posterUrl}
              muted={isMuted}
              loop
              playsInline
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onLoadedMetadata={(e) =>
                setDuration(e.currentTarget.duration || 0)
              }
              onTimeUpdate={(e) =>
                setCurrentTime(e.currentTarget.currentTime || 0)
              }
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
          color={selectedColor}
          lines={lines}
          texts={texts}
          onLinesChange={setLines}
          onTextsChange={setTexts}
          currentVideoTime={mediaType === "video" ? currentTime : undefined}
          onDrawStart={() => {
            const v = videoRef.current;
            if (v && !v.paused) {
              v.pause();
              setIsPlaying(false);
            }
          }}
        />

        {/* Messenger-style floating icon buttons on the right (icon backgrounds only) */}
        <div
          className={`absolute top-[calc(4rem+env(safe-area-inset-top))] right-4 z-30 flex flex-col items-center gap-2.5 transition-opacity duration-200 ${
            activeTool ? "opacity-100" : "opacity-40 hover:opacity-80"
          }`}
        >
          <button
            type="button"
            onClick={handleUndo}
            disabled={lines.length === 0 && texts.length === 0}
            aria-label="Undo"
            title="Undo"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md transition hover:bg-black/80 disabled:opacity-35 cursor-pointer"
          >
            <Undo2 className="h-4 w-4" />
          </button>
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
            onClick={() => setShowCommentInput((v) => !v)}
            aria-label="Add comment"
            title="Comment"
            className={`flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-md transition cursor-pointer ${
              showCommentInput || comment.trim()
                ? "bg-amber-400 text-zinc-950 shadow-md"
                : "bg-black/60 text-white hover:bg-black/80"
            }`}
          >
            <MessageSquareText className="h-4 w-4" />
          </button>
        </div>

        {/* Bottom-center floating Mic + Send buttons */}
        <div className="absolute bottom-[max(2rem,calc(env(safe-area-inset-bottom)+1rem))] left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-2">
          {(voice.isListening || voice.isPaused || voice.audioUrl) && (
            <div className="w-[260px] rounded-2xl bg-black/80 px-3.5 py-2 text-center text-xs text-white ring-1 ring-white/15 backdrop-blur-md">
              <p className="flex items-center justify-center gap-2 font-medium tabular-nums">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    voice.isListening
                      ? "animate-pulse bg-red-500"
                      : "bg-amber-400"
                  }`}
                />
                {voice.isListening
                  ? `Recording · ${voice.formattedDuration}`
                  : `Paused · ${voice.formattedDuration}`}
              </p>
              {!voice.isListening && voice.audioUrl && (
                <audio
                  src={voice.audioUrl}
                  controls
                  className="mt-2 h-8 w-full"
                />
              )}
            </div>
          )}
          {voice.error && (
            <p className="rounded-full bg-black/75 px-3 py-1 text-center text-[11px] text-red-400 backdrop-blur-md">
              {voice.error}
            </p>
          )}
          {/* Floating video timeline & transport controls */}
          {mediaUrl && mediaType === "video" && (
            <div className="mb-1 w-[min(310px,calc(100vw-2rem))] rounded-2xl bg-black/75 px-3.5 py-2.5 text-white shadow-xl ring-1 ring-white/15 backdrop-blur-md">
              <div className="flex items-center gap-2">
                <span className="w-8 text-right font-mono text-[10px] text-zinc-300">
                  {formatTime(currentTime)}
                </span>
                <input
                  id="video-timeline-scrubber"
                  name="video-timeline-scrubber"
                  type="range"
                  min={0}
                  max={duration || 1}
                  step={0.05}
                  value={currentTime}
                  onChange={handleScrub}
                  aria-label="Seek video timeline"
                  className="h-1 flex-1 cursor-pointer accent-amber-400"
                />
                <span className="w-8 font-mono text-[10px] text-zinc-400">
                  {formatTime(duration)}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  aria-label={isMuted ? "Unmute video" : "Mute video"}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-zinc-200 transition hover:bg-white/20 cursor-pointer"
                >
                  {isMuted ? (
                    <VolumeX className="h-3.5 w-3.5" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => seekBy(-2)}
                    aria-label="Rewind 2 seconds"
                    title="Rewind 2s"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-zinc-200 transition hover:bg-white/20 cursor-pointer"
                  >
                    <Rewind className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying ? "Pause video" : "Play video"}
                    title={isPlaying ? "Pause" : "Play"}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-400 text-zinc-950 shadow transition hover:bg-amber-300 cursor-pointer"
                  >
                    {isPlaying ? (
                      <Pause className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <Play className="h-3.5 w-3.5 translate-x-0.5 fill-current" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => seekBy(2)}
                    aria-label="Forward 2 seconds"
                    title="Forward 2s"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-zinc-200 transition hover:bg-white/20 cursor-pointer"
                  >
                    <FastForward className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="w-7" />
              </div>
            </div>
          )}

          {(activeTool === "draw" || activeTool === "text") && (
            <div className="mb-1 flex items-center gap-2 rounded-full bg-black/75 px-3 py-2 shadow-lg ring-1 ring-white/15 backdrop-blur-md">
              {COLOR_SWATCHES.map((swatch) => {
                const isSelected = selectedColor === swatch.hex;
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => setSelectedColor(swatch.hex)}
                    aria-label={`Color ${swatch.label}`}
                    title={swatch.label}
                    style={{ backgroundColor: swatch.hex }}
                    className={`h-5 w-5 rounded-full transition cursor-pointer ${
                      isSelected
                        ? "scale-125 ring-2 ring-white ring-offset-2 ring-offset-black"
                        : "ring-1 ring-white/30 hover:scale-110"
                    }`}
                  />
                );
              })}
            </div>
          )}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={voice.toggle}
              aria-label={voice.isListening ? "Pause recording" : "Record voice feedback"}
              title={voice.isListening ? "Pause recording" : "Record / Resume"}
              className={`flex h-12 w-12 items-center justify-center rounded-full shadow-lg transition cursor-pointer ${
                voice.isListening
                  ? "animate-pulse bg-red-600 text-white ring-4 ring-red-500/35"
                  : "bg-red-500 text-white hover:bg-red-600"
              }`}
            >
              {voice.isListening ? (
                <Pause className="h-5 w-5 fill-current" />
              ) : (
                <Mic className="h-5 w-5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => handleSubmit()}
              aria-label="Send feedback"
              title="Send feedback"
              className="inline-flex h-12 items-center gap-2 rounded-full border border-neutral-200 bg-white px-5 text-sm font-semibold text-neutral-900 shadow-lg transition hover:bg-neutral-100 active:scale-95 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span>Send</span>
            </button>
          </div>
        </div>
      </div>

      {/* Caption bar at bottom (matches Feed view) */}
      {(brandName || caption) && (
        <div className="mx-auto w-full max-w-md shrink-0 border-t border-black/[0.06] bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-left">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-[11px] font-bold text-white">
              {(brandName ?? "GL").slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold leading-tight text-neutral-950">
                {brandName ?? "glowlab.ph"}
              </p>
              {caption && (
                <p className="mt-0.5 line-clamp-2 text-xs text-neutral-600">
                  {caption}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bottom-sheet Comment Drawer with darkened backdrop */}
      {showCommentInput && (
        <div
          onClick={() => setShowCommentInput(false)}
          className="fixed inset-0 z-50 flex flex-col justify-end bg-black/45 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-auto w-full max-w-md rounded-t-3xl bg-white p-5 pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+0.75rem))] text-left shadow-2xl"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-neutral-300" />
            <h3 className="text-sm font-bold text-neutral-950">
              Add your comment
            </h3>
            <textarea
              rows={3}
              autoFocus
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Add your comment here..."
              className="mt-3 w-full resize-none rounded-2xl border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-400 focus:outline-none"
            />
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCommentInput(false)}
                className="rounded-full px-4 py-2 text-xs font-semibold text-neutral-600 transition hover:bg-neutral-100 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

    </motion.div>
  );
}
