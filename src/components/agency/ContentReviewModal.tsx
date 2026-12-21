"use client";

import { formatPostDateTime } from "@/lib/utils";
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
  Send,
  Volume2,
  VolumeX,
  Link2,
  Check,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { VideoDoodleOverlay } from "@/components/agency/VideoDoodleOverlay";
import {
  formatVideoTimestamp,
  isAnnotationVisibleAtTime,
  VIDEO_ANNOTATION_SEEK_TOLERANCE,
  VIDEO_ANNOTATION_WINDOW_SECONDS,
  type NormalizedStroke,
  type TimestampedVideoAnnotation,
} from "@/types/videoAnnotation";
import type { SharedContentItem } from "@/lib/vouchlySync";
import { createClient } from "@/lib/supabase/client";
import type {
  AnnotationLine,
  AnnotationText,
} from "@/components/client/PreviewAnnotationCanvas";
import {
  requestWebsiteCapture,
  useWebsiteCapture,
} from "@/components/client/WebsiteCapture";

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
  timestamp_seconds?: number | null;
  annotation_data?: {
    timestamp_seconds?: number | null;
    slide_index?: number | null;
    shapes?: Array<{ timestamp?: number | null }>;
    video_annotations?: TimestampedVideoAnnotation[];
  } | null;
  author_name?: string;
  created_at: string;
}

interface TeamComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

interface TeamCommentRow {
  id: string;
  author_name: string;
  body: string;
  created_at: string;
}

function toTeamComment(row: TeamCommentRow): TeamComment {
  return {
    id: row.id,
    author: row.author_name,
    text: row.body,
    createdAt: row.created_at,
  };
}

interface ContentReviewModalProps {
  detail: SharedContentItem | null;
  clientName: string;
  agencyAuthorName?: string;
  notes: ReviewFeedbackNote[];
  reuploadingId: string | null;
  onClose: () => void;
  onReuploadRevision: (
    item: SharedContentItem,
    file: File,
    replaceSlideIndex?: number
  ) => Promise<void> | void;
}

/** The saved capture with the client's marks, scrolling together. */
function WebsiteReview({
  postId,
  url,
  title,
  lines,
  texts,
  sourceWidth,
  sourceHeight,
}: {
  postId: string;
  url: string;
  title: string;
  lines: AnnotationLine[];
  texts: AnnotationText[];
  sourceWidth?: number;
  sourceHeight?: number;
}) {
  const { imageUrl } = useWebsiteCapture(postId, true);

  const [failed, setFailed] = useState(false);

  // Captures posts that don't have one yet, and retries failed ones
  useEffect(() => {
    void requestWebsiteCapture(postId, url).then((image) => setFailed(!image));
  }, [postId, url]);

  if (!imageUrl) {
    return (
      <div className="flex h-[440px] w-full flex-col items-center justify-center gap-3 text-zinc-300">
        <p className="text-xs">
          {failed
            ? "Couldn't capture this site. Close and reopen to retry."
            : "Preparing preview..."}
        </p>
      </div>
    );
  }

  return (
    <div className="h-[440px] w-full overflow-y-auto">
      <div className="relative mx-auto w-full max-w-[390px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imageUrl} alt={title} className="block h-auto w-full" />
        {(lines.length > 0 || texts.length > 0) && (
          <div className="pointer-events-none absolute inset-0 z-20">
            <PreviewAnnotationCanvas
              activeTool={null}
              color="#f59e0b"
              lines={lines}
              texts={texts}
              sourceWidth={sourceWidth}
              sourceHeight={sourceHeight}
              onLinesChange={() => {}}
              onTextsChange={() => {}}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function getNoteTimestamp(note: ReviewFeedbackNote): number | null {
  const ts =
    note.timestamp_seconds ??
    note.annotation_data?.timestamp_seconds ??
    note.lines?.find((l) => typeof l.timestamp === "number")?.timestamp ??
    note.texts?.find((t) => typeof t.timestamp === "number")?.timestamp ??
    note.annotation_data?.shapes?.find((s) => typeof s.timestamp === "number")?.timestamp;
  return typeof ts === "number" && Number.isFinite(ts) && ts >= 0 ? ts : null;
}

function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00.0";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
}

export function ContentReviewModal({
  detail,
  clientName,
  agencyAuthorName = "Agency Team",
  notes,
  reuploadingId,
  onClose,
  onReuploadRevision,
}: ContentReviewModalProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const [showAnnotations, setShowAnnotations] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [videoAnnotations, setVideoAnnotations] = useState<TimestampedVideoAnnotation[]>([]);
  const [selectedVideoNoteId, setSelectedVideoNoteId] = useState<string | null>(null);
  const [teamComments, setTeamComments] = useState<TeamComment[]>([]);
  const [teamCommentInput, setTeamCommentInput] = useState("");
  const [teamCommentError, setTeamCommentError] = useState<string | null>(null);
  const [sendingTeamComment, setSendingTeamComment] = useState(false);
  const [copiedPostLink, setCopiedPostLink] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const isWebsite = detail?.media_type === "website";
  const mediaViewportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setShowAnnotations(true);
    setIsPlaying(false);
    setIsMuted(false);
    setPlaybackRate(1);
    setCurrentTime(0);
    setDuration(0);
    setActiveNoteId(null);
    setSlideIndex(0);
    setSelectedVideoNoteId(null);
    setTeamCommentInput("");
  }, [detail?.id]);

  // Separate from the reset above so new client feedback doesn't reset the viewer
  useEffect(() => {
    if (detail?.id && typeof window !== "undefined") {
      const mergedById = new Map<string, TimestampedVideoAnnotation>();
      for (const note of notes) {
        const remoteAnns = note.annotation_data?.video_annotations;
        if (Array.isArray(remoteAnns)) {
          for (const ann of remoteAnns) {
            if (ann?.id) mergedById.set(ann.id, ann);
          }
        }
      }
      try {
        const raw = window.localStorage.getItem("vouchly_video_annotations_v1");
        if (raw) {
          const map = JSON.parse(raw) as Record<string, TimestampedVideoAnnotation[]>;
          if (Array.isArray(map[detail.id])) {
            for (const ann of map[detail.id]) {
              if (ann?.id && !mergedById.has(ann.id)) mergedById.set(ann.id, ann);
            }
          }
        }
      } catch {
        // ignore localStorage errors
      }
      setVideoAnnotations(Array.from(mergedById.values()));
    } else {
      setVideoAnnotations([]);
    }
  }, [detail?.id, notes]);

  // Team comments live on the server so every agency member sees them
  useEffect(() => {
    setTeamComments([]);
    setTeamCommentError(null);
    const contentId = detail?.id;
    if (!contentId) return;
    let active = true;

    async function loadTeamComments() {
      try {
        const res = await fetch(`/api/content/${contentId}/team-comments`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error();
        const json = (await res.json()) as { comments: TeamCommentRow[] };
        if (active) setTeamComments(json.comments.map(toTeamComment));
      } catch {
        if (active) setTeamCommentError("Couldn't load team comments.");
      }
    }

    void loadTeamComments();
    const supabase = createClient();
    const channel = supabase
      .channel(`team-comments-${contentId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "team_comments",
          filter: `content_id=eq.${contentId}`,
        },
        () => void loadTeamComments()
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [detail?.id]);

  const carouselSlides =
    detail &&
    ((detail as SharedContentItem & { media_urls?: string[] }).media_urls?.length ?? 0) > 0
      ? (detail as SharedContentItem & { media_urls?: string[] }).media_urls!
      : detail?.media_url
        ? [detail.media_url]
        : [];

  useEffect(() => {
    if (!detail || carouselSlides.length <= 1) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setSlideIndex((i) => (i === 0 ? carouselSlides.length - 1 : i - 1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setSlideIndex((i) => (i === carouselSlides.length - 1 ? 0 : i + 1));
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [detail, carouselSlides.length]);

  useEffect(() => {
    const el = mediaViewportRef.current;
    // The website capture scrolls with the wheel instead of zooming
    if (!el || !detail?.media_url || detail.media_type === "website") return;

    function handleWheel(e: WheelEvent) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      setZoom((z) => Math.max(1, Math.min(3, Number((z + delta).toFixed(2)))));
    }

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [detail?.id, detail?.media_url]);

  useEffect(() => {
    if (!detail || detail.media_type !== "video") return;
    function handleSpace(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement | null)?.isContentEditable) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      }
    }
    window.addEventListener("keydown", handleSpace);
    return () => window.removeEventListener("keydown", handleSpace);
  });

  if (!detail) return null;

  let clearedAtMs = 0;
  if (typeof window !== "undefined") {
    try {
      const rawC = window.localStorage.getItem("vouchly_revision_cleared_at_v1");
      if (rawC) {
        const mapC = JSON.parse(rawC) as Record<string, string>;
        if (mapC[detail.id]) {
          const parsed = new Date(mapC[detail.id]).getTime();
          if (Number.isFinite(parsed)) clearedAtMs = parsed;
        }
      }
    } catch {}
  }

  const activeNotes =
    detail.status === "resubmitted"
      ? []
      : notes.filter((n) => new Date(n.created_at).getTime() >= clearedAtMs);
  const activeVideoAnnotations =
    detail.status === "resubmitted"
      ? []
      : videoAnnotations.filter((a) => new Date(a.createdAt).getTime() >= clearedAtMs);

  const activeSlideUrl = carouselSlides[slideIndex] ?? detail.media_url;
  const notesWithMarks = activeNotes.filter(
    (n) => (n.lines?.length ?? 0) > 0 || (n.texts?.length ?? 0) > 0
  );
  const onCurrentSlide = (note: ReviewFeedbackNote, mark: { slideIndex?: number }) =>
    carouselSlides.length <= 1 ||
    (mark.slideIndex ?? note.annotation_data?.slide_index ?? 0) === slideIndex;
  const syncedNotes =
    detail.media_type === "video"
      ? notesWithMarks.filter((n) => {
          const ts = getNoteTimestamp(n);
          if (ts !== null) {
            return (
              currentTime >= ts - VIDEO_ANNOTATION_SEEK_TOLERANCE &&
              currentTime <= ts + VIDEO_ANNOTATION_WINDOW_SECONDS
            );
          }
          return !isPlaying && n.id === activeNoteId;
        })
      : carouselSlides.length > 1
        ? notesWithMarks.filter((n) =>
            [...(n.lines ?? []), ...(n.texts ?? [])].some((m) => onCurrentSlide(n, m))
          )
        : notesWithMarks.filter((n) => n.id === activeNoteId).length > 0
          ? notesWithMarks.filter((n) => n.id === activeNoteId)
          : notesWithMarks.slice(0, 1);
  const syncedNote = syncedNotes[0];
  const detailLines = syncedNotes.flatMap((n) =>
    (n.lines ?? []).filter((l) => onCurrentSlide(n, l))
  );
  const detailTexts = syncedNotes.flatMap((n) =>
    (n.texts ?? []).filter((t) => onCurrentSlide(n, t))
  );
  const hasMarks = notesWithMarks.length > 0 || activeVideoAnnotations.length > 0;
  const timedNotes = activeNotes
    .map((n) => {
      let ts = getNoteTimestamp(n);
      if (ts === null && n.comment?.trim() && typeof window !== "undefined") {
        try {
          const raw = window.localStorage.getItem("vouchly_comment_timestamps_v1");
          if (raw) {
            const map = JSON.parse(raw) as Record<string, Record<string, number>>;
            const found = map[detail.id]?.[n.comment.trim()];
            if (typeof found === "number") ts = found;
          }
        } catch {}
      }
      return { note: n, ts };
    })
    .filter((x): x is { note: ReviewFeedbackNote; ts: number } => x.ts !== null);

  const visibleVideoStrokes: NormalizedStroke[] =
    detail.media_type === "video"
      ? selectedVideoNoteId
        ? activeVideoAnnotations.find((a) => a.id === selectedVideoNoteId)?.strokes ?? []
        : activeVideoAnnotations
            .filter((a) => isAnnotationVisibleAtTime(a, currentTime))
            .flatMap((a) => a.strokes)
      : [];

  function jumpToTimestamp(seconds: number, noteId?: string) {
    if (noteId) setActiveNoteId(noteId);
    const vid = videoRef.current;
    if (!vid) return;
    vid.pause();
    setIsPlaying(false);
    const clamped = Math.max(0, Math.min(vid.duration || duration || seconds, seconds));
    vid.currentTime = clamped;
    setCurrentTime(clamped);
  }

  function stepOneSecond(deltaSeconds: number) {
    const vid = videoRef.current;
    if (!vid) return;
    vid.pause();
    setIsPlaying(false);
    const next = Math.max(
      0,
      Math.min(vid.duration || duration || 0, vid.currentTime + deltaSeconds)
    );
    vid.currentTime = next;
    setCurrentTime(next);
  }

  function togglePlay() {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      setSelectedVideoNoteId(null);
      setActiveNoteId(null);
      vid.play().catch(() => {});
      setIsPlaying(true);
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  }

  async function handleAddTeamComment(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = teamCommentInput.trim();
    if (!trimmed || !detail || sendingTeamComment) return;
    setSendingTeamComment(true);
    setTeamCommentError(null);
    try {
      const res = await fetch(`/api/content/${detail.id}/team-comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: trimmed, author_name: agencyAuthorName }),
      });
      if (!res.ok) throw new Error();
      const { comment } = (await res.json()) as { comment: TeamCommentRow };
      const entry = toTeamComment(comment);
      // Realtime may have delivered it already
      setTeamComments((prev) => [...prev.filter((c) => c.id !== entry.id), entry]);
      setTeamCommentInput("");
    } catch {
      setTeamCommentError("Comment not saved. Please try again.");
    } finally {
      setSendingTeamComment(false);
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
            {carouselSlides.length > 1 && (
              <span className="inline-flex items-center rounded-full border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
                Carousel · {carouselSlides.length}
              </span>
            )}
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

        {/* 2-Column Body: Left = Media + Timestamps/Client Feedback, Right = Agency Team Comment Section */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* Left Column (7/12): Fixed Media Top + Scrollable Feedback Bottom */}
          <div className="flex min-h-0 flex-col overflow-hidden border-b lg:border-b-0 lg:border-r border-zinc-200 dark:border-zinc-800 lg:col-span-7">
            <div className="shrink-0 p-4 sm:p-5 pb-3 space-y-2.5 border-b border-zinc-200/70 dark:border-zinc-800/70">
            {detail.media_url && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className={`${isWebsite ? "hidden" : "inline-flex"} items-center gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-1`}>
                    <button
                      type="button"
                      onClick={() =>
                        setZoom((z) => {
                          const next = Math.max(1, Number((z - 0.25).toFixed(2)));
                          if (next <= 1) setPan({ x: 0, y: 0 });
                          return next;
                        })
                      }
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
                        onClick={() => {
                          setZoom(1);
                          setPan({ x: 0, y: 0 });
                        }}
                        title="Reset zoom"
                        className="rounded-lg p-1.5 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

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
                </div>

                {/* Fixed Zoomable Media Viewport (No Scrollbars, Drag-to-Pan when zoomed) */}
                <div
                  ref={mediaViewportRef}
                  onPointerDown={(e) => {
                    if (zoom <= 1) return;
                    setIsPanning(true);
                    panStartRef.current = {
                      x: e.clientX,
                      y: e.clientY,
                      px: pan.x,
                      py: pan.y,
                    };
                  }}
                  onPointerMove={(e) => {
                    if (!isPanning || !panStartRef.current) return;
                    setPan({
                      x: panStartRef.current.px + (e.clientX - panStartRef.current.x),
                      y: panStartRef.current.py + (e.clientY - panStartRef.current.y),
                    });
                  }}
                  onPointerUp={() => {
                    setIsPanning(false);
                    panStartRef.current = null;
                  }}
                  onPointerLeave={() => {
                    setIsPanning(false);
                    panStartRef.current = null;
                  }}
                  className={`relative flex min-h-[320px] max-h-[460px] items-center justify-center overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-950 select-none ${
                    zoom > 1 ? (isPanning ? "cursor-grabbing" : "cursor-grab") : ""
                  }`}
                >
                  <div
                    style={{
                      transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                      transformOrigin: "center center",
                    }}
                    className={`relative ${isWebsite ? "block w-full" : "inline-block"} ${
                      isPanning ? "" : "transition-transform duration-150 ease-out"
                    }`}
                  >
                    {isWebsite ? (
                      <WebsiteReview
                        key={detail.id}
                        postId={detail.id}
                        url={detail.media_url ?? ""}
                        title={detail.title}
                        lines={showAnnotations ? detailLines : []}
                        texts={showAnnotations ? detailTexts : []}
                        sourceWidth={syncedNote?.stage_width}
                        sourceHeight={syncedNote?.stage_height}
                      />
                    ) : detail.media_type === "video" ? (
                      <video
                        ref={videoRef}
                        src={detail.media_url}
                        poster={detail.poster_url}
                        playsInline
                        preload="metadata"
                        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                        onPlay={() => {
                          setIsPlaying(true);
                          setSelectedVideoNoteId(null);
                        }}
                        onPause={() => setIsPlaying(false)}
                        onClick={togglePlay}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          togglePlay();
                        }}
                        className="max-h-[440px] w-auto object-contain block cursor-pointer"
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
                        src={activeSlideUrl}
                        alt={detail.title}
                        style={{ filter: "none" }}
                        className="max-h-[440px] w-auto object-contain block"
                      />
                    )}

                    {detail.media_type === "video" && showAnnotations && visibleVideoStrokes.length > 0 && (
                      <VideoDoodleOverlay
                        isDrawingEnabled={false}
                        strokesToRender={visibleVideoStrokes}
                        activeColor="#f59e0b"
                        activeWidth={3}
                        onStartDrawing={() => {}}
                        onCommitStroke={() => {}}
                      />
                    )}

                    {!isWebsite && hasMarks && showAnnotations && (detailLines.length > 0 || detailTexts.length > 0) && (
                      <div className="pointer-events-none absolute inset-0 z-20">
                        <PreviewAnnotationCanvas
                          activeTool={null}
                          color="#f59e0b"
                          lines={detailLines}
                          texts={detailTexts}
                          sourceWidth={syncedNote?.stage_width}
                          sourceHeight={syncedNote?.stage_height}
                          onLinesChange={() => {}}
                          onTextsChange={() => {}}
                        />
                      </div>
                    )}
                  </div>

                  {carouselSlides.length > 1 && (
                    <div className="absolute inset-x-3 top-1/2 z-30 flex -translate-y-1/2 items-center justify-between pointer-events-none">
                      <button
                        type="button"
                        onClick={() =>
                          setSlideIndex((i) =>
                            i === 0 ? carouselSlides.length - 1 : i - 1
                          )
                        }
                        className="pointer-events-auto rounded-full bg-black/65 p-1.5 text-white hover:bg-black/85 transition cursor-pointer"
                        aria-label="Previous slide"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSlideIndex((i) =>
                            i === carouselSlides.length - 1 ? 0 : i + 1
                          )
                        }
                        className="pointer-events-auto rounded-full bg-black/65 p-1.5 text-white hover:bg-black/85 transition cursor-pointer"
                        aria-label="Next slide"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}

                  {carouselSlides.length > 1 && (
                    <div className="absolute bottom-2.5 left-1/2 z-30 -translate-x-1/2 flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1">
                      {carouselSlides.map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSlideIndex(idx)}
                          aria-label={`Slide ${idx + 1}`}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            idx === slideIndex
                              ? "w-4 bg-white"
                              : "w-1.5 bg-white/45 hover:bg-white/75"
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* Minimalist Custom Video Player Bar */}
                {detail.media_type === "video" && (
                  <div className="space-y-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2.5">
                    {/* Sleek Progress Bar with 2px Timestamp Ticks */}
                    <div
                      onClick={(e) => {
                        if (!duration || !videoRef.current) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const ratio = Math.max(
                          0,
                          Math.min(1, (e.clientX - rect.left) / rect.width)
                        );
                        const nextTime = ratio * duration;
                        videoRef.current.pause();
                        videoRef.current.currentTime = nextTime;
                        setIsPlaying(false);
                        setCurrentTime(nextTime);
                      }}
                      className="group relative h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 hover:h-2 transition-all cursor-pointer"
                    >
                      <div
                        style={{
                          width: `${duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0}%`,
                        }}
                        className="h-full rounded-full bg-zinc-900 dark:bg-zinc-100 transition-[width] duration-75"
                      />
                      {duration > 0 &&
                        activeNotes.flatMap((n) => {
                          const markers: Array<{
                            key: string;
                            ts: number;
                            color: string;
                            title: string;
                          }> = [];

                          const lineTs = n.lines?.find((l) => typeof l.timestamp === "number")?.timestamp;
                          if (typeof lineTs === "number") {
                            markers.push({
                              key: `${n.id}-doodle`,
                              ts: lineTs,
                              color: "bg-amber-500",
                              title: `${formatVideoTimestamp(lineTs)} — Doodle`,
                            });
                          }

                          n.texts?.forEach((t, idx) => {
                            if (typeof t.timestamp === "number") {
                              markers.push({
                                key: `${n.id}-text-${t.id ?? idx}`,
                                ts: t.timestamp,
                                color: "bg-red-500",
                                title: `${formatVideoTimestamp(t.timestamp)} — Text: ${t.text}`,
                              });
                            }
                          });

                          const commentTs =
                            n.timestamp_seconds ??
                            n.annotation_data?.timestamp_seconds ??
                            null;
                          const rawComment = n.comment?.trim() ?? "";
                          const isAutoSummary = /^\d+\s+annotation\(s\)$/i.test(rawComment);
                          if (typeof commentTs === "number" && rawComment && !isAutoSummary) {
                            markers.push({
                              key: `${n.id}-comment`,
                              ts: commentTs,
                              color: "bg-sky-500",
                              title: `${formatVideoTimestamp(commentTs)} — Comment: ${rawComment}`,
                            });
                          }

                          return markers.map((m) => {
                            const pct = Math.max(0, Math.min(100, (m.ts / duration) * 100));
                            return (
                              <button
                                key={m.key}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  jumpToTimestamp(m.ts, n.id);
                                }}
                                title={m.title}
                                style={{ left: `${pct}%` }}
                                className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-3 w-[3px] rounded-full hover:scale-y-125 transition cursor-pointer ${m.color}`}
                              />
                            );
                          });
                        })}
                      {duration > 0 &&
                        activeVideoAnnotations.map((ann) => {
                          const pct = Math.max(0, Math.min(100, (ann.timestamp / duration) * 100));
                          return (
                            <button
                              key={`vann-${ann.id}`}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                jumpToTimestamp(ann.timestamp);
                                setSelectedVideoNoteId(ann.id);
                              }}
                              title={`${ann.formattedTime} — Pen doodle (${ann.strokes.length} strokes)`}
                              style={{ left: `${pct}%` }}
                              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-3 w-[3px] rounded-full bg-amber-500 hover:scale-y-125 transition cursor-pointer"
                            />
                          );
                        })}
                    </div>

                    {/* Flat Icon Controls */}
                    <div className="flex items-center justify-between gap-2">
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
                          onClick={() => stepOneSecond(-1)}
                          className="inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                          title="Back 1 second"
                        >
                          <ChevronLeft className="h-3 w-3" />
                          <span>1s</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => stepOneSecond(1)}
                          className="inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                          title="Forward 1 second"
                        >
                          <span>1s</span>
                          <ChevronRight className="h-3 w-3" />
                        </button>
                        <span className="ml-1 text-[11px] font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                          {formatTimecode(currentTime)} / {formatTimecode(duration)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const nextMuted = !isMuted;
                            setIsMuted(nextMuted);
                            if (videoRef.current) videoRef.current.muted = nextMuted;
                          }}
                          aria-label={isMuted ? "Unmute" : "Mute"}
                          className="rounded-lg p-1.5 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          {isMuted ? (
                            <VolumeX className="h-3.5 w-3.5" />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const rates = [1, 1.5, 2];
                            const nextRate =
                              rates[(rates.indexOf(playbackRate) + 1) % rates.length];
                            setPlaybackRate(nextRate);
                            if (videoRef.current) videoRef.current.playbackRate = nextRate;
                          }}
                          className="rounded-lg px-2 py-1 text-[11px] font-semibold tabular-nums text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                          title="Playback speed"
                        >
                          {playbackRate}x
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
            </div>

            {/* Scrollable Bottom: Caption + Timestamped Feedback (No White Scrollbar) */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 pt-3 space-y-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

            {detail.caption && (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-3.5 text-xs text-zinc-700 dark:text-zinc-200">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Post Caption
                </p>
                <p className="leading-relaxed whitespace-pre-wrap">{detail.caption}</p>
              </div>
            )}

            {/* Below the Video: Unified Timestamped Client Feedback */}
            {(() => {
              const unifiedFeedback = [
                ...activeVideoAnnotations.map((ann) => ({
                  id: ann.id,
                  kind: "video" as const,
                  markKind: "doodle" as const,
                  timestamp: ann.timestamp,
                  author: ann.authorName ?? clientName,
                  createdAt: ann.createdAt,
                  comment:
                    ann.comment ||
                    `Client drew here (${ann.strokes.length} mark${ann.strokes.length === 1 ? "" : "s"})`,
                  voiceNoteUrl: null as string | null,
                })),
                ...activeNotes
                  .filter((note) => {
                    const hasMarksOnNote =
                      (note.lines?.length ?? 0) > 0 || (note.texts?.length ?? 0) > 0;
                    // Only keep doodle or text mark notes on the left; comment-only notes belong in Comments on the right
                    return hasMarksOnNote;
                  })
                  .map((note) => {
                  const ts = getNoteTimestamp(note);
                  const hasDoodle = (note.lines?.length ?? 0) > 0;
                  const markKind: "doodle" | "text" = hasDoodle ? "doodle" : "text";
                  const rawComment = note.comment?.trim() ?? "";
                  const friendlyComment =
                    /^\d+\s+annotation\(s\)$/i.test(rawComment)
                      ? `Client drew here (${rawComment.replace(/\s*annotation\(s\)/i, "")} marks)`
                      : rawComment;
                  return {
                    id: note.id,
                    kind: "note" as const,
                    markKind,
                    timestamp: ts,
                    author: note.author_name ?? clientName,
                    createdAt: note.created_at,
                    comment: friendlyComment,
                    voiceNoteUrl: note.voice_note_url ?? null,
                    slideIdx:
                      typeof note.annotation_data?.slide_index === "number"
                        ? note.annotation_data.slide_index
                        : null,
                  };
                }),
              ].sort((a, b) => {
                if (a.timestamp !== null && b.timestamp !== null) {
                  return a.timestamp - b.timestamp;
                }
                if (a.timestamp !== null) return -1;
                if (b.timestamp !== null) return 1;
                return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
              });

              return (
                <div className="space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                    Client Feedback &amp; Timestamps ({unifiedFeedback.length})
                  </p>

                  {unifiedFeedback.length === 0 && !detail.last_feedback ? (
                    <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
                      No client feedback or timestamps yet.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {unifiedFeedback.map((item) => {
                        const isSelected = selectedVideoNoteId
                          ? item.kind === "video" && selectedVideoNoteId === item.id
                          : item.kind === "note" &&
                            (activeNoteId
                              ? activeNoteId === item.id
                              : syncedNote?.id === item.id);
                        return (
                          <div
                            key={item.id}
                            onClick={() => {
                              if (item.kind === "video") {
                                setActiveNoteId(null);
                                setSelectedVideoNoteId(item.id);
                                if (item.timestamp !== null) {
                                  jumpToTimestamp(item.timestamp);
                                }
                              } else {
                                setSelectedVideoNoteId(null);
                                if (
                                  carouselSlides.length > 1 &&
                                  "slideIdx" in item &&
                                  typeof item.slideIdx === "number"
                                ) {
                                  setSlideIndex(item.slideIdx);
                                }
                                if (item.timestamp !== null) {
                                  jumpToTimestamp(item.timestamp, item.id);
                                } else {
                                  setActiveNoteId(item.id);
                                }
                              }
                            }}
                            className={`rounded-xl border p-3 text-xs space-y-1.5 transition cursor-pointer ${
                              isSelected
                                ? "border-amber-500/60 bg-amber-50 dark:bg-amber-500/10"
                                : "border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 hover:border-zinc-300 dark:hover:border-zinc-700"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                              <div className="flex items-center gap-2 min-w-0">
                                {item.timestamp !== null && (
                                  <span
                                    className={`rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-semibold ${
                                      item.markKind === "text"
                                        ? "bg-red-500/15 text-red-700 dark:text-red-300"
                                        : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                    }`}
                                  >
                                    {formatVideoTimestamp(item.timestamp)}
                                  </span>
                                )}
                                {carouselSlides.length > 1 &&
                                  "slideIdx" in item &&
                                  typeof item.slideIdx === "number" && (
                                    <span className="rounded-md bg-zinc-200 dark:bg-zinc-800 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:text-zinc-300">
                                      Slide {item.slideIdx + 1}
                                    </span>
                                  )}
                                <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                                  {item.author}
                                </span>
                              </div>
                              <span className="shrink-0">
                                {new Date(item.createdAt).toLocaleString("en-US", {
                                  month: "short",
                                  day: "numeric",
                                  hour: "numeric",
                                  minute: "2-digit",
                                })}
                              </span>
                            </div>
                            {item.comment && (
                              <p className="text-zinc-700 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap">
                                {item.comment}
                              </p>
                            )}
                            {item.voiceNoteUrl && (
                              <audio
                                src={item.voiceNoteUrl}
                                controls
                                className="mt-1.5 h-9 w-full"
                              />
                            )}
                          </div>
                        );
                      })}

                      {unifiedFeedback.length === 0 && detail.last_feedback && (
                        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-3 text-xs text-zinc-700 dark:text-zinc-200">
                          {detail.last_feedback}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
            </div>
          </div>

          {/* Right Column (5/12): Unified Comments (Client + Team) */}
          {(() => {
            const clientComments = activeNotes
              .filter((note) => {
                const rawComment = note.comment?.trim() ?? "";
                const isAutoMarkSummary = /^\d+\s+annotation\(s\)$/i.test(rawComment);
                return (Boolean(rawComment) && !isAutoMarkSummary) || Boolean(note.voice_note_url);
              })
              .map((note) => {
                let fallbackTs = getNoteTimestamp(note);
                if (fallbackTs === null && note.comment?.trim() && typeof window !== "undefined") {
                  try {
                    const raw = window.localStorage.getItem("vouchly_comment_timestamps_v1");
                    if (raw) {
                      const map = JSON.parse(raw) as Record<string, Record<string, number>>;
                      const found = map[detail.id]?.[note.comment.trim()];
                      if (typeof found === "number") fallbackTs = found;
                    }
                  } catch {}
                }
                return {
                  id: `client-${note.id}`,
                  author: note.author_name ?? clientName,
                  role: "Client" as const,
                  timestamp: fallbackTs,
                  text: note.comment?.trim() ?? "",
                  voiceNoteUrl: note.voice_note_url ?? null,
                  createdAt: note.created_at,
                };
              });

            const mergedComments = [
              ...clientComments,
              ...teamComments.map((c) => ({
                id: c.id,
                author: c.author,
                role: "Team" as const,
                timestamp: null as number | null,
                text: c.text,
                voiceNoteUrl: null as string | null,
                createdAt: c.createdAt,
              })),
            ].sort(
              (a, b) =>
                new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
            );

            return (
          <div className="flex min-h-0 flex-col bg-zinc-50/70 dark:bg-zinc-950/40 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-5 py-3 shrink-0">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-800 dark:text-zinc-200">
                  Comments ({mergedComments.length})
                </h3>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {mergedComments.length === 0 ? (
                <div className="flex h-full min-h-[160px] flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-6 text-center">
                  <MessageSquare className="h-6 w-6 text-zinc-400 dark:text-zinc-600 mb-2" />
                  <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    No comments yet
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-500">
                    Client comments and team replies will appear here.
                  </p>
                </div>
              ) : (
                mergedComments.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => {
                      if (c.timestamp !== null) jumpToTimestamp(c.timestamp);
                    }}
                    className={`rounded-xl border p-3.5 text-xs space-y-1.5 shadow-xs transition ${
                      c.timestamp !== null ? "cursor-pointer hover:border-amber-400/60" : ""
                    } ${
                      c.role === "Client"
                        ? "border-amber-500/30 bg-amber-50/60 dark:bg-amber-950/20"
                        : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                          {c.author}
                        </span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider ${
                            c.role === "Client"
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                              : "bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                          }`}
                        >
                          {c.role}
                        </span>
                      </div>
                      <span className="shrink-0">
                        {new Date(c.createdAt).toLocaleString("en-US", {
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    {(c.text || c.timestamp !== null) && (
                      <div className="flex items-end justify-between gap-2">
                        <p className="text-zinc-700 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap flex-1">
                          {c.text}
                        </p>
                        {c.timestamp !== null && (
                          <button
                            type="button"
                            onClick={() => jumpToTimestamp(c.timestamp!)}
                            className="shrink-0 rounded-md bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                            title="Jump to timestamp"
                          >
                            {formatVideoTimestamp(c.timestamp)}
                          </button>
                        )}
                      </div>
                    )}
                    {c.voiceNoteUrl && (
                      <audio
                        src={c.voiceNoteUrl}
                        controls
                        className="mt-1.5 h-9 w-full"
                      />
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Team Comment Input */}
            {teamCommentError && (
              <p role="alert" className="px-5 pb-2 text-xs text-red-600 dark:text-red-300">
                {teamCommentError}
              </p>
            )}
            <form
              onSubmit={handleAddTeamComment}
              className="flex items-center gap-2 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3 shrink-0"
            >
              <input
                type="text"
                value={teamCommentInput}
                onChange={(e) => setTeamCommentInput(e.target.value)}
                placeholder="Write a comment for your team..."
                className="flex-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!teamCommentInput.trim() || sendingTeamComment}
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-50 dark:text-zinc-950 hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Send</span>
              </button>
            </form>

            {/* Footer */}
            <div className="flex items-center justify-between gap-2 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-5 py-3 shrink-0">
              <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                <Calendar className="h-3.5 w-3.5" />
                <span>Planned: {detail.planned_post_date ? formatPostDateTime(detail.planned_post_date) : "Unscheduled"}</span>
              </span>
              <label className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 dark:bg-zinc-50 px-4 py-1.5 text-xs font-semibold text-zinc-50 dark:text-zinc-950 hover:bg-zinc-700 dark:hover:bg-zinc-200 cursor-pointer transition">
                {reuploadingId === detail.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>
                  {carouselSlides.length > 1
                    ? `Replace Slide ${slideIndex + 1}`
                    : "Upload Revision"}
                </span>
                <input
                  type="file"
                  accept="image/*,video/*,audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      void onReuploadRevision(
                        detail,
                        f,
                        carouselSlides.length > 1 ? slideIndex : undefined
                      );
                    }
                  }}
                />
              </label>
            </div>
          </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
