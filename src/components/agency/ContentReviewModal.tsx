"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  MessageSquare,
  Upload,
  Loader2,
  Calendar,
  Trash2,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { VersionHistoryTimeline } from "@/components/agency/VersionHistoryTimeline";
import type { SharedContentItem } from "@/lib/vouchlySync";
import type {
  AnnotationLine,
  AnnotationText,
} from "@/components/client/PreviewAnnotationCanvas";

const PreviewAnnotationCanvas = dynamic(
  () =>
    import("@/components/client/PreviewAnnotationCanvas").then(
      (mod) => mod.PreviewAnnotationCanvas
    ),
  { ssr: false }
);

export interface ReviewFeedbackNote {
  id: string;
  comment: string;
  voice_note_url?: string | null;
  voice_note_duration_sec?: number | null;
  annotation_count?: number;
  lines?: AnnotationLine[];
  texts?: AnnotationText[];
  stage_width?: number;
  stage_height?: number;
  author_name?: string;
  created_at: string;
}

interface ContentReviewModalProps {
  detail: SharedContentItem | null;
  clientName: string;
  notes: ReviewFeedbackNote[];
  reuploadingId: string | null;
  onClose: () => void;
  onReuploadRevision: (item: SharedContentItem, file: File) => Promise<void> | void;
  onDeleteContent?: (item: SharedContentItem) => Promise<void> | void;
}

const FRAME_DURATION = 1 / 30;

function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00.00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const frames = Math.floor((seconds % 1) * 30);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(
    frames
  ).padStart(2, "0")}`;
}

export function ContentReviewModal({
  detail,
  clientName,
  notes,
  reuploadingId,
  onClose,
  onReuploadRevision,
  onDeleteContent,
}: ContentReviewModalProps) {
  const [zoom, setZoom] = useState(1);
  const [showAnnotations, setShowAnnotations] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaViewportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setZoom(1);
    setShowAnnotations(true);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setConfirmDelete(false);
    setDeleting(false);
  }, [detail?.id]);

  useEffect(() => {
    const el = mediaViewportRef.current;
    if (!el || !detail?.media_url) return;

    function handleWheel(e: WheelEvent) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      setZoom((z) => Math.max(1, Math.min(3, Number((z + delta).toFixed(2)))));
    }

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [detail?.id, detail?.media_url]);

  if (!detail) return null;

  const latestWithMarks = notes.find(
    (n) => (n.lines?.length ?? 0) > 0 || (n.texts?.length ?? 0) > 0
  );
  const detailLines = latestWithMarks?.lines ?? [];
  const detailTexts = latestWithMarks?.texts ?? [];
  const hasMarks = detailLines.length > 0 || detailTexts.length > 0;

  function stepFrame(deltaFrames: number) {
    const vid = videoRef.current;
    if (!vid) return;
    vid.pause();
    setIsPlaying(false);
    const next = Math.max(
      0,
      Math.min(vid.duration || duration || 0, vid.currentTime + deltaFrames * FRAME_DURATION)
    );
    vid.currentTime = next;
    setCurrentTime(next);
  }

  function togglePlay() {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
      setIsPlaying(true);
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 dark:bg-black/80 p-3 sm:p-5 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex h-[90dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <StatusBadge status={detail.status} />
            <h2 className="truncate text-base font-semibold text-zinc-900 dark:text-zinc-50">
              {detail.title}
            </h2>
            <span className="hidden sm:inline text-xs text-zinc-500 dark:text-zinc-400">
              · {clientName}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close review"
            className="rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 2-Column Body: Left = Media + Details, Right = Client Feedback */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* Left Column (7/12) */}
          <div className="flex min-h-0 flex-col overflow-y-auto border-b lg:border-b-0 lg:border-r border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 space-y-4 lg:col-span-7">
            {/* Media Toolbar: Zoom + Doodle Toggle */}
            {detail.media_url && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-1">
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                      disabled={zoom <= 1}
                      title="Zoom out"
                      className="rounded-lg p-1.5 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[44px] text-center text-xs font-medium tabular-nums text-zinc-700 dark:text-zinc-300">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                      disabled={zoom >= 3}
                      title="Zoom in"
                      className="rounded-lg p-1.5 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                    {zoom > 1 && (
                      <button
                        type="button"
                        onClick={() => setZoom(1)}
                        title="Reset zoom"
                        className="rounded-lg p-1.5 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {hasMarks && (
                      <button
                        type="button"
                        onClick={() => setShowAnnotations((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        {showAnnotations ? (
                          <Eye className="h-3.5 w-3.5 text-amber-500" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 text-zinc-400" />
                        )}
                        <span>{showAnnotations ? "Doodles On" : "Doodles Off"}</span>
                      </button>
                    )}

                    {onDeleteContent && (
                      confirmDelete ? (
                        <div className="flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-2.5 py-1">
                          <span className="text-[11px] font-medium text-red-700 dark:text-red-300">
                            Delete?
                          </span>
                          <button
                            type="button"
                            disabled={deleting}
                            onClick={async () => {
                              setDeleting(true);
                              try {
                                await onDeleteContent(detail);
                              } finally {
                                setDeleting(false);
                              }
                            }}
                            className="rounded-lg bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-red-500 disabled:opacity-50 cursor-pointer"
                          >
                            {deleting ? "Deleting..." : "Confirm"}
                          </button>
                          <button
                            type="button"
                            disabled={deleting}
                            onClick={() => setConfirmDelete(false)}
                            className="rounded-lg px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(true)}
                          aria-label="Delete content"
                          title="Delete content"
                          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-1.5 text-zinc-500 dark:text-zinc-400 hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 transition cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Zoomable Media Viewport */}
                <div
                  ref={mediaViewportRef}
                  className="relative flex max-h-[440px] min-h-[260px] items-center justify-center overflow-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-950 p-2"
                >
                  <div
                    style={{
                      transform: `scale(${zoom})`,
                      transformOrigin: "center center",
                    }}
                    className="relative inline-block transition-transform duration-150 ease-out"
                  >
                    {detail.media_type === "video" ? (
                      <video
                        ref={videoRef}
                        src={detail.media_url}
                        poster={detail.poster_url}
                        playsInline
                        preload="metadata"
                        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                        onPlay={() => setIsPlaying(true)}
                        onPause={() => setIsPlaying(false)}
                        onClick={togglePlay}
                        className="max-h-[400px] w-auto object-contain block cursor-pointer"
                      />
                    ) : (detail.media_type as string) === "audio" ? (
                      <div className="flex w-full min-w-[280px] max-w-md flex-col items-center gap-3 p-6 text-zinc-200">
                        <audio
                          src={detail.media_url}
                          controls
                          preload="metadata"
                          className="w-full"
                        />
                      </div>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={detail.media_url}
                        alt={detail.title}
                        className="max-h-[400px] w-auto object-contain block"
                      />
                    )}

                    {hasMarks && showAnnotations && (
                      <div className="pointer-events-none absolute inset-0 z-20">
                        <PreviewAnnotationCanvas
                          activeTool={null}
                          color="#f59e0b"
                          lines={detailLines}
                          texts={detailTexts}
                          currentVideoTime={
                            detail.media_type === "video" ? currentTime : undefined
                          }
                          sourceWidth={latestWithMarks?.stage_width}
                          sourceHeight={latestWithMarks?.stage_height}
                          onLinesChange={() => {}}
                          onTextsChange={() => {}}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Frame-by-Frame Video Controls */}
                {detail.media_type === "video" && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={togglePlay}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 dark:bg-zinc-100 text-zinc-50 dark:text-zinc-950 hover:opacity-90 cursor-pointer"
                        aria-label={isPlaying ? "Pause" : "Play"}
                      >
                        {isPlaying ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => stepFrame(-1)}
                        className="inline-flex items-center gap-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        title="Previous frame (-1f)"
                      >
                        <ChevronLeft className="h-3 w-3" />
                        <span>1f</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => stepFrame(1)}
                        className="inline-flex items-center gap-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        title="Next frame (+1f)"
                      >
                        <span>1f</span>
                        <ChevronRight className="h-3 w-3" />
                      </button>
                    </div>

                    <input
                      type="range"
                      min={0}
                      max={duration || 0}
                      step={FRAME_DURATION}
                      value={currentTime}
                      onChange={(e) => {
                        const t = Number(e.target.value);
                        if (videoRef.current) {
                          videoRef.current.pause();
                          videoRef.current.currentTime = t;
                        }
                        setIsPlaying(false);
                        setCurrentTime(t);
                      }}
                      className="flex-1 min-w-[120px] accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                    />

                    <span className="text-[11px] font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                      {formatTimecode(currentTime)} / {formatTimecode(duration)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {detail.caption && (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-3.5 text-xs text-zinc-700 dark:text-zinc-200">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Post Caption
                </p>
                <p className="leading-relaxed whitespace-pre-wrap">{detail.caption}</p>
              </div>
            )}

            <VersionHistoryTimeline
              contentId={detail.id}
              currentVersionNumber={detail.version_number ?? 1}
              status={detail.status}
              createdAt={detail.created_at}
              updatedAt={detail.updated_at}
              previousFeedback={detail.previous_feedback}
            />
          </div>

          {/* Right Column (5/12): Client Feedback & Comments */}
          <div className="flex min-h-0 flex-col bg-zinc-50/70 dark:bg-zinc-950/40 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-5 py-3 shrink-0">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-800 dark:text-zinc-200">
                  Client Feedback ({notes.length})
                </h3>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
              {notes.length === 0 && !detail.last_feedback ? (
                <div className="flex h-full min-h-[160px] flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-6 text-center">
                  <MessageSquare className="h-6 w-6 text-zinc-400 dark:text-zinc-600 mb-2" />
                  <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    No client feedback yet
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-500">
                    Comments and frame doodles from {clientName} will appear here.
                  </p>
                </div>
              ) : notes.length === 0 && detail.last_feedback ? (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 text-xs space-y-1.5 shadow-xs">
                  <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                      {clientName}
                    </span>
                  </div>
                  <p className="text-zinc-700 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap">
                    {detail.last_feedback}
                  </p>
                </div>
              ) : (
                notes.map((note) => (
                  <div
                    key={note.id}
                    className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 text-xs space-y-1.5 shadow-xs"
                  >
                    <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                        {note.author_name ?? clientName}
                      </span>
                      <span>
                        {new Date(note.created_at).toLocaleString("en-US", {
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    {note.comment && (
                      <p className="text-zinc-700 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap">
                        {note.comment}
                      </p>
                    )}
                    {note.voice_note_url && (
                      <audio
                        src={note.voice_note_url}
                        controls
                        className="mt-2 h-9 w-full"
                      />
                    )}
                    {note.annotation_count && note.annotation_count > 0 ? (
                      <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                        Includes {note.annotation_count} visual mark(s) on preview
                      </p>
                    ) : null}
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-2 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-5 py-3 shrink-0">
              <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                <Calendar className="h-3.5 w-3.5" />
                <span>Planned: {detail.planned_post_date?.slice(0, 10) ?? "Unscheduled"}</span>
              </span>
              <label className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 dark:bg-zinc-50 px-4 py-1.5 text-xs font-semibold text-zinc-50 dark:text-zinc-950 hover:bg-zinc-700 dark:hover:bg-zinc-200 cursor-pointer transition">
                {reuploadingId === detail.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>Upload Revision</span>
                <input
                  type="file"
                  accept="image/*,video/*,audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void onReuploadRevision(detail, f);
                  }}
                />
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
