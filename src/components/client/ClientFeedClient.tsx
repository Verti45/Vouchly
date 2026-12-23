"use client";

import { useState, useRef, useEffect } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
  type PanInfo,
} from "motion/react";
import {
  Mic,
  Pencil,
  Eraser,
  Undo2,
  Send,
  CheckCircle2,
  Home,
  Search,
  Flame,
  User,
  LogOut,
  Volume2,
  VolumeX,
  RotateCcw,
  RotateCw,
  X,
  Play,
  Pause,
  ChevronLeft,
  Image as ImageIcon,
  MessageSquareText,
  Sun,
  Moon,
  Grip,
  GalleryVerticalEnd,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { ContentItem, SocialPlatform } from "@/types/database";
import { ApprovedCalendar } from "@/components/client/ApprovedCalendar";
import { ApprovedGridView, GridTileBadge } from "@/components/client/ApprovedGridView";
import { VideoDrawingOverlay } from "@/components/client/VideoDrawingOverlay";
import {
  formatTimestamp,
  isAnnotationVisibleAtTime,
  type NormalizedStroke,
  type VideoAnnotation,
} from "@/types/videoAnnotation";
import {
  writeSharedContent,
  appendSharedFeedback,
} from "@/lib/vouchlySync";
import type { DemoFeedItem } from "@/lib/demoContent";
import { getSignedMediaUrl } from "@/lib/mediaUrlCache";
import type {
  AnnotationLine,
  AnnotationText,
  AnnotationTool,
} from "@/components/client/PreviewAnnotationCanvas";
import {
  WEBSITE_PAGE_WIDTH,
  WebsiteThumbnail,
  preloadWebsiteCapture,
  useWebsiteCapture,
} from "@/components/client/WebsiteCapture";
import { useVoiceDictation } from "@/hooks/useVoiceDictation";

const ImageAnnotatorModal = dynamic(
  () =>
    import("@/components/client/ImageAnnotatorModal").then(
      (mod) => mod.ImageAnnotatorModal
    ),
  { ssr: false }
);

const PreviewAnnotationCanvas = dynamic(
  () =>
    import("@/components/client/PreviewAnnotationCanvas").then(
      (mod) => mod.PreviewAnnotationCanvas
    ),
  { ssr: false }
);

type ClientTab = "feed" | "search" | "approved" | "approved_posts" | "profile";
type PlatformFilter = "all" | SocialPlatform;

const PLATFORM_LABELS: Record<string, string> = {
  instagram: "Instagram",
  website: "Website",
  blog: "Blog",
  youtube: "YouTube",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  facebook: "Facebook",
  x: "X",
};

const SWIPE_THRESHOLD = 110;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function WebsiteScrollAnnotator({
  postId,
  title,
  activeTool,
  color,
  lines,
  texts,
  onLinesChange,
  onTextsChange,
  onTextDragStateChange,
  onPageSizeChange,
}: {
  postId: string;
  title: string;
  activeTool: AnnotationTool;
  color: string;
  lines: AnnotationLine[];
  texts: AnnotationText[];
  onLinesChange: React.Dispatch<React.SetStateAction<AnnotationLine[]>>;
  onTextsChange: React.Dispatch<React.SetStateAction<AnnotationText[]>>;
  onTextDragStateChange: (dragging: boolean) => void;
  onPageSizeChange: (size: { width: number; height: number }) => void;
}) {
  const { imageUrl, checked } = useWebsiteCapture(postId, true);
  const [page, setPage] = useState<{ src: string; height: number } | null>(null);
  const pageHeight = page && page.src === imageUrl ? page.height : null;

  return (
    <div className="relative h-full w-full flex-1 bg-white">
      {imageUrl ? (
        <div className="absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-contain bg-white [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="relative w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt={title}
              draggable={false}
              onLoad={(e) => {
                const img = e.currentTarget;
                const height = Math.round(
                  (WEBSITE_PAGE_WIDTH * img.naturalHeight) / img.naturalWidth
                );
                setPage({ src: imageUrl, height });
                onPageSizeChange({ width: WEBSITE_PAGE_WIDTH, height });
              }}
              className="block h-auto w-full select-none"
            />
            {pageHeight && (
              <PreviewAnnotationCanvas
                activeTool={activeTool}
                color={color}
                lines={lines}
                texts={texts}
                onLinesChange={onLinesChange}
                onTextsChange={onTextsChange}
                onTextDragStateChange={onTextDragStateChange}
                sourceWidth={WEBSITE_PAGE_WIDTH}
                sourceHeight={pageHeight}
                placeTextAtTap
              />
            )}
          </div>
        </div>
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#1D3457] px-6 text-center text-white">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/25 border-t-[#F97216]" />
          <p className="text-xs font-medium text-white/80">
            {checked ? "Preparing preview..." : "Loading preview..."}
          </p>
        </div>
      )}
    </div>
  );
}

export function ClientFeedClient({
  initialPendingCount = null,
}: {
  initialPendingCount?: number | null;
} = {}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ClientTab>("approved");
  const [calendarViewMode, setCalendarViewMode] = useState<"cards" | "grid" | "month">("cards");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("okapi_home_view_mode");
      if (saved === "cards" || saved === "grid" || saved === "month") {
        setCalendarViewMode(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  function updateCalendarViewMode(mode: "cards" | "grid" | "month") {
    setCalendarViewMode(mode);
    try {
      window.localStorage.setItem("okapi_home_view_mode", mode);
    } catch {
      // ignore
    }
  }
  const [searchQuery, setSearchQuery] = useState("");
  const [searchStatus, setSearchStatus] = useState<"approved" | "pending">(
    "pending",
  );
  const searchInputRef = useRef<HTMLInputElement>(null);
  // The screen a post was opened from, so back and cancel can return there
  const feedOriginRef = useRef<ClientTab>("approved");
  const lastTabRef = useRef<ClientTab>("approved");
  const isPoppingRef = useRef(false);
  const navDepthRef = useRef(0);

  useEffect(() => {
    if (activeTab !== "feed") feedOriginRef.current = activeTab;
  }, [activeTab]);

  // Keep the phone's back button in sync with the in-app back button
  // by recording every visited screen in browser history
  useEffect(() => {
    const current = window.history.state as {
      vouchlyTab?: ClientTab;
      vouchlyDepth?: number;
    } | null;
    if (!current?.vouchlyTab) {
      window.history.replaceState(
        {
          ...window.history.state,
          vouchlyTab: "approved",
          vouchlyOrigin: "approved",
          vouchlyDepth: 0,
        },
        ""
      );
      navDepthRef.current = 0;
    } else {
      navDepthRef.current = current.vouchlyDepth ?? 0;
    }

    function onPopState(event: PopStateEvent) {
      const state = event.state as
        | {
            vouchlyTab?: ClientTab;
            vouchlyOrigin?: ClientTab;
            vouchlyDepth?: number;
          }
        | null;
      const nextTab: ClientTab = state?.vouchlyTab ?? "approved";
      const nextOrigin: ClientTab = state?.vouchlyOrigin ?? "approved";
      navDepthRef.current = state?.vouchlyDepth ?? 0;
      isPoppingRef.current = true;
      feedOriginRef.current = nextOrigin;
      setFocusedItemId(null);
      setActiveTab(nextTab);
    }

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (isPoppingRef.current) {
      isPoppingRef.current = false;
      lastTabRef.current = activeTab;
      return;
    }

    const prevTab = lastTabRef.current;
    if (prevTab === activeTab) return;
    lastTabRef.current = activeTab;

    const nextDepth = navDepthRef.current + 1;
    navDepthRef.current = nextDepth;

    window.history.pushState(
      {
        ...window.history.state,
        vouchlyTab: activeTab,
        vouchlyOrigin: activeTab === "feed" ? prevTab : "approved",
        vouchlyDepth: nextDepth,
      },
      ""
    );
  }, [activeTab]);

  function handleBack() {
    const state = window.history.state as {
      vouchlyTab?: ClientTab;
      vouchlyDepth?: number;
    } | null;
    if (state?.vouchlyTab && (state.vouchlyDepth ?? 0) > 0) {
      window.history.back();
      return;
    }
    setFocusedItemId(null);
    setActiveTab(activeTab === "feed" ? feedOriginRef.current : "approved");
  }
  // Height of the on-screen keyboard, so the search bar can sit above it
  const [keyboardInset, setKeyboardInset] = useState(0);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (activeTab !== "search" || !viewport) return;
    const update = () =>
      setKeyboardInset(
        Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop),
      );
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      setKeyboardInset(0);
    };
  }, [activeTab]);
  const [feedViewMode, setFeedViewMode] = useState<"standard" | "grid">("standard");
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>("all");
  const [items, setItems] = useState<DemoFeedItem[]>([]);
  const [isLoadingFeed, setIsLoadingFeed] = useState(true);
  const [knownPendingCount, setKnownPendingCount] = useState<number | null>(
    initialPendingCount
  );
  const [confirmApproveItem, setConfirmApproveItem] =
    useState<DemoFeedItem | null>(null);
  const [annotateItem, setAnnotateItem] = useState<DemoFeedItem | null>(null);
  const [isMuted, setIsMuted] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [videoTime, setVideoTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [showVideoControls, setShowVideoControls] = useState(false);
  const videoControlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoAnnotationsByPost, setVideoAnnotationsByPost] = useState<
    Record<string, VideoAnnotation[]>
  >({});
  const [videoSessionTimestamp, setVideoSessionTimestamp] = useState<
    number | null
  >(null);
  const [videoDraftStrokes, setVideoDraftStrokes] = useState<
    NormalizedStroke[]
  >([]);
  const [videoStrokeWidth] = useState(4.5);
  const [selectedVideoAnnotationId, setSelectedVideoAnnotationId] = useState<
    string | null
  >(null);
  const [inkColor, setInkColor] = useState("#f59e0b");
  const [showCommentInput, setShowCommentInput] = useState(false);
  const [typedComment, setTypedComment] = useState("");
  const [draftComments, setDraftComments] = useState<
    Array<{ id: string; text: string; timestamp: number | null }>
  >([]);
  const [previousComments, setPreviousComments] = useState<
    Array<{
      id: string;
      comment: string;
      created_at: string;
      timestamp_seconds?: number | null;
      profiles?: { full_name?: string | null; email?: string | null } | null;
    }>
  >([]);
  const [showVoiceDeleteMenu, setShowVoiceDeleteMenu] = useState(false);
  const voiceHoldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement>(null);
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);
  const [voicePlayProgress, setVoicePlayProgress] = useState(0);
  const [savedVoiceMemos, setSavedVoiceMemos] = useState<
    Array<{
      id: string;
      blob: Blob;
      url: string;
      durationSec: number;
      formattedDuration: string;
      waveform: number[];
    }>
  >([]);
  const savedMemoAudioRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const [playingSavedMemoId, setPlayingSavedMemoId] = useState<string | null>(null);

  async function handleMicButtonClick() {
    if (voice.isListening) {
      voice.toggle();
      return;
    }
    if (voice.isPaused || voice.audioUrl) {
      const { blob, durationSec } = await voice.stopAndGetBlob();
      if (blob && blob.size > 0) {
        const mins = Math.floor(durationSec / 60);
        const secs = (durationSec % 60).toString().padStart(2, "0");
        const compactWave = voice.waveformLevels.filter((_, i) => i % 2 === 0).slice(0, 14);
        setSavedVoiceMemos((prev) => [
          ...prev,
          {
            id: `vm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            blob,
            url: URL.createObjectURL(blob),
            durationSec,
            formattedDuration: `${mins}:${secs}`,
            waveform: compactWave.length > 0 ? compactWave : [24, 38, 52, 34, 46, 28, 40, 30],
          },
        ]);
      }
      setIsPlayingVoice(false);
      setVoicePlayProgress(0);
      voice.reset();
      voice.toggle();
      return;
    }
    voice.toggle();
  }
  const [zoomScale, setZoomScale] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panDragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const [carouselSlideIdx, setCarouselSlideIdx] = useState(0);
  const [commentTimestamp, setCommentTimestamp] = useState<number | null>(null);

  useEffect(() => {
    function handleSpace(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        (e.target as HTMLElement | null)?.isContentEditable
      ) {
        return;
      }
      if (e.code === "Space" && videoRef.current) {
        e.preventDefault();
        if (videoRef.current.paused) {
          videoRef.current.play().catch(() => {});
          setIsPaused(false);
        } else {
          videoRef.current.pause();
          setIsPaused(true);
        }
      }
    }
    window.addEventListener("keydown", handleSpace);
    return () => window.removeEventListener("keydown", handleSpace);
  }, []);
  const [isDraggingText, setIsDraggingText] = useState(false);
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [showWelcomeScreen, setShowWelcomeScreen] = useState(false);

  useEffect(() => {
    try {
      if (!window.sessionStorage.getItem("vouchly_welcome_seen")) {
        setShowWelcomeScreen(true);
      }
    } catch {
      setShowWelcomeScreen(true);
    }
  }, []);

  const [themeMode, setThemeMode] = useState<"light" | "dark">("light");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("okapi_theme");
      if (saved === "light" || saved === "dark") {
        setThemeMode(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  function updateThemeMode(mode: "light" | "dark") {
    setThemeMode(mode);
    try {
      window.localStorage.setItem("okapi_theme", mode);
    } catch {
      // ignore
    }
  }

  const isLight = themeMode === "light";
  const [undoToast, setUndoToast] = useState<{
    itemId: string;
    previousStatus: DemoFeedItem["status"];
    message: string;
  } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Live swipe feedback (tilt + APPROVE / CHANGES stamps while dragging)
  const dragX = useMotionValue(0);
  const cardRotate = useTransform(dragX, [-200, 0, 200], [-8, 0, 8]);
  const approveStampOpacity = useTransform(dragX, [25, 110], [0, 1]);
  const changesStampOpacity = useTransform(dragX, [-110, -25], [1, 0]);
  const [userProfile, setUserProfile] = useState<{
    name: string;
    email: string;
    avatarUrl: string | null;
  }>({
    name: "Client Approver",
    email: "Signed in via Google OAuth",
    avatarUrl: null,
  });

  // Load authenticated user details for Profile tab
  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) return;
      const meta = data.user.user_metadata ?? {};
      setUserProfile({
        name:
          (meta.full_name as string) ||
          (meta.name as string) ||
          data.user.email?.split("@")[0] ||
          "Client Approver",
        email: data.user.email ?? "Signed in via Google OAuth",
        avatarUrl: (meta.avatar_url as string) ?? null,
      });
    });
  }, []);

  // Inline Messenger-style doodle/text/eraser state on the active card
  const [activeTool, setActiveTool] = useState<AnnotationTool>(null);
  const [lines, setLines] = useState<AnnotationLine[]>([]);
  const [texts, setTexts] = useState<AnnotationText[]>([]);
  const slideAnnotationsRef = useRef<
    Record<number, { lines: AnnotationLine[]; texts: AnnotationText[] }>
  >({});
  const prevSlideIdxRef = useRef(carouselSlideIdx);

  useEffect(() => {
    const prev = prevSlideIdxRef.current;
    if (prev !== carouselSlideIdx) {
      slideAnnotationsRef.current[prev] = { lines, texts };
      prevSlideIdxRef.current = carouselSlideIdx;
      const saved = slideAnnotationsRef.current[carouselSlideIdx];
      setLines(saved?.lines ?? []);
      setTexts(saved?.texts ?? []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carouselSlideIdx]);
  const previewRef = useRef<HTMLDivElement>(null);
  const websitePageSizeRef = useRef<{ width: number; height: number } | null>(
    null
  );
  const micControlsRef = useRef<HTMLDivElement>(null);

  const voice = useVoiceDictation();

  // Clicking/tapping outside the preview content exits the active tool (dims buttons back)
  // while keeping it active when tapping the mic/send controls so you can speak while doodling.
  useEffect(() => {
    if (!activeTool) return;
    function handleOutsidePointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (previewRef.current?.contains(target)) return;
      if (micControlsRef.current?.contains(target)) return;
      setActiveTool(null);
    }
    document.addEventListener("pointerdown", handleOutsidePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
    };
  }, [activeTool]);

  // Prioritize resubmitted (fixed) posts at the top of the review feed
  const allPendingItems = items
    .filter((item) => item.status === "pending" || item.status === "resubmitted")
    .sort((a, b) => {
      if (a.status === "resubmitted" && b.status !== "resubmitted") return -1;
      if (b.status === "resubmitted" && a.status !== "resubmitted") return 1;
      return 0;
    });

  // Always show All, Instagram, Blog, plus any extra platform the agency adds (e.g. YouTube)
  const dynamicPlatforms: SocialPlatform[] = ["instagram", "blog"];
  for (const item of allPendingItems) {
    const plat = item.platform.toLowerCase() as SocialPlatform;
    if (!dynamicPlatforms.includes(plat)) {
      dynamicPlatforms.push(plat);
    }
  }
  const platformTabs: { id: PlatformFilter; label: string }[] = [
    { id: "all", label: "All" },
    ...dynamicPlatforms.map((plat) => ({
      id: plat,
      label: PLATFORM_LABELS[plat] ?? plat.charAt(0).toUpperCase() + plat.slice(1),
    })),
  ];

  const pendingItems =
    platformFilter === "all"
      ? allPendingItems
      : allPendingItems.filter(
          (item) => item.platform.toLowerCase() === platformFilter
        );
  const approvedItems = items.filter((item) => item.status === "approved");
  const waitingOnAgencyItems = items.filter(
    (item) => item.status === "changes_requested"
  );
  const focusedItem = focusedItemId
    ? items.find((item) => item.id === focusedItemId) ?? null
    : null;
  const currentItem = focusedItem ?? pendingItems[0] ?? null;
  // An approved post is view-only: no swiping, markup or feedback
  const isLocked = currentItem?.status === "approved";

  const currentIdRef = useRef<string | null>(null);
  const hasDraftRef = useRef(false);
  const inFlightRef = useRef(0);
  const saveSeqRef = useRef(0);

  // Every write to the server goes through here so background refreshes can't overwrite it
  function trackSave(request: Promise<Response>): Promise<Response> {
    inFlightRef.current += 1;
    saveSeqRef.current += 1;
    return request.finally(() => {
      inFlightRef.current -= 1;
    });
  }

  useEffect(() => {
    setSavedVoiceMemos((prev) => {
      prev.forEach((m) => URL.revokeObjectURL(m.url));
      return [];
    });
    setPlayingSavedMemoId(null);
    setDraftComments([]);
    setTypedComment("");
    setCommentTimestamp(null);
    voice.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentItem?.id]);

  useEffect(() => {
    if (!showCommentInput || !currentItem?.id) return;
    let active = true;
    fetch(`/api/content/${currentItem.id}/feedback`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.feedback) return;
        const list = (json.feedback as Array<{
          id: string;
          comment?: string | null;
          created_at: string;
          annotation_data?: { timestamp_seconds?: number | null } | null;
          profiles?: { full_name?: string | null; email?: string | null } | null;
        }>)
          .map((f) => {
            const raw = (f.comment ?? "").trim();
            // Strip auto-generated "Voice note (0:03) · " prefix and skip pure annotation/voice-only entries
            const cleaned = raw
              .replace(/^Voice note \(\d+:\d{2}\)\s*(?:\u00c2\u00b7|\u00b7)\s*/i, "")
              .trim();
            if (
              !cleaned ||
              /^Voice note \(\d+:\d{2}\)$/i.test(cleaned) ||
              /^\d+\s+annotation\(s\)$/i.test(cleaned)
            ) {
              return null;
            }
            return {
              id: f.id,
              comment: cleaned,
              created_at: f.created_at,
              timestamp_seconds: f.annotation_data?.timestamp_seconds ?? null,
              profiles: f.profiles ?? null,
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);
        setPreviousComments(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [showCommentInput, currentItem?.id]);

  useEffect(() => {
    let active = true;
    let loading = false;

    async function hydrateFeed(background = false) {
      // Don't swap content under an unsent draft or an unsaved decision
      if (loading || (background && (hasDraftRef.current || inFlightRef.current > 0))) {
        return;
      }
      loading = true;
      const seq = saveSeqRef.current;
      try {
        const res = await fetch("/api/content?scope=client", { cache: "no-store" });
        if (res.ok) {
          const json = (await res.json()) as {
            content?: Array<
              ContentItem & {
                current_version?: {
                  id: string;
                  version_number: number;
                  media_path: string;
                  media_paths?: string[] | null;
                  media_type: string;
                  music_path?: string | null;
                  music_title?: string | null;
                  music_start_time?: number | null;
                } | null;
              }
            >;
          };

          if (active && Array.isArray(json.content)) {
            const pendingCount = json.content.filter(
              (r) => r.status === "pending" || r.status === "resubmitted"
            ).length;
            setKnownPendingCount(pendingCount);

            // Render metadata immediately so Home/Calendar don't stall on signing URLs
            const metadataItems: DemoFeedItem[] = json.content.map((row) => {
              const version = row.current_version;
              const isWebsite =
                version?.media_type === "website" || row.platform === "website";
              return {
                ...row,
                media_type: isWebsite
                  ? ("website" as const)
                  : version?.media_type?.startsWith("video")
                    ? ("video" as const)
                    : ("image" as const),
                media_url: isWebsite ? (version?.media_path ?? "") : "",
                music_title: version?.music_title ?? undefined,
                music_start_time: version?.music_start_time ?? 0,
                version_number: version?.version_number ?? 1,
              };
            });

            if (active && !background && seq === saveSeqRef.current) {
              setItems((prev) => (prev.length === 0 ? metadataItems : prev));
              setIsLoadingFeed(false);
            }

            const hydrated = await Promise.all(
              json.content.map(async (row) => {
                const version = row.current_version;
                const isWebsite =
                  version?.media_type === "website" || row.platform === "website";
                if (isWebsite) {
                  return {
                    ...row,
                    media_type: "website" as const,
                    media_url: version?.media_path ?? "",
                    music_title: version?.music_title ?? undefined,
                    music_start_time: version?.music_start_time ?? 0,
                    version_number: version?.version_number ?? 1,
                  };
                }
                const paths =
                  version?.media_paths && version.media_paths.length > 0
                    ? version.media_paths
                    : version?.media_path
                      ? [version.media_path]
                      : [];
                const signedUrls = (
                  await Promise.all(paths.map((p) => getSignedMediaUrl(p)))
                ).filter(Boolean);
                const signedUrl = signedUrls[0] ?? "";
                const musicUrl = version?.music_path
                  ? await getSignedMediaUrl(version.music_path)
                  : "";
                return {
                  ...row,
                  media_type: version?.media_type?.startsWith("video")
                    ? ("video" as const)
                    : ("image" as const),
                  media_url: signedUrl,
                  media_urls: signedUrls.length > 1 ? signedUrls : undefined,
                  music_url: musicUrl || undefined,
                  music_title: version?.music_title ?? undefined,
                  music_start_time: version?.music_start_time ?? 0,
                  version_number: version?.version_number ?? 1,
                };
              })
            );

            if (active && seq === saveSeqRef.current) {
              if (background) {
                // Keep the card being viewed on screen when new posts arrive
                setFocusedItemId((prev) => prev ?? currentIdRef.current);
              }
              setItems(hydrated);
              setIsLoadingFeed(false);
              loading = false;
              return;
            }
          }
        }
      } catch {
        // Supabase-only mode: do not fall back to local demo data
      }

      loading = false;
      if (active && !background) {
        setItems([]);
        setIsLoadingFeed(false);
      }
    }

    void hydrateFeed();

    const refresh = () => {
      if (document.visibilityState === "visible") void hydrateFeed(true);
    };
    const interval = window.setInterval(refresh, 120_000);
    document.addEventListener("visibilitychange", refresh);

    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  useEffect(() => {
    for (const item of items) {
      if (item.media_type === "website" && UUID_RE.test(item.id)) {
        void preloadWebsiteCapture(item.id);
      }
    }
  }, [items]);

  useEffect(() => {
    setCaptionExpanded(false);
    setIsPaused(false);
    setVideoTime(0);
    setVideoDuration(0);
    setZoomScale(1);
    setPanOffset({ x: 0, y: 0 });
    setVideoSessionTimestamp(null);
    setVideoDraftStrokes([]);
    setSelectedVideoAnnotationId(null);
    // Unsent marks and the slide position belong to the post being left
    setActiveTool(null);
    setLines([]);
    setTexts([]);
    slideAnnotationsRef.current = {};
    prevSlideIdxRef.current = 0;
    setCarouselSlideIdx(0);
    dragX.set(0);
  }, [currentItem?.id, dragX]);

  // A zoomed slide shouldn't carry its zoom over to the next one
  useEffect(() => {
    setZoomScale(1);
    setPanOffset({ x: 0, y: 0 });
  }, [carouselSlideIdx]);

  useEffect(() => {
    if (zoomScale <= 1) {
      setPanOffset({ x: 0, y: 0 });
    }
  }, [zoomScale]);

  function toggleVideoPlayback() {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      if (videoSessionTimestamp !== null && videoDraftStrokes.length > 0) {
        handleSaveVideoAnnotationSession();
      }
      setSelectedVideoAnnotationId(null);
      vid.play().catch(() => {});
      setIsPaused(false);
    } else {
      vid.pause();
      setIsPaused(true);
    }
  }

  function handleVideoAutoPauseAndLock() {
    const vid = videoRef.current;
    if (vid && !vid.paused) {
      vid.pause();
      setIsPaused(true);
    }
    setSelectedVideoAnnotationId(null);
    setVideoSessionTimestamp((prev) => {
      if (prev !== null) return prev;
      const exact = vid?.currentTime ?? videoTime;
      return Number(exact.toFixed(2));
    });
  }

  function handleSaveVideoAnnotationSession() {
    if (!currentItem || videoSessionTimestamp === null) return;
    if (videoDraftStrokes.length === 0) return;

    const newAnnotation: VideoAnnotation = {
      id: `vann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: videoSessionTimestamp,
      formattedTime: formatTimestamp(videoSessionTimestamp),
      strokes: videoDraftStrokes,
      createdAt: new Date().toISOString(),
    };

    setVideoAnnotationsByPost((prev) => ({
      ...prev,
      [currentItem.id]: [...(prev[currentItem.id] ?? []), newAnnotation],
    }));
    setVideoDraftStrokes([]);
    setVideoSessionTimestamp(null);
    setSelectedVideoAnnotationId(newAnnotation.id);
    setActiveTool(null);
  }

  function revealVideoControlsTemporarily() {
    setShowVideoControls(true);
    if (videoControlsTimerRef.current) {
      clearTimeout(videoControlsTimerRef.current);
    }
    videoControlsTimerRef.current = setTimeout(() => {
      setShowVideoControls(false);
    }, 3000);
  }

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      if (videoControlsTimerRef.current) {
        clearTimeout(videoControlsTimerRef.current);
      }
      if (voiceHoldTimerRef.current) {
        clearTimeout(voiceHoldTimerRef.current);
      }
    };
  }, []);

  function showUndoNotice(
    itemId: string,
    previousStatus: DemoFeedItem["status"],
    message: string
  ) {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoToast({ itemId, previousStatus, message });
    undoTimerRef.current = setTimeout(() => {
      setUndoToast(null);
    }, 5000);
  }

  function handleUndoLastAction() {
    if (!undoToast) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    const restoredId = undoToast.itemId;
    const prevStatus = undoToast.previousStatus;
    setItems((prev) => {
      const next = prev.map((item) =>
        item.id === restoredId ? { ...item, status: prevStatus } : item
      );
      writeSharedContent(next);
      return next;
    });
    if (UUID_RE.test(restoredId)) {
      const revertTo =
        prevStatus === "resubmitted" ? "resubmitted" : "pending";
      trackSave(
        fetch(`/api/content/${restoredId}/approvals`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ previous_status: revertTo }),
        })
      )
        .then((res) => {
          if (!res.ok) window.alert("Undo was not saved. Please reload and try again.");
        })
        .catch(() => window.alert("Undo was not saved. Check your connection."));
    }
    setFocusedItemId(restoredId);
    setUndoToast(null);
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login/client");
  }

  const otherSlidesHaveMarks = Object.entries(slideAnnotationsRef.current).some(
    ([idx, a]) =>
      Number(idx) !== carouselSlideIdx && a.lines.length + a.texts.length > 0
  );
  const hasDraftFeedback =
    otherSlidesHaveMarks ||
    lines.length > 0 ||
    texts.length > 0 ||
    voice.fullText.length > 0 ||
    typedComment.trim().length > 0;

  useEffect(() => {
    currentIdRef.current = currentItem?.id ?? null;
    hasDraftRef.current =
      hasDraftFeedback ||
      draftComments.length > 0 ||
      savedVoiceMemos.length > 0 ||
      videoDraftStrokes.length > 0;
  });

  function clearInlineDraft() {
    setActiveTool(null);
    setLines([]);
    setTexts([]);
    slideAnnotationsRef.current = {};
    voice.reset();
  }

  function toggleTool(tool: Exclude<AnnotationTool, null>) {
    if (
      activeTool === "draw" &&
      videoSessionTimestamp !== null &&
      videoDraftStrokes.length > 0
    ) {
      handleSaveVideoAnnotationSession();
    }
    setActiveTool((prev) => {
      const next = prev === tool ? null : tool;
      if (
        next &&
        currentItem?.media_type === "video" &&
        feedViewMode === "standard"
      ) {
        const vid = videoRef.current;
        if (vid && !vid.paused) {
          vid.pause();
          setIsPaused(true);
        }
      }
      return next;
    });
  }

  function handleEraseVideoAtPoint(pt: { x: number; y: number }) {
    const ERASE_RADIUS = 0.055;
    const hitsStroke = (stroke: NormalizedStroke) =>
      stroke.points.some(
        (p) => Math.hypot(p.x - pt.x, p.y - pt.y) <= ERASE_RADIUS
      );

    setVideoDraftStrokes((prev) => prev.filter((s) => !hitsStroke(s)));
    if (currentItem) {
      setVideoAnnotationsByPost((prev) => {
        const list = prev[currentItem.id] ?? [];
        const updated = list
          .map((ann) => {
            const visible =
              selectedVideoAnnotationId === ann.id ||
              isAnnotationVisibleAtTime(ann, videoTime);
            if (!visible) return ann;
            return {
              ...ann,
              strokes: ann.strokes.filter((s) => !hitsStroke(s)),
            };
          })
          .filter((ann) => ann.strokes.length > 0 || Boolean(ann.comment));
        return { ...prev, [currentItem.id]: updated };
      });
    }
    const rect = previewRef.current?.getBoundingClientRect();
    if (rect) {
      const px = pt.x * rect.width;
      const py = pt.y * rect.height;
      setTexts((prev) =>
        prev.filter((t) => {
          const visible =
            t.timestamp === undefined ||
            isAnnotationVisibleAtTime(
              { id: t.id, timestamp: t.timestamp },
              videoTime
            );
          if (!visible) return true;
          return Math.hypot(t.x - px, t.y - py) > 32;
        })
      );
    }
  }

  function handleUndo() {
    if (activeTool === "text" && texts.length > 0) {
      setTexts((prev) => prev.slice(0, -1));
      return;
    }
    if (
      currentItem?.media_type === "video" &&
      feedViewMode === "standard"
    ) {
      if (videoDraftStrokes.length > 0) {
        setVideoDraftStrokes((prev) => {
          const next = prev.slice(0, -1);
          if (next.length === 0) setVideoSessionTimestamp(null);
          return next;
        });
        return;
      }
      const saved = videoAnnotationsByPost[currentItem.id] ?? [];
      if (saved.length > 0) {
        setVideoAnnotationsByPost((prev) => {
          const list = prev[currentItem.id] ?? [];
          if (list.length === 0) return prev;
          const last = list[list.length - 1];
          const remainingStrokes = last.strokes.slice(0, -1);
          const nextList =
            remainingStrokes.length > 0 || Boolean(last.comment)
              ? [...list.slice(0, -1), { ...last, strokes: remainingStrokes }]
              : list.slice(0, -1);
          return { ...prev, [currentItem.id]: nextList };
        });
        return;
      }
    }
    if (texts.length > 0 && lines.length === 0) {
      setTexts((prev) => prev.slice(0, -1));
    } else {
      setLines((prev) => prev.slice(0, -1));
    }
  }

  function handleDragEnd(
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) {
    if (!currentItem || activeTool !== null) return;
    const flick =
      Math.abs(info.velocity.x) > 500 && Math.abs(info.offset.x) > 40
        ? Math.sign(info.offset.x)
        : 0;
    if (info.offset.x > SWIPE_THRESHOLD || flick > 0) {
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate(12);
      }
      if (hasDraftFeedback) {
        void (async () => {
          const { blob, durationSec } = await voice.stopAndGetBlob();
          const voiceLabel =
            blob && blob.size > 0
              ? `Voice note (${Math.floor(durationSec / 60)}:${(durationSec % 60).toString().padStart(2, "0")})`
              : "";
          const combined = [voiceLabel, typedComment.trim()]
            .filter(Boolean)
            .join(" · ");
          const sent = await handleFeedbackSubmit({
            comment: combined,
            lines,
            texts,
            voiceBlob: blob,
            voiceDurationSec: durationSec,
          });
          if (!sent) return;
          setTypedComment("");
          setShowCommentInput(false);
        })();
      } else {
        voice.stop();
        approveItem(currentItem);
      }
    } else if (info.offset.x < -SWIPE_THRESHOLD || flick < 0) {
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate(12);
      }
      voice.stop();
      clearInlineDraft();
      handleBack();
    }
  }

  function getNextItemId(afterId: string): string | null {
    const remaining = items.filter(
      (item) =>
        item.id !== afterId &&
        (item.status === "pending" || item.status === "resubmitted")
    );
    return remaining[0]?.id ?? null;
  }

  function approveItem(target: DemoFeedItem) {
    const prevStatus = target.status;
    const targetId = target.id;
    const targetVersionId = target.current_version_id;
    const targetTitle = target.title;
    const nextFocusId = getNextItemId(targetId);
    setItems((prev) => {
      const next = prev.map((item) =>
        item.id === targetId ? { ...item, status: "approved" as const } : item
      );
      writeSharedContent(next);
      return next;
    });
    if (UUID_RE.test(targetId) && targetVersionId && UUID_RE.test(targetVersionId)) {
      const revert = (msg: string) => {
        setItems((prev) =>
          prev.map((item) =>
            item.id === targetId ? { ...item, status: prevStatus } : item
          )
        );
        showUndoNotice(targetId, prevStatus, `Error: ${msg}`);
      };
      trackSave(
        fetch(`/api/content/${targetId}/approvals`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            version_id: targetVersionId,
            decision: "approved",
          }),
        })
      )
        .then(async (res) => {
          if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            revert(errJson.error || `Failed to save approval (${res.status})`);
          }
        })
        .catch(() => revert("Approval not saved. Check your connection."));
    }
    setConfirmApproveItem(null);
    setFocusedItemId(nextFocusId);
    clearInlineDraft();
    showUndoNotice(targetId, prevStatus, `Approved "${targetTitle}"`);
  }

  function confirmApproval() {
    if (!confirmApproveItem) return;
    approveItem(confirmApproveItem);
  }

  async function handleFeedbackSubmit(payload: {
    comment: string;
    lines: AnnotationLine[];
    texts: AnnotationText[];
    voiceBlob?: Blob | null;
    voiceDurationSec?: number;
  }): Promise<boolean> {
    const target = annotateItem ?? currentItem;
    if (!target) return false;

    const prevStatus = target.status;
    // Website marks live in page coordinates, not the visible card's
    const websiteSize =
      target.media_type === "website" ? websitePageSizeRef.current : null;

    const bySlide = {
      ...slideAnnotationsRef.current,
      [carouselSlideIdx]: { lines: payload.lines, texts: payload.texts },
    };
    const allLines = Object.entries(bySlide).flatMap(([idx, a]) =>
      a.lines.map((l) => ({ ...l, slideIndex: Number(idx) }))
    );
    const allTexts = Object.entries(bySlide).flatMap(([idx, a]) =>
      a.texts.map((t) => ({ ...t, slideIndex: Number(idx) }))
    );
    const totalMarks = allLines.length + allTexts.length;

    // Upload the voice note first: if it fails, keep the draft so the client can retry
    let voiceNotePath: string | null = null;
    let voiceNoteDurationSec: number | null = null;
    if (
      payload.voiceBlob &&
      payload.voiceBlob.size > 0 &&
      target.client_id &&
      UUID_RE.test(target.id)
    ) {
      try {
        const supabase = createClient();
        const path = `${target.client_id}/${target.id}/vm-${Date.now()}.webm`;
        const { error: upErr } = await supabase.storage
          .from("feedback-audio")
          .upload(path, payload.voiceBlob, {
            contentType: payload.voiceBlob.type || "audio/webm",
            upsert: false,
          });
        if (upErr) throw upErr;
        voiceNotePath = path;
        voiceNoteDurationSec = payload.voiceDurationSec ?? null;
      } catch {
        window.alert("Voice note could not be uploaded, so nothing was sent. Please try again.");
        return false;
      }
    }

    const noteSummary =
      payload.comment ||
      (totalMarks > 0 ? `${totalMarks} annotation(s)` : undefined);
    setItems((prev) => {
      const next = prev.map((item) =>
        item.id === target.id
          ? {
              ...item,
              status: "changes_requested" as const,
              last_feedback: noteSummary
                ? `v${item.version_number} feedback: ${noteSummary}`
                : item.last_feedback,
            }
          : item
      );
      writeSharedContent(next);
      return next;
    });
    appendSharedFeedback(target.id, {
      id: `fb-${Date.now()}`,
      content_id: target.id,
      comment: noteSummary || "Changes requested",
      annotation_count: totalMarks,
      lines: allLines,
      texts: allTexts,
      stage_width: websiteSize?.width ?? (previewRef.current?.clientWidth || 360),
      stage_height: websiteSize?.height ?? (previewRef.current?.clientHeight || 400),
      author_name: userProfile.name,
      created_at: new Date().toISOString(),
    });
    if (
      UUID_RE.test(target.id) &&
      target.current_version_id &&
      UUID_RE.test(target.current_version_id)
    ) {
      const ts =
        commentTimestamp ??
        (target.media_type === "video" && videoRef.current
          ? Number(videoRef.current.currentTime.toFixed(2))
          : null);
      if (ts !== null && payload.comment?.trim() && typeof window !== "undefined") {
        try {
          const raw = window.localStorage.getItem("vouchly_comment_timestamps_v1");
          const map = raw ? (JSON.parse(raw) as Record<string, Record<string, number>>) : {};
          map[target.id] = { ...(map[target.id] ?? {}), [payload.comment.trim()]: ts };
          window.localStorage.setItem("vouchly_comment_timestamps_v1", JSON.stringify(map));
        } catch {}
      }
      const savedVideoAnns = videoAnnotationsByPost[target.id] ?? [];
      const allVideoAnns: VideoAnnotation[] =
        videoDraftStrokes.length > 0 && videoSessionTimestamp !== null
          ? [
              ...savedVideoAnns,
              {
                id: `vann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                timestamp: videoSessionTimestamp,
                formattedTime: formatTimestamp(videoSessionTimestamp),
                strokes: videoDraftStrokes,
                createdAt: new Date().toISOString(),
              },
            ]
          : savedVideoAnns;
      const hasAnyAnnotation = totalMarks > 0 || allVideoAnns.length > 0;

      const revert = (msg: string) => {
        setItems((prev) =>
          prev.map((item) =>
            item.id === target.id ? { ...item, status: prevStatus } : item
          )
        );
        showUndoNotice(target.id, prevStatus, `Error: ${msg}`);
      };
      trackSave(fetch(`/api/content/${target.id}/approvals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version_id: target.current_version_id,
          decision: "changes_requested",
          comment: noteSummary,
          voice_note_path: voiceNotePath,
          voice_note_duration_sec: voiceNoteDurationSec,
          annotation_data:
            hasAnyAnnotation
              ? {
                stageWidth: websiteSize?.width ?? (previewRef.current?.clientWidth || 360),
                stageHeight: websiteSize?.height ?? (previewRef.current?.clientHeight || 450),
                slide_index: carouselSlideIdx,
                timestamp_seconds: ts,
                shapes: [
                  ...allLines.map((l) => ({
                    slide_index: l.slideIndex,
                    type: "freehand" as const,
                    points: l.points,
                    stroke: l.color,
                    strokeWidth: l.strokeWidth ?? 3.5,
                    timestamp: l.timestamp,
                  })),
                  ...allTexts.map((t) => ({
                    slide_index: t.slideIndex,
                    id: t.id,
                    type: "pin" as const,
                    x: t.x,
                    y: t.y,
                    stroke: t.color,
                    label: t.text,
                    timestamp: t.timestamp,
                  })),
                ],
                ...(allVideoAnns.length > 0 ? { video_annotations: allVideoAnns } : {}),
              }
              : ts !== null
                ? {
                    stageWidth: websiteSize?.width ?? (previewRef.current?.clientWidth || 360),
                    stageHeight: websiteSize?.height ?? (previewRef.current?.clientHeight || 450),
                    slide_index: carouselSlideIdx,
                    timestamp_seconds: ts,
                    shapes: [],
                  }
                : null,
        }),
      }))
        .then(async (res) => {
          if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            revert(errJson.error || `Failed to save feedback (${res.status})`);
          }
        })
        .catch(() => revert("Feedback not sent. Check your connection."));
    }
    const nextFocusId = getNextItemId(target.id);
    setAnnotateItem(null);
    setFocusedItemId(nextFocusId);
    clearInlineDraft();
    showUndoNotice(target.id, prevStatus, `Changes sent for "${target.title}"`);
    return true;
  }

  return (
    <main
      className={`relative mx-auto flex h-[100dvh] max-w-md flex-col overflow-hidden transition-colors duration-200 [--nav-clearance:max(6.25rem,calc(env(safe-area-inset-bottom)+5.75rem))] ${
        activeTab === "feed" || activeTab === "approved" || activeTab === "approved_posts" || activeTab === "search"
          ? "px-0 pt-0 pb-0"
          : `px-4 pt-[max(0.75rem,calc(env(safe-area-inset-top)+0.5rem))] pb-[max(1rem,env(safe-area-inset-bottom))]`
      } ${
        isLight ? "bg-neutral-50 text-neutral-950" : "bg-black text-white"
      }`}
    >
      {/* Post-Login Welcome Screen (shown once per session before Home) */}
      <AnimatePresence>
        {showWelcomeScreen && (
          <motion.div
            key="welcome-screen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-50 mx-auto flex w-full max-w-md flex-col items-center justify-center bg-[#1D3457] px-4 font-[family-name:var(--font-quicksand)]"
          >
            {/* Mascot, Copy & Button grouped with fixed spacing across all phones */}
            <div className="flex w-full flex-col items-center">
              <div className="relative flex items-center justify-center">
                {/* Top-left medium 4-point white sparkle */}
                <motion.svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  animate={{
                    y: [6, -12, 6],
                    x: [0, -4, 2, 0],
                    opacity: [0.35, 1, 0.35],
                    scale: [0.8, 1.15, 0.8],
                    rotate: [-6, 10, -6],
                  }}
                  transition={{
                    duration: 3.1,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="pointer-events-none absolute top-[27.8%] left-[19%] -mt-[7px] -ml-[7px] h-3.5 w-3.5 text-white"
                  fill="currentColor"
                >
                  <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
                </motion.svg>

                {/* Top-left tiny white sparkle */}
                <motion.svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  animate={{
                    y: [4, -10, 4],
                    x: [0, 3, -2, 0],
                    opacity: [0.25, 0.95, 0.25],
                    scale: [0.75, 1.2, 0.75],
                  }}
                  transition={{
                    duration: 2.6,
                    delay: 0.4,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="pointer-events-none absolute top-[34.8%] left-[23.8%] -mt-[3px] -ml-[3px] h-1.5 w-1.5 text-white"
                  fill="currentColor"
                >
                  <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
                </motion.svg>

                {/* Top-center small 4-point white sparkle */}
                <motion.svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  animate={{
                    y: [5, -14, 5],
                    x: [0, -3, 3, 0],
                    opacity: [0.35, 1, 0.35],
                    scale: [0.8, 1.18, 0.8],
                    rotate: [0, 12, 0],
                  }}
                  transition={{
                    duration: 2.9,
                    delay: 0.9,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="pointer-events-none absolute top-[16.1%] left-[42.6%] -mt-[6px] -ml-[6px] h-3 w-3 text-white"
                  fill="currentColor"
                >
                  <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
                </motion.svg>

                {/* Top-right large 4-point white sparkle */}
                <motion.svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  animate={{
                    y: [8, -14, 8],
                    x: [0, 4, -3, 0],
                    opacity: [0.45, 1, 0.45],
                    scale: [0.84, 1.18, 0.84],
                    rotate: [6, -12, 6],
                  }}
                  transition={{
                    duration: 3.4,
                    delay: 0.6,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="pointer-events-none absolute top-[18.5%] left-[73.6%] -mt-[11px] -ml-[11px] h-[22px] w-[22px] text-white"
                  fill="currentColor"
                >
                  <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
                </motion.svg>

                {/* Far-right small 4-point white sparkle */}
                <motion.svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  animate={{
                    y: [5, -11, 5],
                    x: [0, -3, 2, 0],
                    opacity: [0.3, 0.95, 0.3],
                    scale: [0.78, 1.2, 0.78],
                    rotate: [-8, 8, -8],
                  }}
                  transition={{
                    duration: 2.7,
                    delay: 1.3,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="pointer-events-none absolute top-[27.8%] left-[83.9%] -mt-[5px] -ml-[5px] h-[11px] w-[11px] text-white"
                  fill="currentColor"
                >
                  <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
                </motion.svg>

                {/* Okapi Mascot Sticker */}
                <motion.img
                  src="/okapi-mascot-sticker.webp"
                  alt="Okapi"
                  draggable={false}
                  initial={{ scale: 0.9, y: 12 }}
                  animate={{ scale: 1, y: 0 }}
                  transition={{ type: "spring", stiffness: 280, damping: 22 }}
                  className="relative z-10 h-auto w-[300px] max-w-none object-contain select-none drop-shadow-[0_14px_24px_rgba(10,20,38,0.28)]"
                />
              </div>

              {/* Centered Copy */}
              <div className="-mt-2 text-center">
                <p className="text-[20px] font-semibold tracking-tight text-white">
                  You have
                </p>
                {isLoadingFeed && (knownPendingCount === null || knownPendingCount === 0) ? (
                  <div className="mx-auto my-5 h-[92px] w-16 animate-pulse rounded-2xl bg-[#F97216]/25" />
                ) : (
                  <motion.p
                    key={isLoadingFeed ? knownPendingCount : allPendingItems.length}
                    initial={{ scale: 0.85, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 360, damping: 24 }}
                    className="my-5 text-[92px] leading-none font-bold tracking-tight text-[#F97216] tabular-nums"
                  >
                    {isLoadingFeed ? knownPendingCount : allPendingItems.length}
                  </motion.p>
                )}
                <p className="text-[22px] leading-[1.3] font-semibold tracking-tight text-white">
                  creative{(isLoadingFeed ? knownPendingCount : allPendingItems.length) === 1 ? "" : "s"} needed
                  <br />
                  for approval
                </p>
              </div>

              {/* Full-Width Vibrant Orange Pill Continue Button */}
              <button
                type="button"
                onClick={() => {
                  try {
                    window.sessionStorage.setItem("vouchly_welcome_seen", "1");
                  } catch {
                    // ignore
                  }
                  setShowWelcomeScreen(false);
                }}
                className="mt-14 h-[54px] w-full shrink-0 rounded-full bg-[#F97216] text-[17px] font-bold text-white shadow-[0_10px_24px_rgba(249,114,22,0.3)] transition hover:bg-[#ea580c] active:scale-[0.98] cursor-pointer"
              >
                Continue
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Top Bar: hidden on Home, Approved, and Search pages; Overlay on Feed; Standard on Profile */}
      {activeTab !== "approved" && activeTab !== "approved_posts" && activeTab !== "search" && (
        <header
          className={`flex shrink-0 items-center justify-between ${
            activeTab === "feed"
              ? "pointer-events-none absolute top-[max(1.25rem,calc(env(safe-area-inset-top)+0.75rem))] right-0 left-0 z-30 px-4"
              : "pb-3"
          }`}
        >
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back"
            className={`pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-md transition cursor-pointer ${
              isLight
                ? "bg-black/[0.06] text-neutral-900 hover:bg-black/[0.1]"
                : "bg-white/[0.1] text-white hover:bg-white/[0.16]"
            }`}
          >
            <ChevronLeft className="h-4 w-4 stroke-[2.25]" />
          </button>

          {activeTab === "feed" ? (
            <div
              role="tablist"
              aria-label="Content view mode"
              className="pointer-events-auto flex items-center gap-3"
            >
              <button
                type="button"
                role="tab"
                aria-selected={feedViewMode === "standard"}
                aria-label="Standard View"
                title="Standard View"
                onClick={() => setFeedViewMode("standard")}
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition cursor-pointer ${
                  feedViewMode === "standard"
                    ? isLight
                      ? "bg-black/[0.06] text-neutral-950"
                      : "bg-white/[0.14] text-white"
                    : isLight
                      ? "text-neutral-700 hover:bg-black/[0.04] hover:text-neutral-950"
                      : "text-neutral-400 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                <GalleryVerticalEnd className="h-5 w-5 stroke-[1.9]" />
              </button>
              <span
                aria-hidden="true"
                className={`h-5 w-px ${
                  isLight ? "bg-neutral-900/35" : "bg-white/25"
                }`}
              />
              <button
                type="button"
                role="tab"
                aria-selected={feedViewMode === "grid"}
                aria-label="Grid View"
                title="Grid View"
                onClick={() => {
                  setActiveTool(null);
                  setFeedViewMode("grid");
                }}
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition cursor-pointer ${
                  feedViewMode === "grid"
                    ? isLight
                      ? "bg-black/[0.06] text-neutral-950"
                      : "bg-white/[0.14] text-white"
                    : isLight
                      ? "text-neutral-700 hover:bg-black/[0.04] hover:text-neutral-950"
                      : "text-neutral-400 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                <Grip className="h-5 w-5 stroke-[2]" />
              </button>
            </div>
          ) : (
            <span
              className={`text-[15px] font-semibold tracking-tight ${
                isLight ? "text-neutral-950" : "text-white"
              }`}
            >
              Profile
            </span>
          )}

          {activeTab === "feed" && activeTool ? (
            <button
              type="button"
              onClick={() => {
                if (videoSessionTimestamp !== null && videoDraftStrokes.length > 0) {
                  handleSaveVideoAnnotationSession();
                } else {
                  setActiveTool(null);
                }
              }}
              className={`pointer-events-auto px-2 py-1 text-[15px] font-semibold transition cursor-pointer ${
                currentItem?.media_type === "video" && feedViewMode === "standard"
                  ? "text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)] hover:opacity-80"
                  : isLight
                    ? "text-neutral-950 hover:opacity-70"
                    : "text-white hover:opacity-80"
              }`}
            >
              Done
            </button>
          ) : (
            <div className="h-10 w-10" aria-hidden="true" />
          )}
        </header>
      )}

      {activeTab === "feed" && (
        <motion.div
          key="feed-view"
          initial={{ opacity: 0, scale: 0.96, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 380, damping: 30 }}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <section className="flex min-h-0 flex-1 flex-col">
            {isLoadingFeed ? (
              <div
                aria-busy="true"
                aria-label="Loading review feed"
                className="flex min-h-0 flex-1 animate-pulse flex-col overflow-hidden rounded-[28px] bg-[#121212]"
              >
                <div className="min-h-0 flex-1 bg-white/[0.04]" />
                <div className="flex items-center justify-between gap-3 p-4">
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-2/3 rounded bg-white/[0.08]" />
                    <div className="h-3 w-1/3 rounded bg-white/[0.05]" />
                  </div>
                  <div className="h-8 w-8 rounded-full bg-white/[0.08]" />
                </div>
              </div>
            ) : currentItem ? (
              /* Full-bleed native hero card with behind-card SEND / CANCEL pills */
              <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
                <div className="pointer-events-none absolute inset-0 flex items-center justify-between px-6">
                  <motion.div
                    style={{ opacity: approveStampOpacity }}
                    className="flex items-center gap-2 rounded-full bg-yellow-400/25 px-4 py-2 text-xs font-bold tracking-wider text-yellow-600 ring-1 ring-yellow-500/50"
                  >
                    SEND FEEDBACK
                  </motion.div>
                  <motion.div
                    style={{ opacity: changesStampOpacity }}
                    className="flex items-center gap-2 rounded-full bg-rose-500/20 px-4 py-2 text-xs font-bold tracking-wider text-rose-500 ring-1 ring-rose-500/40"
                  >
                    CANCEL
                  </motion.div>
                </div>
                <motion.article
                key={currentItem.id}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 320, damping: 30 }}
                style={{ x: dragX, rotate: cardRotate, willChange: "transform" }}
                drag={isLocked || activeTool || zoomScale > 1 || isDraggingText ? false : "x"}
                dragDirectionLock
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.85}
                dragTransition={{ bounceStiffness: 450, bounceDamping: 34 }}
                onDragEnd={handleDragEnd}
                whileDrag={{ scale: 0.985 }}
                className={`relative flex min-h-0 flex-1 flex-col overflow-hidden transition-colors ${
                  isLight
                    ? "bg-white"
                    : "bg-[#121212]"
                } ${
                  activeTool
                    ? "cursor-default"
                    : "cursor-grab active:cursor-grabbing"
                }`}
              >
                {/* Subtle yellow / red color wash while dragging */}
                <motion.div
                  style={{ opacity: approveStampOpacity }}
                  className="pointer-events-none absolute inset-0 z-30 bg-yellow-400/15"
                />
                <motion.div
                  style={{ opacity: changesStampOpacity }}
                  className="pointer-events-none absolute inset-0 z-30 bg-rose-500/15"
                />

                {/* Full-bleed media preview (smoothly shrinks & expands with layout spring) */}
                <motion.div
                  layout
                  transition={{ type: "spring", stiffness: 520, damping: 42, mass: 0.8 }}
                  ref={previewRef}
                  onClick={() => {
                    if (captionExpanded) {
                      setCaptionExpanded(false);
                    } else if (
                      currentItem.media_type === "video" &&
                      feedViewMode === "standard" &&
                      !activeTool
                    ) {
                      toggleVideoPlayback();
                      revealVideoControlsTemporarily();
                    }
                  }}
                  className={`relative flex min-h-0 flex-col overflow-hidden ${
                    isLight ? "bg-neutral-100" : "bg-black"
                  } ${
                    captionExpanded
                      ? "mx-auto my-2.5 h-[36%] w-[62%] shrink-0 cursor-pointer rounded-2xl shadow-lg"
                      : "h-full w-full flex-1"
                  }`}
                >
                  {/* 0. Grid View vs Standard View with smooth animated transition */}
                  <AnimatePresence mode="wait" initial={false}>
                  {feedViewMode === "grid" ? (
                    <motion.div
                      key="grid-view-panel"
                      initial={{ opacity: 0, scale: 0.96, y: 8 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96, y: -8 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      onPointerDown={(e) => {
                        if (!activeTool) e.stopPropagation();
                      }}
                      className={`flex h-full w-full flex-col pt-[calc(5rem+env(safe-area-inset-top))] ${
                        isLight ? "bg-neutral-50" : "bg-black"
                      }`}
                    >
                      <ApprovedGridView
                        items={items}
                        isLight={isLight}
                        isLoading={isLoadingFeed}
                        onSelectItem={(item) => {
                          clearInlineDraft();
                          setFocusedItemId(item.id);
                          setFeedViewMode("standard");
                        }}
                      />
                    </motion.div>
                  ) : (
                    <motion.div
                      key="standard-view-panel"
                      initial={{ opacity: 0, scale: 0.97, y: 8 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.97, y: -8 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="relative h-full w-full flex-1"
                    >
                  {currentItem.media_type === "website" && currentItem.media_url ? (
                    <WebsiteScrollAnnotator
                      postId={currentItem.id}
                      title={currentItem.title}
                      activeTool={activeTool}
                      color={inkColor}
                      lines={lines}
                      texts={texts}
                      onLinesChange={setLines}
                      onTextsChange={setTexts}
                      onTextDragStateChange={setIsDraggingText}
                      onPageSizeChange={(size) => {
                        websitePageSizeRef.current = size;
                      }}
                    />
                  ) : currentItem.media_type === "video" && currentItem.media_url ? (
                    <>
                      <video
                        ref={videoRef}
                        key={currentItem.media_url}
                        src={currentItem.media_url}
                        poster={
                          currentItem.poster_url ||
                          "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
                        }
                        preload="auto"
                        autoPlay
                        loop
                        muted={isMuted}
                        playsInline
                        onLoadedMetadata={(e) =>
                          setVideoDuration(e.currentTarget.duration || 0)
                        }
                        onTimeUpdate={(e) =>
                          setVideoTime(e.currentTarget.currentTime || 0)
                        }
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                      />
                      {/* Reels-style center Speaker (above) + Rewind / Play-Pause / Fast-Forward cluster (fades out after 3s) */}
                      {!captionExpanded && !activeTool && (
                        <div
                          className={`pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 transition-opacity duration-500 ease-out ${
                            showVideoControls ? "opacity-100" : "opacity-0"
                          }`}
                        >
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              setIsMuted((m) => !m);
                              revealVideoControlsTemporarily();
                            }}
                            aria-label={isMuted ? "Unmute video" : "Mute video"}
                            title={isMuted ? "Unmute" : "Mute"}
                            className={`flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-black/65 active:scale-95 cursor-pointer ${
                              showVideoControls ? "pointer-events-auto" : "pointer-events-none"
                            }`}
                          >
                            {isMuted ? (
                              <VolumeX className="h-4 w-4" />
                            ) : (
                              <Volume2 className="h-4 w-4" />
                            )}
                          </button>

                          <div className="flex items-center justify-center gap-5">
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              const v = videoRef.current;
                              if (v) {
                                const next = Math.max(0, v.currentTime - 3);
                                v.currentTime = next;
                                setVideoTime(next);
                              }
                              revealVideoControlsTemporarily();
                            }}
                            aria-label="Rewind 3 seconds"
                            title="Rewind 3s"
                            className={`relative flex h-12 w-12 items-center justify-center rounded-full bg-black/45 text-white ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-black/65 active:scale-95 cursor-pointer ${
                              showVideoControls ? "pointer-events-auto" : "pointer-events-none"
                            }`}
                          >
                            <RotateCcw className="h-6 w-6 stroke-[1.9]" />
                            <span className="pointer-events-none absolute mt-[1px] text-[9px] font-bold leading-none tabular-nums">
                              3
                            </span>
                          </button>

                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleVideoPlayback();
                              revealVideoControlsTemporarily();
                            }}
                            aria-label={isPaused ? "Play video" : "Pause video"}
                            title={isPaused ? "Play" : "Pause"}
                            className={`flex h-16 w-16 items-center justify-center rounded-full bg-black/50 text-white ring-1 ring-white/25 backdrop-blur-sm transition hover:bg-black/70 active:scale-95 cursor-pointer ${
                              showVideoControls ? "pointer-events-auto" : "pointer-events-none"
                            }`}
                          >
                            {isPaused ? (
                              <Play className="h-7 w-7 translate-x-0.5 fill-current" />
                            ) : (
                              <Pause className="h-7 w-7 fill-current" />
                            )}
                          </button>

                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              const v = videoRef.current;
                              if (v) {
                                const next = Math.min(
                                  v.duration || v.currentTime + 3,
                                  v.currentTime + 3
                                );
                                v.currentTime = next;
                                setVideoTime(next);
                              }
                              revealVideoControlsTemporarily();
                            }}
                            aria-label="Fast forward 3 seconds"
                            title="Fast forward 3s"
                            className={`relative flex h-12 w-12 items-center justify-center rounded-full bg-black/45 text-white ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-black/65 active:scale-95 cursor-pointer ${
                              showVideoControls ? "pointer-events-auto" : "pointer-events-none"
                            }`}
                          >
                            <RotateCw className="h-6 w-6 stroke-[1.9]" />
                            <span className="pointer-events-none absolute mt-[1px] text-[9px] font-bold leading-none tabular-nums">
                              3
                            </span>
                          </button>
                          </div>
                        </div>
                      )}
                    </>
                  ) : currentItem.platform === "blog" ? (
                    /* 2. Authentic Blog Article preview */
                    <div className="pointer-events-none flex h-full w-full flex-col bg-zinc-950 text-left">
                      <div className="flex shrink-0 items-center gap-1.5 border-b border-zinc-800 bg-zinc-900/90 px-3 py-2 text-[10px] text-zinc-400">
                        <span className="h-2 w-2 rounded-full bg-zinc-700" />
                        <span className="h-2 w-2 rounded-full bg-zinc-700" />
                        <span className="h-2 w-2 rounded-full bg-zinc-700" />
                        <span className="ml-1.5 truncate rounded bg-zinc-950 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                          {currentItem.brand_name ?? "yourbrand.com/blog"}
                        </span>
                      </div>
                      <div className="h-32 w-full shrink-0 overflow-hidden bg-zinc-900">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={currentItem.media_url}
                          alt={currentItem.title}
                          draggable={false}
                          className="h-full w-full select-none object-cover"
                        />
                      </div>
                      <div className="flex flex-1 flex-col gap-2 overflow-hidden p-4 pr-16">
                        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                          <span>Blog Article</span>
                          <span className="text-zinc-600">·</span>
                          <span className="text-zinc-400">
                            {currentItem.read_time ?? "3 min read"}
                          </span>
                          <span className="text-zinc-600">·</span>
                          <span className="text-zinc-400">
                            v{currentItem.version_number}
                          </span>
                        </div>
                        <h3 className="text-base leading-snug font-bold text-zinc-50">
                          {currentItem.title}
                        </h3>
                        <div className="space-y-1.5 text-xs leading-relaxed text-zinc-300">
                          {(currentItem.blog_excerpt ?? [currentItem.caption ?? ""]).map(
                            (para, idx) => (
                              <p key={idx} className="line-clamp-2">
                                {para}
                              </p>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  ) : currentItem.platform === "linkedin" ? (
                    /* 3. Authentic LinkedIn Post preview */
                    <div className="pointer-events-none flex h-full w-full flex-col bg-[#1b1f23] text-left">
                      <div className="flex shrink-0 items-center gap-3 px-4 pt-4 pb-2">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 text-xs font-bold text-sky-300">
                          {(currentItem.brand_name ?? "GL").slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0 pr-14">
                          <p className="truncate text-xs font-semibold text-zinc-100">
                            {currentItem.brand_name ?? "Brand Page"}
                          </p>
                          <p className="text-[10px] text-zinc-400">
                            Company Update · v{currentItem.version_number} · Public
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 px-4 pb-3 pr-16">
                        <p className="text-xs font-semibold text-zinc-100">
                          {currentItem.title}
                        </p>
                        {currentItem.caption && (
                          <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-zinc-300">
                            {currentItem.caption}
                          </p>
                        )}
                      </div>
                      <div className="min-h-0 flex-1 overflow-hidden bg-zinc-900">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={currentItem.media_url}
                          alt={currentItem.title}
                          draggable={false}
                          className="h-full w-full select-none object-cover"
                        />
                      </div>
                      <div className="flex shrink-0 items-center justify-around border-t border-zinc-800/90 px-3 py-2 text-[10px] font-medium text-zinc-400">
                        <span>Like</span>
                        <span>Comment</span>
                        <span>Repost</span>
                        <span>Send</span>
                      </div>
                    </div>
                  ) : (
                    /* 4. Authentic clean Instagram Post preview (full image, profile + audio below) */
                    <div
                      className={`${activeTool ? "pointer-events-none " : ""}flex h-full w-full flex-col text-left ${
                        isLight ? "bg-white" : "bg-black"
                      }`}
                    >
                      <div
                        onWheel={(e) => {
                          if (activeTool !== null) return;
                          e.preventDefault();
                          e.stopPropagation();
                          setZoomScale((prev) => {
                            const next = prev - e.deltaY * 0.0025;
                            return Math.min(3.5, Math.max(1, Number(next.toFixed(2))));
                          });
                        }}
                        onTouchStart={(e) => {
                          if (e.touches.length === 2) {
                            const dx = e.touches[0].clientX - e.touches[1].clientX;
                            const dy = e.touches[0].clientY - e.touches[1].clientY;
                            pinchStartRef.current = {
                              dist: Math.hypot(dx, dy),
                              scale: zoomScale,
                            };
                          }
                        }}
                        onTouchMove={(e) => {
                          if (e.touches.length === 2 && pinchStartRef.current) {
                            e.stopPropagation();
                            const dx = e.touches[0].clientX - e.touches[1].clientX;
                            const dy = e.touches[0].clientY - e.touches[1].clientY;
                            const dist = Math.hypot(dx, dy);
                            if (pinchStartRef.current.dist > 0) {
                              const next =
                                pinchStartRef.current.scale *
                                (dist / pinchStartRef.current.dist);
                              setZoomScale(
                                Math.min(3.5, Math.max(1, Number(next.toFixed(2))))
                              );
                            }
                          }
                        }}
                        onTouchEnd={() => {
                          pinchStartRef.current = null;
                        }}
                        onDoubleClick={() => {
                          if (activeTool !== null) return;
                          setZoomScale((prev) => {
                            const next = prev > 1.1 ? 1 : 2.2;
                            if (next === 1) setPanOffset({ x: 0, y: 0 });
                            return next;
                          });
                        }}
                        onPointerDown={(e) => {
                          if (activeTool !== null || zoomScale <= 1) return;
                          e.stopPropagation();
                          e.currentTarget.setPointerCapture(e.pointerId);
                          panDragRef.current = {
                            startX: e.clientX,
                            startY: e.clientY,
                            originX: panOffset.x,
                            originY: panOffset.y,
                          };
                          setIsPanning(true);
                        }}
                        onPointerMove={(e) => {
                          if (!panDragRef.current || zoomScale <= 1) return;
                          e.stopPropagation();
                          const rect = e.currentTarget.getBoundingClientRect();
                          const maxX = (rect.width * (zoomScale - 1)) / 2;
                          const maxY = (rect.height * (zoomScale - 1)) / 2;
                          const nextX =
                            panDragRef.current.originX +
                            (e.clientX - panDragRef.current.startX);
                          const nextY =
                            panDragRef.current.originY +
                            (e.clientY - panDragRef.current.startY);
                          setPanOffset({
                            x: Math.max(-maxX, Math.min(maxX, nextX)),
                            y: Math.max(-maxY, Math.min(maxY, nextY)),
                          });
                        }}
                        onPointerUp={(e) => {
                          if (panDragRef.current) {
                            e.stopPropagation();
                            panDragRef.current = null;
                            setIsPanning(false);
                          }
                        }}
                        onPointerCancel={() => {
                          panDragRef.current = null;
                          setIsPanning(false);
                        }}
                        className={`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden ${
                          zoomScale > 1 && !activeTool
                            ? isPanning
                              ? "cursor-grabbing touch-none"
                              : "cursor-grab touch-none"
                            : ""
                        } ${isLight ? "bg-neutral-100" : "bg-black"}`}
                      >
                        {(() => {
                          const slides =
                            currentItem.media_urls && currentItem.media_urls.length > 0
                              ? currentItem.media_urls
                              : currentItem.media_url
                                ? [currentItem.media_url]
                                : [];
                          const safeIdx = Math.min(carouselSlideIdx, Math.max(0, slides.length - 1));
                          const activeSlideUrl = slides[safeIdx] ?? "";
                          return activeSlideUrl ? (
                            <>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={activeSlideUrl}
                                alt={currentItem.title}
                                draggable={false}
                                style={{
                                  transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomScale})`,
                                  transition:
                                    isPanning || pinchStartRef.current
                                      ? "none"
                                      : "transform 160ms ease-out",
                                }}
                                className="h-full w-full select-none object-contain"
                              />
                              {slides.length > 1 && (
                                <>
                                  <span className="pointer-events-none absolute top-3 right-3 z-20 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
                                    {safeIdx + 1} / {slides.length}
                                  </span>
                                  {safeIdx > 0 && (
                                    <button
                                      type="button"
                                      onPointerDown={(e) => e.stopPropagation()}
                                      onDoubleClick={(e) => e.stopPropagation()}
                                      onClick={() => setCarouselSlideIdx((i) => Math.max(0, i - 1))}
                                      className="absolute left-2.5 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm transition hover:bg-black/80 cursor-pointer"
                                      aria-label="Previous slide"
                                    >
                                      ‹
                                    </button>
                                  )}
                                  {safeIdx < slides.length - 1 && (
                                    <button
                                      type="button"
                                      onPointerDown={(e) => e.stopPropagation()}
                                      onDoubleClick={(e) => e.stopPropagation()}
                                      onClick={() =>
                                        setCarouselSlideIdx((i) => Math.min(slides.length - 1, i + 1))
                                      }
                                      className="absolute right-2.5 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm transition hover:bg-black/80 cursor-pointer"
                                      aria-label="Next slide"
                                    >
                                      ›
                                    </button>
                                  )}
                                  <div className="pointer-events-auto absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 backdrop-blur-sm">
                                    {slides.map((_, idx) => (
                                      <button
                                        key={idx}
                                        type="button"
                                        onPointerDown={(e) => e.stopPropagation()}
                                        onDoubleClick={(e) => e.stopPropagation()}
                                        onClick={() => setCarouselSlideIdx(idx)}
                                        aria-label={`Slide ${idx + 1}`}
                                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                                          idx === safeIdx
                                            ? "w-3 bg-white"
                                            : "w-1.5 bg-white/45 hover:bg-white/75"
                                        }`}
                                      />
                                    ))}
                                  </div>
                                </>
                              )}
                            </>
                          ) : (
                            <div className="flex flex-col items-center justify-center gap-2 text-neutral-500">
                              <ImageIcon className="h-8 w-8 opacity-60" />
                              <span className="text-xs">No media attached</span>
                            </div>
                          );
                        })()}
                        {zoomScale > 1.05 && (
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() => setZoomScale(1)}
                            className="absolute bottom-3 left-1/2 z-30 -translate-x-1/2 rounded-full bg-black/75 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-md transition hover:bg-black cursor-pointer"
                          >
                            {Math.round(zoomScale * 100)}% · Reset
                          </button>
                        )}
                        {currentItem.music_url && (
                          <div
                            onPointerDown={(e) => e.stopPropagation()}
                            className="absolute bottom-5 right-4 z-20"
                          >
                            <audio
                              key={currentItem.music_url}
                              src={currentItem.music_url}
                              autoPlay
                              loop
                              onLoadedMetadata={(e) => {
                                const start = currentItem.music_start_time ?? 0;
                                if (start > 0 && Number.isFinite(e.currentTarget.duration)) {
                                  e.currentTarget.currentTime = Math.min(start, e.currentTarget.duration);
                                }
                              }}
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                const audio = e.currentTarget.parentElement?.querySelector("audio");
                                if (!audio) return;
                                if (audio.paused) {
                                  void audio.play();
                                } else {
                                  audio.pause();
                                }
                              }}
                              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-xs text-white backdrop-blur-md transition hover:bg-black/80 cursor-pointer"
                              title={currentItem.music_title ? `Play / Pause: ${currentItem.music_title}` : "Play / Pause music"}
                              aria-label="Toggle music"
                            >
                              ♪
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                    </motion.div>
                  )}
                  </AnimatePresence>

                  {currentItem.media_type === "video" &&
                  currentItem.media_url &&
                  feedViewMode === "standard" && (
                    <VideoDrawingOverlay
                      isDrawActive={activeTool === "draw"}
                      isEraserActive={activeTool === "eraser"}
                      color={inkColor}
                      strokeWidth={videoStrokeWidth}
                      currentTime={videoTime}
                      isPaused={isPaused}
                      draftStrokes={videoDraftStrokes}
                      savedAnnotations={
                        videoAnnotationsByPost[currentItem.id] ?? []
                      }
                      selectedAnnotationId={selectedVideoAnnotationId}
                      onAutoPauseAndLock={handleVideoAutoPauseAndLock}
                      onAddDraftStroke={(stroke) =>
                        setVideoDraftStrokes((prev) => [...prev, stroke])
                      }
                      onEraseAtPoint={handleEraseVideoAtPoint}
                    />
                  )}

                  {currentItem.media_type !== "website" && (
                  <PreviewAnnotationCanvas
                    activeTool={
                      currentItem.media_type === "video" &&
                      feedViewMode === "standard"
                        ? activeTool === "text"
                          ? "text"
                          : null
                        : activeTool
                    }
                    color={inkColor}
                    lines={lines}
                    texts={texts}
                    onLinesChange={setLines}
                    onTextsChange={setTexts}
                    onTextDragStateChange={setIsDraggingText}
                    currentVideoTime={
                      currentItem.media_type === "video" ? videoTime : undefined
                    }
                    onDrawStart={() => {
                      const v = videoRef.current;
                      if (v && !v.paused) {
                        v.pause();
                        setIsPaused(true);
                      }
                    }}
                  />
                  )}

                  {/* Messenger-style floating icon buttons on the right (hidden while caption is expanded or in grid view) */}
                  {!captionExpanded && feedViewMode !== "grid" && (
                  <div
                    ref={micControlsRef}
                    onPointerDown={(e) => e.stopPropagation()}
                    className={`absolute top-[calc(5.75rem+env(safe-area-inset-top))] right-3 z-20 flex flex-col items-center gap-2 transition-opacity duration-200 ${
                      activeTool || voice.isListening
                        ? "opacity-100"
                        : "opacity-70 hover:opacity-100"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={
                        lines.length === 0 &&
                        texts.length === 0 &&
                        videoDraftStrokes.length === 0 &&
                        (videoAnnotationsByPost[currentItem.id]?.length ?? 0) === 0
                      }
                      aria-label="Undo"
                      title="Undo"
                      className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md transition hover:bg-black/75 disabled:opacity-35 cursor-pointer"
                    >
                      <Undo2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleTool("draw")}
                      aria-label="Draw"
                      title="Draw"
                      className={`flex h-11 w-11 items-center justify-center rounded-full backdrop-blur-md transition ${
                        activeTool === "draw"
                          ? "bg-amber-400 text-zinc-950 shadow-md"
                          : "bg-black/55 text-white hover:bg-black/75"
                      }`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleTool("text")}
                      aria-label="Add text"
                      title="Text"
                      className={`flex h-11 w-11 items-center justify-center rounded-full text-xs font-bold tracking-tight backdrop-blur-md transition ${
                        activeTool === "text"
                          ? "bg-amber-400 text-zinc-950 shadow-md"
                          : "bg-black/55 text-white hover:bg-black/75"
                      }`}
                    >
                      Aa
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleTool("eraser")}
                      aria-label="Eraser"
                      title="Eraser"
                      className={`flex h-11 w-11 items-center justify-center rounded-full backdrop-blur-md transition ${
                        activeTool === "eraser"
                          ? "bg-amber-400 text-zinc-950 shadow-md"
                          : "bg-black/55 text-white hover:bg-black/75"
                      }`}
                    >
                      <Eraser className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setShowCommentInput((v) => {
                          const next = !v;
                          if (next && currentItem.media_type === "video" && videoRef.current) {
                            videoRef.current.pause();
                            setIsPaused(true);
                            setCommentTimestamp(
                              Number(videoRef.current.currentTime.toFixed(2))
                            );
                          }
                          return next;
                        })
                      }
                      aria-label="Add comment"
                      title="Comment"
                      className={`flex h-11 w-11 items-center justify-center rounded-full backdrop-blur-md transition cursor-pointer ${
                        showCommentInput || typedComment.trim()
                          ? "bg-amber-400 text-zinc-950 shadow-md"
                          : "bg-black/55 text-white hover:bg-black/75"
                      }`}
                    >
                      <MessageSquareText className="h-4 w-4" />
                    </button>
                  </div>
                  )}

                  {/* Mute button overlay on shrunken video when caption is expanded */}
                  {captionExpanded && currentItem.media_type === "video" && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsMuted((m) => !m);
                      }}
                      aria-label={isMuted ? "Unmute video" : "Mute video"}
                      className="absolute right-2.5 bottom-2.5 z-30 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-md transition hover:bg-black/85 cursor-pointer"
                    >
                      {isMuted ? (
                        <VolumeX className="h-4 w-4" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                    </button>
                  )}

                  {/* Top-left compact stacked voice memos (saved VMs + active VM below) */}
                  {feedViewMode === "standard" &&
                    !captionExpanded &&
                    (savedVoiceMemos.length > 0 ||
                      voice.isListening ||
                      voice.isPaused ||
                      voice.audioUrl ||
                      voice.error) && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                        style={
                          savedVoiceMemos.length +
                            (voice.isListening || voice.isPaused || voice.audioUrl ? 1 : 0) >
                          4
                            ? {
                                WebkitMaskImage:
                                  "linear-gradient(to bottom, black 78%, transparent 100%)",
                                maskImage:
                                  "linear-gradient(to bottom, black 78%, transparent 100%)",
                              }
                            : undefined
                        }
                        className="absolute top-[calc(5.75rem+env(safe-area-inset-top))] left-4 z-20 flex max-h-[164px] flex-col gap-1.5 overflow-y-auto pt-1 select-none touch-pan-y [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                      >
                        {(voice.isListening || voice.isPaused || voice.audioUrl || voice.error) && (
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              if (voice.isListening) return;
                              if (voiceHoldTimerRef.current) {
                                clearTimeout(voiceHoldTimerRef.current);
                              }
                              voiceHoldTimerRef.current = setTimeout(() => {
                                if (typeof navigator !== "undefined" && "vibrate" in navigator) {
                                  navigator.vibrate(15);
                                }
                                setShowVoiceDeleteMenu(true);
                              }, 450);
                            }}
                            onPointerUp={() => {
                              if (voiceHoldTimerRef.current) {
                                clearTimeout(voiceHoldTimerRef.current);
                                voiceHoldTimerRef.current = null;
                              }
                            }}
                            onPointerLeave={() => {
                              if (voiceHoldTimerRef.current) {
                                clearTimeout(voiceHoldTimerRef.current);
                                voiceHoldTimerRef.current = null;
                              }
                            }}
                            onPointerCancel={() => {
                              if (voiceHoldTimerRef.current) {
                                clearTimeout(voiceHoldTimerRef.current);
                                voiceHoldTimerRef.current = null;
                              }
                            }}
                            onContextMenu={(e) => {
                              if (voice.isListening) return;
                              e.preventDefault();
                              setShowVoiceDeleteMenu(true);
                            }}
                            className="w-[176px] shrink-0 bg-transparent px-1 py-1 text-[11px] text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
                          >
                            {voice.error ? (
                              <p className="text-center text-rose-200">{voice.error}</p>
                            ) : voice.isListening || !voice.audioUrl ? (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={voice.toggle}
                                  aria-label="Pause recording"
                                  title="Pause recording"
                                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-neutral-950 shadow-sm transition hover:scale-105 cursor-pointer"
                                >
                                  <span className="flex items-center justify-center gap-0.5">
                                    <span className="block h-2.5 w-0.5 rounded-full bg-neutral-950" />
                                    <span className="block h-2.5 w-0.5 rounded-full bg-neutral-950" />
                                  </span>
                                </button>
                                <div className="flex h-4 flex-1 items-center justify-between gap-[2px]">
                                  {voice.waveformLevels
                                    .filter((_, i) => i % 2 === 0)
                                    .slice(0, 14)
                                    .map((h, idx) => (
                                      <span
                                        key={idx}
                                        style={{ height: `${h}%` }}
                                        className="w-[2px] rounded-full bg-white transition-[height] duration-75"
                                      />
                                    ))}
                                </div>
                                <span className="shrink-0 font-semibold tabular-nums text-white">
                                  {voice.formattedDuration}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    voiceAudioRef.current?.pause();
                                    setIsPlayingVoice(false);
                                    setVoicePlayProgress(0);
                                    voice.reset();
                                  }}
                                  aria-label="Cancel voice note"
                                  className="ml-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/15 text-[10px] text-white/80 hover:bg-white/30 cursor-pointer"
                                >
                                  ×
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <audio
                                  ref={voiceAudioRef}
                                  src={voice.audioUrl}
                                  onTimeUpdate={(e) => {
                                    const a = e.currentTarget;
                                    const dur = a.duration && Number.isFinite(a.duration) ? a.duration : 0;
                                    setVoicePlayProgress(dur > 0 ? (a.currentTime / dur) * 100 : 0);
                                  }}
                                  onEnded={() => {
                                    setIsPlayingVoice(false);
                                    setVoicePlayProgress(0);
                                  }}
                                  className="hidden"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const a = voiceAudioRef.current;
                                    if (!a) return;
                                    if (a.paused) {
                                      Object.values(savedMemoAudioRefs.current).forEach((el) => el?.pause());
                                      setPlayingSavedMemoId(null);
                                      a.play().catch(() => {});
                                      setIsPlayingVoice(true);
                                    } else {
                                      a.pause();
                                      setIsPlayingVoice(false);
                                    }
                                  }}
                                  aria-label={isPlayingVoice ? "Pause voice note" : "Play voice note"}
                                  className="flex h-6 w-6 shrink-0 items-center justify-center text-white transition hover:scale-110 cursor-pointer"
                                >
                                  {isPlayingVoice ? (
                                    <Pause className="h-3.5 w-3.5 fill-current" />
                                  ) : (
                                    <Play className="h-3.5 w-3.5 translate-x-[0.5px] fill-current" />
                                  )}
                                </button>
                                <div className="flex h-4 flex-1 items-center justify-between gap-[2px]">
                                  {voice.waveformLevels
                                    .filter((_, i) => i % 2 === 0)
                                    .slice(0, 14)
                                    .map((h, idx, arr) => {
                                      const pct = ((idx + 1) / arr.length) * 100;
                                      const active =
                                        voicePlayProgress > 0 && pct <= voicePlayProgress;
                                      return (
                                        <span
                                          key={idx}
                                          style={{ height: `${h}%` }}
                                          className={`w-[2px] rounded-full transition-colors ${
                                            active ? "bg-white" : "bg-white/75"
                                          }`}
                                        />
                                      );
                                    })}
                                </div>
                                <span className="shrink-0 font-semibold tabular-nums text-white">
                                  {voice.formattedDuration}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    voiceAudioRef.current?.pause();
                                    setIsPlayingVoice(false);
                                    setVoicePlayProgress(0);
                                    voice.reset();
                                  }}
                                  aria-label="Delete voice note"
                                  className="ml-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/15 text-[10px] text-white/80 hover:bg-white/30 cursor-pointer"
                                >
                                  ×
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {[...savedVoiceMemos].reverse().map((memo, revIdx) => {
                          const isPlayingThis = playingSavedMemoId === memo.id;
                          const hasActive =
                            voice.isListening || voice.isPaused || Boolean(voice.audioUrl);
                          const depthFromTop = revIdx + (hasActive ? 1 : 0);
                          const stackOpacity = Math.max(0.55, 1 - depthFromTop * 0.14);
                          return (
                            <motion.div
                              key={memo.id}
                              layout
                              initial={{ opacity: 0, y: -10, scale: 0.96 }}
                              animate={{
                                opacity: stackOpacity,
                                y: 0,
                                scale: 1,
                              }}
                              transition={{ type: "spring", stiffness: 420, damping: 28 }}
                              style={{ transformOrigin: "left center" }}
                              onPointerDown={(e) => e.stopPropagation()}
                              className="flex w-[176px] shrink-0 items-center gap-2 bg-transparent px-1 py-1 text-[11px] text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
                            >
                              <audio
                                ref={(el) => {
                                  savedMemoAudioRefs.current[memo.id] = el;
                                }}
                                src={memo.url}
                                onEnded={() => setPlayingSavedMemoId(null)}
                                className="hidden"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const a = savedMemoAudioRefs.current[memo.id];
                                  if (!a) return;
                                  if (a.paused) {
                                    Object.entries(savedMemoAudioRefs.current).forEach(([id, el]) => {
                                      if (id !== memo.id) el?.pause();
                                    });
                                    voiceAudioRef.current?.pause();
                                    setIsPlayingVoice(false);
                                    a.play().catch(() => {});
                                    setPlayingSavedMemoId(memo.id);
                                  } else {
                                    a.pause();
                                    setPlayingSavedMemoId(null);
                                  }
                                }}
                                aria-label={isPlayingThis ? "Pause voice note" : "Play voice note"}
                                className="flex h-6 w-6 shrink-0 items-center justify-center text-white transition hover:scale-110 cursor-pointer"
                              >
                                {isPlayingThis ? (
                                  <Pause className="h-3.5 w-3.5 fill-current" />
                                ) : (
                                  <Play className="h-3.5 w-3.5 translate-x-[0.5px] fill-current" />
                                )}
                              </button>
                              <div className="flex h-4 flex-1 items-center justify-between gap-[2px]">
                                {memo.waveform.map((h, idx) => (
                                  <span
                                    key={idx}
                                    style={{ height: `${h}%` }}
                                    className="w-[2px] rounded-full bg-white/85"
                                  />
                                ))}
                              </div>
                              <span className="shrink-0 font-semibold tabular-nums text-white">
                                {memo.formattedDuration}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  savedMemoAudioRefs.current[memo.id]?.pause();
                                  if (playingSavedMemoId === memo.id) setPlayingSavedMemoId(null);
                                  URL.revokeObjectURL(memo.url);
                                  setSavedVoiceMemos((prev) => prev.filter((m) => m.id !== memo.id));
                                }}
                                aria-label="Delete voice note"
                                className="ml-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/15 text-[10px] text-white/80 hover:bg-white/30 cursor-pointer"
                              >
                                ×
                              </button>
                            </motion.div>
                          );
                        })}
                      </div>
                    )}

                  {/* Long-press Delete popover for recorded voice note */}
                  {showVoiceDeleteMenu && (
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => setShowVoiceDeleteMenu(false)}
                      className="absolute inset-0 z-40 bg-black/25 backdrop-blur-[1px]"
                    >
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute top-[calc(9rem+env(safe-area-inset-top))] left-4 w-44 overflow-hidden rounded-2xl bg-white py-1 shadow-2xl ring-1 ring-black/10"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            voiceAudioRef.current?.pause();
                            setIsPlayingVoice(false);
                            setVoicePlayProgress(0);
                            voice.reset();
                            setShowVoiceDeleteMenu(false);
                          }}
                          className="flex w-full items-center px-4 py-3 text-left text-sm font-medium text-rose-600 transition hover:bg-neutral-100 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Bottom overlay: Mic + Send, and for videos: Reels-style overlaid profile, caption & scrubber */}
                  {!captionExpanded && feedViewMode !== "grid" && (
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    className={`absolute right-0 bottom-0 left-0 z-20 flex flex-col items-center gap-2.5 px-4 ${
                      feedViewMode === "standard"
                        ? "bg-gradient-to-t from-black/85 via-black/40 to-transparent pt-10 pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))]"
                        : "pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))]"
                    }`}
                  >
                      {/* Horizontal color palette above Record + Send when Draw or Text is active */}
                      {(activeTool === "draw" || activeTool === "text") && (
                        <div className="mb-1 flex items-center gap-2 rounded-full bg-black/75 px-3 py-2 shadow-lg ring-1 ring-white/15 backdrop-blur-md">
                          {[
                            { hex: "#f59e0b", label: "Yellow" },
                            { hex: "#ef4444", label: "Red" },
                            { hex: "#10b981", label: "Green" },
                            { hex: "#3b82f6", label: "Blue" },
                            { hex: "#ffffff", label: "White" },
                            { hex: "#000000", label: "Black" },
                          ].map((swatch) => (
                            <button
                              key={swatch.hex}
                              type="button"
                              onClick={() => setInkColor(swatch.hex)}
                              aria-label={`Color ${swatch.label}`}
                              title={swatch.label}
                              style={{ backgroundColor: swatch.hex }}
                              className={`h-5 w-5 rounded-full transition cursor-pointer ${
                                inkColor === swatch.hex
                                  ? "scale-125 ring-2 ring-white ring-offset-2 ring-offset-black"
                                  : "ring-1 ring-white/30 hover:scale-110"
                              }`}
                            />
                          ))}
                        </div>
                      )}
                      {/* Bottom-center floating Mic + Send buttons (matching feedback modal) */}
                      <div className="flex items-center gap-3">
                        <motion.button
                          type="button"
                          onClick={handleMicButtonClick}
                          whileHover={{ scale: 1.06 }}
                          whileTap={{ scale: 0.94 }}
                          transition={{ type: "spring", stiffness: 420, damping: 22 }}
                          aria-label={
                            voice.isListening
                              ? "Pause recording"
                              : voice.isPaused
                                ? "Resume recording"
                                : "Record voice feedback"
                          }
                          title={
                            voice.isListening
                              ? "Pause recording"
                              : voice.isPaused
                                ? "Resume recording"
                                : "Record voice feedback"
                          }
                          className={`flex h-12 w-12 items-center justify-center rounded-full shadow-lg transition cursor-pointer ${
                            voice.isListening
                              ? "bg-white text-neutral-950 hover:bg-neutral-100"
                              : voice.isPaused
                                ? "border-2 border-white bg-black/25 p-0.5 backdrop-blur-sm"
                                : "bg-red-500 text-white hover:bg-red-600"
                          }`}
                        >
                          {voice.isListening ? (
                            <span className="flex items-center justify-center gap-1.5">
                              <span className="block h-4 w-1.5 rounded-full bg-neutral-950" />
                              <span className="block h-4 w-1.5 rounded-full bg-neutral-950" />
                            </span>
                          ) : voice.isPaused ? (
                            <span className="block h-full w-full rounded-full bg-red-500 transition-all duration-200" />
                          ) : (
                            <Mic className="h-5 w-5" />
                          )}
                        </motion.button>
                        <button
                          type="button"
                          onClick={async () => {
                            const { blob: activeBlob, durationSec: activeDur } =
                              await voice.stopAndGetBlob();
                            const fallbackMemo =
                              savedVoiceMemos[savedVoiceMemos.length - 1] ?? null;
                            const blob =
                              activeBlob && activeBlob.size > 0
                                ? activeBlob
                                : fallbackMemo?.blob ?? null;
                            const durationSec =
                              activeBlob && activeBlob.size > 0
                                ? activeDur
                                : fallbackMemo?.durationSec ?? 0;
                            const voiceLabel =
                              blob && blob.size > 0
                                ? `Voice note (${Math.floor(durationSec / 60)}:${(durationSec % 60).toString().padStart(2, "0")})`
                                : "";
                            const draftCommentTexts = draftComments.map((c) =>
                              c.timestamp !== null
                                ? `[${formatTimestamp(c.timestamp)}] ${c.text}`
                                : c.text
                            );
                            const combined = [
                              voiceLabel,
                              ...draftCommentTexts,
                              typedComment.trim(),
                            ]
                              .filter(Boolean)
                              .join(" · ");
                            const sent = await handleFeedbackSubmit({
                              comment: combined,
                              lines,
                              texts,
                              voiceBlob: blob,
                              voiceDurationSec: durationSec,
                            });
                            if (!sent) return;
                            savedVoiceMemos.forEach((m) => URL.revokeObjectURL(m.url));
                            setSavedVoiceMemos([]);
                            setPlayingSavedMemoId(null);
                            setDraftComments([]);
                            setTypedComment("");
                            setCommentTimestamp(null);
                            setShowCommentInput(false);
                          }}
                          aria-label="Send feedback"
                          title="Send feedback"
                          className="inline-flex h-12 items-center gap-2 rounded-full border border-neutral-200 bg-white px-5 text-sm font-semibold text-neutral-900 shadow-lg transition hover:bg-neutral-100 active:scale-95 cursor-pointer"
                        >
                          <Send className="h-4 w-4" />
                          <span>Send</span>
                        </button>
                      </div>

                      {/* Reels-style overlaid Profile & Caption for both images and videos */}
                      {feedViewMode === "standard" && (
                          <div className="mt-1 w-full text-left text-white">
                            <div
                              onClick={() => setCaptionExpanded(true)}
                              className="cursor-pointer pr-10"
                            >
                              <div className="mb-1.5 flex items-center gap-2">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20 text-[11px] font-bold text-white ring-1 ring-white/35 backdrop-blur-md">
                                  {(currentItem.brand_name ?? "GL")
                                    .slice(0, 2)
                                    .toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold leading-tight text-white drop-shadow-sm">
                                    {currentItem.brand_name ?? "glowlab.ph"}
                                  </p>
                                  {currentItem.audio_label && (
                                    <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] leading-tight text-white/80">
                                      <span aria-hidden="true">♪</span>
                                      <span>{currentItem.audio_label}</span>
                                    </p>
                                  )}
                                </div>
                              </div>

                              {currentItem.caption && (() => {
                                const raw = currentItem.caption;
                                const isLong =
                                  raw.length > 145 || raw.split("\n").length > 3;
                                const previewText = isLong
                                  ? raw
                                      .replace(/\s+/g, " ")
                                      .slice(0, 138)
                                      .replace(/\s+\S*$/, "")
                                  : raw;
                                return (
                                  <p className="text-[12.5px] leading-snug text-white/95 drop-shadow-sm">
                                    {previewText}
                                    {isLong && (
                                      <span className="ml-1 font-semibold text-white/75">
                                        ... See more
                                      </span>
                                    )}
                                  </p>
                                );
                              })()}
                            </div>
                          </div>
                        )}
                    </div>
                  )}

                  {/* Edge-to-edge IG Reels progress bar pinned to the very bottom of the screen (still draggable) */}
                  {!captionExpanded &&
                    currentItem.media_type === "video" &&
                    feedViewMode === "standard" && (
                      <div
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 bottom-[env(safe-area-inset-bottom)] left-0 z-30 flex h-4 items-end"
                      >
                        <div className="h-[3px] w-full overflow-hidden bg-white/25">
                          <div
                            className="h-full bg-white transition-[width] duration-75"
                            style={{
                              width: `${
                                videoDuration > 0
                                  ? Math.min(
                                      100,
                                      (videoTime / videoDuration) * 100
                                    )
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={videoDuration || 1}
                          step={0.05}
                          value={Math.min(videoTime, videoDuration || 1)}
                          onChange={(e) => {
                            const nextTime = Number(e.target.value);
                            const v = videoRef.current;
                            if (v) v.currentTime = nextTime;
                            setVideoTime(nextTime);
                          }}
                          aria-label="Seek video"
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        />
                      </div>
                    )}
                </motion.div>

                {/* Instagram-style Bottom-Sheet Comments Drawer */}
                {showCommentInput && (
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => setShowCommentInput(false)}
                    className="fixed inset-0 z-50 mx-auto flex max-w-md flex-col justify-end bg-black/45 backdrop-blur-[1px]"
                  >
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex h-[68vh] w-full flex-col rounded-t-3xl bg-white text-left shadow-2xl"
                    >
                      {/* Centered IG-style Header */}
                      <div className="relative shrink-0 border-b border-neutral-100 px-5 py-3.5 text-center">
                        <h3 className="text-[14px] font-bold text-neutral-950">
                          Comments
                        </h3>
                        {commentTimestamp !== null && (
                          <span className="absolute top-1/2 right-5 -translate-y-1/2 rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-700">
                            {formatTimestamp(commentTimestamp)}
                          </span>
                        )}
                      </div>

                      {/* Scrollable Comments List */}
                      <div className="flex-1 overflow-y-auto px-5 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {previousComments.length === 0 && draftComments.length === 0 ? (
                          <div className="flex h-full flex-col items-center justify-center text-center">
                            <p className="text-sm font-semibold text-neutral-900">
                              No comments yet
                            </p>
                            <p className="mt-1 text-xs text-neutral-400">
                              Start the conversation below.
                            </p>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-4">
                            {previousComments.map((item) => {
                              const ageMs = Math.max(0, Date.now() - new Date(item.created_at).getTime());
                              const ageMins = Math.floor(ageMs / 60000);
                              const ageLabel =
                                ageMins < 1
                                  ? "now"
                                  : ageMins < 60
                                    ? `${ageMins}m`
                                    : ageMins < 1440
                                      ? `${Math.floor(ageMins / 60)}h`
                                      : `${Math.floor(ageMins / 1440)}d`;
                              const displayComment =
                                typeof item.timestamp_seconds === "number"
                                  ? item.comment.replace(/^\[\d+:\d{2}(?:\.\d)?\]\s*/, "")
                                  : item.comment;
                              return (
                                <div key={item.id} className="flex items-start gap-3">
                                  {userProfile.avatarUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={userProfile.avatarUrl}
                                      alt={userProfile.name}
                                      className="h-8 w-8 shrink-0 rounded-full object-cover"
                                    />
                                  ) : (
                                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-400/20 text-[11px] font-bold text-amber-700">
                                      {userProfile.name.slice(0, 2).toUpperCase()}
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-xs font-semibold text-neutral-950">
                                        {userProfile.name}
                                      </span>
                                      <span className="text-[11px] text-neutral-400">
                                        {ageLabel}
                                      </span>
                                      {typeof item.timestamp_seconds === "number" && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (videoRef.current) {
                                              videoRef.current.currentTime = item.timestamp_seconds!;
                                              videoRef.current.pause();
                                              setIsPaused(true);
                                            }
                                            setShowCommentInput(false);
                                          }}
                                          className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 hover:bg-amber-500/25 cursor-pointer"
                                        >
                                          {formatTimestamp(item.timestamp_seconds)}
                                        </button>
                                      )}
                                    </div>
                                    <p className="mt-0.5 text-[13px] leading-snug text-neutral-800">
                                      {displayComment}
                                    </p>
                                  </div>
                                </div>
                              );
                            })}
                            {draftComments.map((draft) => (
                              <div key={draft.id} className="flex items-start gap-3">
                                {userProfile.avatarUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={userProfile.avatarUrl}
                                    alt={userProfile.name}
                                    className="h-8 w-8 shrink-0 rounded-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-400/20 text-[11px] font-bold text-amber-700">
                                    {userProfile.name.slice(0, 2).toUpperCase()}
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-semibold text-neutral-950">
                                      {userProfile.name}
                                    </span>
                                    {draft.timestamp !== null && (
                                      <span className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-neutral-600">
                                        {formatTimestamp(draft.timestamp)}
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-[13px] leading-snug text-neutral-900">
                                    {draft.text}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftComments((prev) =>
                                      prev.filter((d) => d.id !== draft.id)
                                    )
                                  }
                                  aria-label="Remove draft comment"
                                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700 cursor-pointer"
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Pinned Bottom Pill Input */}
                      <div className="shrink-0 border-t border-neutral-100 bg-white px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
                        <div className="flex items-center gap-2">
                          {userProfile.avatarUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={userProfile.avatarUrl}
                              alt={userProfile.name}
                              className="h-8 w-8 shrink-0 rounded-full object-cover"
                            />
                          ) : (
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-400/20 text-[11px] font-bold text-amber-700">
                              {userProfile.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="flex flex-1 items-center rounded-full border border-neutral-200 bg-neutral-50 px-3.5 py-1.5 focus-within:border-neutral-400">
                            <input
                              type="text"
                              autoFocus
                              value={typedComment}
                              onChange={(e) => setTypedComment(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && typedComment.trim()) {
                                  e.preventDefault();
                                  setDraftComments((prev) => [
                                    ...prev,
                                    {
                                      id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                      text: typedComment.trim(),
                                      timestamp: commentTimestamp,
                                    },
                                  ]);
                                  setTypedComment("");
                                }
                              }}
                              placeholder={`Add a comment for ${currentItem.brand_name ?? "this post"}...`}
                              className="w-full bg-transparent text-[13px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
                            />
                            {typedComment.trim() && (
                              <button
                                type="button"
                                onClick={() => {
                                  const trimmed = typedComment.trim();
                                  if (!trimmed) return;
                                  setDraftComments((prev) => [
                                    ...prev,
                                    {
                                      id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                      text: trimmed,
                                      timestamp: commentTimestamp,
                                    },
                                  ]);
                                  setTypedComment("");
                                }}
                                className="ml-2 shrink-0 rounded-full bg-neutral-950 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-neutral-800 cursor-pointer"
                              >
                                Add
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Single unified caption (hidden when collapsed on video Reels overlay; shown for photos & expanded sheet) */}
                <AnimatePresence mode="popLayout" initial={false}>
                {!captionExpanded ? (
                  feedViewMode === "standard" || feedViewMode === "grid" ? null : (
                  <motion.div
                    key="caption-collapsed"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => setCaptionExpanded(true)}
                    className={`shrink-0 cursor-pointer border-t px-4 py-3 text-left ${
                      isLight
                        ? "border-black/[0.06] bg-white"
                        : "border-white/[0.06] bg-[#0e0e0e]"
                    }`}
                  >
                    {/* Profile + Instagram-style Music/Audio row above caption */}
                    <div className="mb-2 flex items-center gap-2.5">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                          isLight
                            ? "bg-neutral-900 text-white"
                            : "bg-white/15 text-white"
                        }`}
                      >
                        {(currentItem.brand_name ?? "GL")
                          .slice(0, 2)
                          .toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p
                          className={`truncate text-xs font-semibold leading-tight ${
                            isLight ? "text-neutral-950" : "text-white"
                          }`}
                        >
                          {currentItem.brand_name ?? "glowlab.ph"}
                        </p>
                        {currentItem.audio_label && (
                          <p
                            className={`mt-0.5 flex items-center gap-1 truncate text-[11px] leading-tight ${
                              isLight ? "text-neutral-500" : "text-neutral-400"
                            }`}
                          >
                            <span aria-hidden="true">♪</span>
                            <span>{currentItem.audio_label}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {currentItem.caption && (() => {
                      const raw = currentItem.caption;
                      const isLong =
                        raw.length > 145 || raw.split("\n").length > 3;
                      const previewText = isLong
                        ? raw
                            .replace(/\s+/g, " ")
                            .slice(0, 138)
                            .replace(/\s+\S*$/, "")
                        : raw;
                      return (
                        <p
                          className={`text-[13px] leading-relaxed ${
                            isLight ? "text-neutral-700" : "text-neutral-200"
                          }`}
                        >
                          {previewText}
                          {isLong && (
                            <span
                              className={`ml-1 font-medium ${
                                isLight
                                  ? "text-neutral-500 hover:text-neutral-900"
                                  : "text-neutral-400 hover:text-white"
                              }`}
                            >
                              ... See more
                            </span>
                          )}
                        </p>
                      );
                    })()}
                  </motion.div>
                  )
                ) : (
                  <motion.div
                    key="caption-expanded"
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 24 }}
                    transition={{ type: "spring", stiffness: 520, damping: 42, mass: 0.8 }}
                    onPointerDown={(e) => e.stopPropagation()}
                    className={`flex min-h-0 flex-1 flex-col rounded-t-3xl border-t px-5 pt-3 pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))] text-left ${
                      isLight
                        ? "border-black/[0.08] bg-white text-neutral-900"
                        : "border-white/[0.1] bg-[#161618] text-neutral-100"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setCaptionExpanded(false)}
                      aria-label="Collapse caption"
                      className="mx-auto mb-3 h-1 w-10 shrink-0 rounded-full bg-neutral-400/50 transition hover:bg-neutral-400 cursor-pointer"
                    />
                    <div className="mb-3 flex shrink-0 items-center gap-2.5">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          isLight
                            ? "bg-neutral-900 text-white"
                            : "bg-white/15 text-white"
                        }`}
                      >
                        {(currentItem.brand_name ?? "GL")
                          .slice(0, 2)
                          .toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p
                          className={`truncate text-sm font-semibold ${
                            isLight ? "text-neutral-950" : "text-white"
                          }`}
                        >
                          {currentItem.brand_name ?? "glowlab.ph"}
                        </p>
                        {currentItem.audio_label && (
                          <p className="truncate text-[11px] text-neutral-500">
                            ♪ {currentItem.audio_label}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      <h3
                        className={`text-sm font-bold leading-snug ${
                          isLight ? "text-neutral-950" : "text-white"
                        }`}
                      >
                        {currentItem.title}
                      </h3>
                      {currentItem.caption && (
                        <p
                          className={`text-[13px] leading-relaxed whitespace-pre-wrap ${
                            isLight ? "text-neutral-700" : "text-neutral-200"
                          }`}
                        >
                          {currentItem.caption}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => setCaptionExpanded(false)}
                        className="pt-2 text-xs font-semibold text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                      >
                        See less
                      </button>
                    </div>
                  </motion.div>
                )}
                </AnimatePresence>
              </motion.article>
              </div>
            ) : feedViewMode === "grid" ? (
              <ApprovedGridView
                items={items}
                isLight={isLight}
                isLoading={isLoadingFeed}
                onSelectItem={(item) => {
                  clearInlineDraft();
                  setFocusedItemId(item.id);
                  setFeedViewMode("standard");
                }}
              />
            ) : platformFilter !== "all" && allPendingItems.length > 0 ? (
              <div className="mx-4 my-auto flex flex-col items-center justify-center rounded-3xl border border-zinc-800 bg-zinc-900/60 p-8 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                <p className="mt-3 text-base font-semibold text-zinc-200">
                  No pending{" "}
                  {platformTabs.find((t) => t.id === platformFilter)?.label ??
                    platformFilter}{" "}
                  posts
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  You still have{" "}
                  <span className="font-semibold text-amber-300">
                    {allPendingItems.length}
                  </span>{" "}
                  post{allPendingItems.length === 1 ? "" : "s"} waiting in other
                  channels.
                </p>
                <button
                  type="button"
                  onClick={() => setPlatformFilter("all")}
                  className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-amber-400 px-5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300"
                >
                  <span>View All Pending ({allPendingItems.length})</span>
                </button>
              </div>
            ) : (
              <div className="mx-4 my-auto flex flex-col items-center justify-center rounded-3xl border border-zinc-800 bg-zinc-900/60 p-8 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                <p className="mt-3 text-base font-semibold text-zinc-200">
                  You&apos;re all caught up!
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  No pending posts left in your Supabase workspace.
                </p>
              </div>
            )}
          </section>
        </motion.div>
      )}

      {activeTab === "search" && (
        <div className={`screen-in flex min-h-0 flex-1 flex-col overflow-hidden ${isLight ? "bg-white" : "bg-[#121316]"}`}>
          {/* Deep Navy Okapi Search Hero Banner */}
          <div className="relative isolate mb-4 flex min-h-[124px] shrink-0 transform-gpu items-center overflow-hidden rounded-b-[32px] bg-[linear-gradient(125deg,#15253E_0%,#1D3457_55%,#2B4B7C_100%)] px-5 pt-[max(2rem,calc(env(safe-area-inset-top)+1rem))] pb-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_82%_32%,rgba(92,140,212,0.28),transparent_58%)]"
            />

            <div className="relative z-10 flex items-center gap-3 pr-[132px]">
              <button
                type="button"
                onClick={handleBack}
                aria-label="Back"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition hover:bg-white/25 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4 stroke-[2.25]" />
              </button>
              <div className="text-left">
                <h1 className="text-[22px] leading-[1.15] font-bold tracking-[-0.025em] text-white sm:text-[24px]">
                  Search
                </h1>
                <p className="mt-0.5 text-[12px] font-medium text-white/75">
                  Find pending &amp; approved creatives
                </p>
              </div>
            </div>

            {/* Peeking Okapi Mascot */}
            <img
              src="/okapi-banner-mascot.png"
              alt="Okapi"
              draggable={false}
              className="pointer-events-none absolute right-0 bottom-0 z-10 h-[118px] w-auto select-none sm:h-[124px]"
            />
          </div>

          <div className="mb-3 shrink-0 px-4">
            <div
              className={`grid grid-cols-2 rounded-[16px] p-1 ${
                isLight ? "bg-[#F3F4F6]" : "bg-white/[0.08]"
              }`}
            >
              {(["pending", "approved"] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  aria-pressed={searchStatus === status}
                  onClick={() => setSearchStatus(status)}
                  className={`rounded-[12px] py-[10px] text-[14px] font-medium capitalize transition cursor-pointer ${
                    searchStatus === status
                      ? isLight
                        ? "bg-[#1D3457] text-white"
                        : "bg-white text-black"
                      : isLight
                        ? "text-[#4B5563] hover:text-[#1D3457]"
                        : "text-neutral-400 hover:text-white"
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>
          <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-3 content-start gap-px overflow-y-auto pb-[max(5rem,calc(env(safe-area-inset-bottom)+4.5rem))] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {items
              .filter((it) => {
                const matchesStatus =
                  searchStatus === "approved"
                    ? it.status === "approved"
                    : it.status === "pending" || it.status === "resubmitted";
                if (!matchesStatus) return false;
                const q = searchQuery.trim().toLowerCase();
                if (!q) return true;
                return (
                  it.title.toLowerCase().includes(q) ||
                  (it.caption ?? "").toLowerCase().includes(q) ||
                  it.platform.toLowerCase().includes(q) ||
                  (it.brand_name ?? "").toLowerCase().includes(q)
                );
              })
              .map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => {
                    setFocusedItemId(it.id);
                    setActiveTab("feed");
                  }}
                  className="relative w-full cursor-pointer"
                >
                  <div className="aspect-[3/4] w-full overflow-hidden bg-neutral-900">
                  {it.media_type === "video" && it.media_url ? (
                    <video
                      src={it.media_url}
                      // Transparent poster replaces Android's gray play placeholder
                      poster={
                        it.poster_url ||
                        "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
                      }
                      autoPlay
                      loop
                      muted
                      playsInline
                      preload="auto"
                      className="h-full w-full object-cover"
                    />
                  ) : it.media_type === "website" && it.media_url ? (
                    <WebsiteThumbnail
                      postId={it.id}
                      url={it.media_url}
                      title={it.title}
                    />
                  ) : it.media_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={it.media_url}
                      alt={it.title}
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                  </div>
                  <GridTileBadge
                    isVideo={it.media_type === "video"}
                    isCarousel={(it.media_urls?.length ?? 0) > 1}
                    isWebsite={it.media_type === "website"}
                  />
                </button>
              ))}
          </div>
        </div>
      )}

      {activeTab === "approved_posts" && (
        <ApprovedCalendar
          items={approvedItems}
          isLight={isLight}
          headerTitle="Approved"
          hideBanner
          hideDayStrip
          hideViewToggle
          onGoToFeed={() => {
            setFocusedItemId(null);
            setFeedViewMode("standard");
            setActiveTab("feed");
          }}
          onSelectPost={(post) => {
            clearInlineDraft();
            setFocusedItemId(post.id);
            setFeedViewMode("standard");
            setActiveTab("feed");
          }}
          onApprovePost={(post) => {
            approveItem(post as DemoFeedItem);
          }}
          onDisapprovePost={(post) => {
            clearInlineDraft();
            setFocusedItemId(post.id);
            setFeedViewMode("standard");
            setActiveTab("feed");
          }}
        />
      )}

      {activeTab === "approved" &&
        (isLoadingFeed ? (
          <section
            aria-busy="true"
            aria-label="Loading calendar"
            className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden"
          >
            {/* Top Month + Mode Switcher Skeleton */}
            <div className="flex shrink-0 items-center justify-between px-4">
              <div
                className={`h-8 w-40 animate-pulse rounded-full ${
                  isLight ? "bg-black/[0.06]" : "bg-white/[0.06]"
                }`}
              />
              <div
                className={`h-8 w-28 animate-pulse rounded-full ${
                  isLight ? "bg-black/[0.06]" : "bg-white/[0.06]"
                }`}
              />
            </div>

            {/* Summary Strip Skeleton */}
            <div className="shrink-0 px-4">
              <div
                className={`h-9 w-full animate-pulse rounded-2xl ${
                  isLight ? "bg-black/[0.05]" : "bg-white/[0.05]"
                }`}
              />
            </div>

            {/* Horizontal Day Strip Skeleton */}
            <div className="flex shrink-0 gap-1.5 overflow-hidden px-4 py-1">
              {Array.from({ length: 7 }).map((_, idx) => (
                <div
                  key={idx}
                  className={`h-14 w-12 shrink-0 animate-pulse rounded-2xl ${
                    isLight ? "bg-black/[0.05]" : "bg-white/[0.05]"
                  }`}
                />
              ))}
            </div>

            {/* Vertical Cards Skeleton */}
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden px-4">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className={`animate-pulse rounded-[26px] p-4 ring-1 ${
                    isLight
                      ? "bg-white ring-black/[0.06]"
                      : "bg-[#121214] ring-white/[0.06]"
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <div
                      className={`h-4 w-32 rounded-full ${
                        isLight ? "bg-black/[0.07]" : "bg-white/[0.08]"
                      }`}
                    />
                    <div
                      className={`h-3.5 w-14 rounded-full ${
                        isLight ? "bg-black/[0.05]" : "bg-white/[0.06]"
                      }`}
                    />
                  </div>
                  <div
                    className={`rounded-[20px] p-3 ${
                      isLight ? "bg-neutral-50" : "bg-black/40"
                    }`}
                  >
                    <div
                      className={`aspect-[16/10] w-full rounded-2xl ${
                        isLight ? "bg-black/[0.07]" : "bg-white/[0.07]"
                      }`}
                    />
                    <div
                      className={`mt-3 h-4 w-2/3 rounded-full ${
                        isLight ? "bg-black/[0.07]" : "bg-white/[0.08]"
                      }`}
                    />
                    <div
                      className={`mt-2 h-3 w-1/2 rounded-full ${
                        isLight ? "bg-black/[0.05]" : "bg-white/[0.05]"
                      }`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : (

          <ApprovedCalendar
            items={items}
            isLight={isLight}
            hideViewToggle
            viewMode={calendarViewMode}
            onViewModeChange={updateCalendarViewMode}
            onGoToFeed={() => {
              setFocusedItemId(null);
              setFeedViewMode("standard");
              setActiveTab("feed");
            }}
            onSelectPost={(post) => {
              clearInlineDraft();
              setFocusedItemId(post.id);
              setFeedViewMode("standard");
              setActiveTab("feed");
            }}
            onApprovePost={(post) => {
              approveItem(post as DemoFeedItem);
            }}
            onDisapprovePost={(post) => {
              clearInlineDraft();
              setFocusedItemId(post.id);
              setFeedViewMode("standard");
              setActiveTab("feed");
            }}
          />
        ))}

      {activeTab === "profile" && (
        <section className="screen-in mt-2 flex-1 space-y-4 overflow-y-auto pb-[max(6.25rem,calc(env(safe-area-inset-bottom)+5.75rem))] pr-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {/* Account & Role Card */}
          <div className={`rounded-2xl border ${isLight ? "border-black/[0.08] bg-white shadow-sm" : "border-zinc-800 bg-zinc-900/70"} p-4`}>
            <div className="flex items-center gap-3">
              {userProfile.avatarUrl ? (
                
                <img
                  src={userProfile.avatarUrl}
                  alt={userProfile.name}
                  className="h-11 w-11 rounded-full border border-zinc-700 object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-400/15 text-sm font-bold text-amber-300">
                  {userProfile.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className={`truncate text-sm font-semibold ${isLight ? "text-neutral-900" : "text-zinc-100"}`}>
                    {userProfile.name}
                  </p>
                </div>
                <p className={`truncate text-xs ${isLight ? "text-neutral-500" : "text-zinc-400"}`}>
                  {userProfile.email}
                </p>
              </div>
            </div>

            {/* Quick Review Stats */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className={`rounded-xl border ${isLight ? "border-black/[0.06] bg-neutral-50" : "border-zinc-800 bg-zinc-950/70"} p-2.5 text-center`}>
                <p className={`text-base font-bold ${isLight ? "text-amber-600" : "text-amber-400"}`}>
                  {pendingItems.length}
                </p>
                <p className={`text-[10px] ${isLight ? "text-neutral-500" : "text-zinc-400"}`}>To Review</p>
              </div>
              <div className={`rounded-xl border ${isLight ? "border-black/[0.06] bg-neutral-50" : "border-zinc-800 bg-zinc-950/70"} p-2.5 text-center`}>
                <p className={`text-base font-bold ${isLight ? "text-red-500" : "text-red-400"}`}>
                  {waitingOnAgencyItems.length}
                </p>
                <p className={`text-[10px] ${isLight ? "text-neutral-500" : "text-zinc-400"}`}>Waiting Fix</p>
              </div>
              <div className={`rounded-xl border ${isLight ? "border-black/[0.06] bg-neutral-50" : "border-zinc-800 bg-zinc-950/70"} p-2.5 text-center`}>
                <p className={`text-base font-bold ${isLight ? "text-emerald-600" : "text-emerald-400"}`}>
                  {approvedItems.length}
                </p>
                <p className={`text-[10px] ${isLight ? "text-neutral-500" : "text-zinc-400"}`}>Approved</p>
              </div>
            </div>
          </div>

          {/* Preferred Home View: Card / Grid / Month */}
          <div
            className={`rounded-2xl border p-4 ${
              isLight
                ? "border-black/[0.08] bg-white shadow-sm"
                : "border-zinc-800 bg-zinc-900/70"
            }`}
          >
            <p
              className={`mb-2.5 text-xs font-semibold ${
                isLight ? "text-[#1D3457]" : "text-zinc-200"
              }`}
            >
              Preferred Home View
            </p>
            <div
              className={`grid grid-cols-3 rounded-[14px] p-1 ${
                isLight ? "bg-[#F3F4F6]" : "bg-white/[0.08]"
              }`}
            >
              {(
                [
                  { id: "cards", label: "Card" },
                  { id: "grid", label: "Grid" },
                  { id: "month", label: "Month" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateCalendarViewMode(opt.id)}
                  className={`rounded-[10px] py-[9px] text-[13px] font-medium transition cursor-pointer ${
                    calendarViewMode === opt.id
                      ? isLight
                        ? "bg-[#1D3457] text-white"
                        : "bg-white text-black"
                      : isLight
                        ? "bg-transparent text-[#4B5563] hover:text-[#1D3457]"
                        : "bg-transparent text-neutral-400 hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Appearance: Light / Dark Theme */}
          <div
            className={`rounded-2xl border p-4 ${
              isLight
                ? "border-black/[0.08] bg-white shadow-sm"
                : "border-zinc-800 bg-zinc-900/70"
            }`}
          >
            <p
              className={`mb-2.5 text-xs font-semibold ${
                isLight ? "text-[#1D3457]" : "text-zinc-200"
              }`}
            >
              Appearance
            </p>
            <div
              className={`grid grid-cols-2 rounded-[14px] p-1 ${
                isLight ? "bg-[#F3F4F6]" : "bg-white/[0.08]"
              }`}
            >
              {(
                [
                  { id: "light", label: "Light", Icon: Sun },
                  { id: "dark", label: "Dark", Icon: Moon },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => updateThemeMode(id)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-[10px] py-[9px] text-[13px] font-medium transition cursor-pointer ${
                    themeMode === id
                      ? isLight
                        ? "bg-[#1D3457] text-white"
                        : "bg-white text-black"
                      : isLight
                        ? "bg-transparent text-[#4B5563] hover:text-[#1D3457]"
                        : "bg-transparent text-neutral-400 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Sign Out */}
          <button
            type="button"
            onClick={() => setShowSignOutConfirm(true)}
            className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border ${isLight ? "border-black/[0.08] bg-white shadow-sm" : "border-zinc-800 bg-zinc-900/70"} px-4 py-2.5 text-xs font-medium text-red-400 transition hover:bg-red-500/10`}
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </section>
      )}

      {/* Hamburger Slide-Over Navigation Drawer (anchored inside phone frame) */}
      {menuOpen && (
        <div
          onClick={() => setMenuOpen(false)}
          className="absolute inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`flex h-full w-64 flex-col justify-between px-5 pt-[max(1.25rem,calc(env(safe-area-inset-top)+0.75rem))] pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))] ring-1 shadow-2xl ${
              isLight
                ? "bg-white text-neutral-900 ring-black/[0.08]"
                : "bg-[#111111] text-white ring-white/[0.08]"
            }`}
          >
            <div>
              <div
                className={`flex items-center justify-between border-b pb-4 ${
                  isLight ? "border-black/[0.08]" : "border-white/[0.08]"
                }`}
              >
                <span className="text-sm font-semibold">Menu</span>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label="Close menu"
                  className={`flex h-8 w-8 items-center justify-center rounded-full cursor-pointer ${
                    isLight
                      ? "bg-black/[0.06] text-neutral-700 hover:text-neutral-950"
                      : "bg-white/[0.06] text-neutral-300 hover:text-white"
                  }`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 flex flex-col gap-1.5">
                {[
                  { id: "approved" as const, label: "Approved Calendar", icon: CheckCircle2, count: approvedItems.length },
                  { id: "feed" as const, label: "Review Feed", icon: Flame, count: allPendingItems.length },
                  { id: "profile" as const, label: "Profile & Settings", icon: User, count: undefined },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setFocusedItemId(null);
                        setActiveTab(item.id);
                        setMenuOpen(false);
                      }}
                      className={`flex items-center justify-between rounded-xl px-3.5 py-3 text-sm font-medium transition cursor-pointer ${
                        active
                          ? isLight
                            ? "bg-neutral-900 text-white"
                            : "bg-white text-black"
                          : isLight
                          ? "text-neutral-700 hover:bg-black/[0.05] hover:text-neutral-950"
                          : "text-neutral-300 hover:bg-white/[0.06] hover:text-white"
                      }`}
                    >
                      <span className="inline-flex items-center gap-3">
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </span>
                      {item.count !== undefined && item.count > 0 && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                            active
                              ? isLight
                                ? "bg-white/20 text-white"
                                : "bg-black/15 text-black"
                              : isLight
                              ? "bg-black/[0.07] text-neutral-600"
                              : "bg-white/[0.08] text-neutral-400"
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setShowSignOutConfirm(true);
              }}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-medium text-rose-500 transition hover:bg-rose-500/15 cursor-pointer ${
                isLight ? "bg-rose-500/10" : "bg-white/[0.06]"
              }`}
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}

      {/* Forgiving 5-second Undo toast after swiping */}
      {undoToast && (
        <div
          className={`fixed right-0 left-0 z-40 mx-auto flex w-[calc(100%-2rem)] max-w-[26rem] items-center justify-between gap-3 rounded-2xl border border-zinc-700 bg-zinc-900/95 py-2.5 pr-2.5 pl-4 text-xs shadow-2xl backdrop-blur-md ${
            (activeTab !== "feed" || feedViewMode === "grid") && !showCommentInput && !captionExpanded && !activeTool
              ? "bottom-[calc(max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))+48px+0.75rem)]"
              : "bottom-[max(1.5rem,calc(env(safe-area-inset-bottom)+1rem))]"
          }`}
        >
          <span className="truncate text-zinc-200">{undoToast.message}</span>
          <button
            type="button"
            onClick={handleUndoLastAction}
            className="shrink-0 rounded-full bg-amber-400/15 px-3 py-1 font-semibold text-amber-300 transition hover:bg-amber-400/25"
          >
            Undo
          </button>
        </div>
      )}

      {showSignOutConfirm && (
        <div
          onClick={() => setShowSignOutConfirm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl"
          >
            <div className="flex items-center gap-3 text-red-400">
              <LogOut className="h-5 w-5" />
              <h2 className="text-base font-semibold text-zinc-50">
                Sign Out?
              </h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              Are you sure you want to sign out of{" "}
              <span className="font-medium text-zinc-200">
                {userProfile.email}
              </span>
              ? You&apos;ll need to sign in again with Google to review posts.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSignOutConfirm(false)}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setShowSignOutConfirm(false);
                  await handleSignOut();
                }}
                className="rounded-xl bg-red-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-400"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmApproveItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-center gap-3 text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
              <h2 className="text-base font-semibold text-zinc-50">
                Confirm Approval
              </h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              Are you sure you want to approve{" "}
              <span className="font-medium text-zinc-200">
                {confirmApproveItem.title}
              </span>
              ? This records your approval for the current version.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmApproveItem(null)}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmApproval}
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
              >
                Approve Post
              </button>
            </div>
          </div>
        </div>
      )}

      <ImageAnnotatorModal
        open={Boolean(annotateItem)}
        title={annotateItem?.title ?? ""}
        caption={annotateItem?.caption ?? undefined}
        brandName={annotateItem?.brand_name}
        mediaUrl={annotateItem?.media_url}
        mediaType={annotateItem?.media_type === "video" ? "video" : "image"}
        posterUrl={annotateItem?.poster_url}
        inkColor={inkColor}
        initialComment={voice.fullText}
        initialLines={lines}
        initialTexts={texts}
        onClose={() => setAnnotateItem(null)}
        onSubmit={handleFeedbackSubmit}
      />
      {/* Instagram-style floating pill navigation (hidden on welcome screen, or full-screen feed with active overlay) */}
      {!showWelcomeScreen &&
        (activeTab !== "feed" ||
          (feedViewMode === "grid" &&
            !showCommentInput &&
            !captionExpanded &&
            !activeTool)) && (
        <nav
          aria-label="Primary navigation"
          className="pointer-events-none fixed right-0 bottom-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))] left-0 z-40 mx-auto w-full max-w-md px-4 transition-transform duration-200 ease-out"
          style={{ transform: `translateY(-${keyboardInset}px)` }}
        >
          {activeTab === "search" ? (
            <div className="pointer-events-auto flex h-[48px] w-full items-center">
              <motion.div
                initial={{ width: "35%", opacity: 0.4 }}
                animate={{ width: "100%", opacity: 1 }}
                transition={{ type: "spring", stiffness: 360, damping: 32 }}
                className={`mx-auto flex h-[48px] min-w-0 items-center gap-3 rounded-full border px-5 backdrop-blur-xl ${
                  isLight
                    ? "border-neutral-200/80 bg-white/95 text-neutral-950 shadow-[0_8px_24px_rgba(0,0,0,0.12)]"
                    : "border-white/[0.08] bg-[#16161A]/95 text-white shadow-[0_10px_30px_rgba(0,0,0,0.45)]"
                }`}
              >
                <Search className="h-5 w-5 shrink-0 text-neutral-400" />
                {/* text-base (16px) stops iOS from zooming in on focus */}
                <input
                  ref={searchInputRef}
                  type="search"
                  enterKeyHint="search"
                  aria-label="Search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                  placeholder="Search creatives..."
                  className="w-full min-w-0 bg-transparent text-base placeholder:text-neutral-400 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setSearchQuery("");
                      searchInputRef.current?.focus();
                    }}
                    className="shrink-0 text-neutral-400 cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                )}
              </motion.div>
            </div>
          ) : (
          <div
            className={`pointer-events-auto mx-auto flex h-[56px] w-full max-w-[260px] items-center gap-1 rounded-full p-1.5 transition-colors ${
              isLight
                ? "bg-white/95 shadow-[0_12px_32px_rgba(15,23,42,0.14)] ring-1 ring-black/[0.04] backdrop-blur-xl"
                : "bg-[#16161A]/95 shadow-[0_10px_30px_rgba(0,0,0,0.45)] ring-1 ring-white/[0.06] backdrop-blur-xl"
            }`}
          >
            {[
              { id: "approved" as const, label: "Home" },
              { id: "search" as const, label: "Search" },
              { id: "profile" as const, label: "Profile" },
            ].map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-label={tab.label}
                  onClick={() => {
                    setFocusedItemId(null);
                    if (tab.id === "search") {
                      // Phones only open the keyboard if focus happens inside the tap
                      flushSync(() => setActiveTab(tab.id));
                      searchInputRef.current?.focus();
                      return;
                    }
                    setActiveTab(tab.id);
                  }}
                  className={`relative flex h-full flex-1 items-center justify-center rounded-full transition active:scale-95 cursor-pointer ${
                    active
                      ? isLight
                        ? "bg-[#F97216]/15"
                        : "bg-[#F97216]/25"
                      : isLight
                        ? "hover:bg-black/[0.04]"
                        : "hover:bg-white/[0.06]"
                  }`}
                >
                  {tab.id === "approved" && (
                    <Home
                      className={`h-6 w-6 transition-colors ${
                        active
                          ? "text-[#F97216]"
                          : isLight
                            ? "text-neutral-700"
                            : "text-neutral-300"
                      }`}
                      fill={active ? "currentColor" : "none"}
                      strokeWidth={active ? 2 : 1.9}
                    />
                  )}
                  {tab.id === "search" && (
                    <Search
                      className={`h-6 w-6 transition-colors ${
                        active
                          ? "text-[#F97216]"
                          : isLight
                            ? "text-neutral-700"
                            : "text-neutral-300"
                      }`}
                      strokeWidth={active ? 2.5 : 1.9}
                    />
                  )}
                  {tab.id === "profile" && (
                    <svg
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                      className={`h-6 w-6 transition-colors ${
                        active
                          ? "text-[#F97216]"
                          : isLight
                            ? "text-neutral-700"
                            : "text-neutral-300"
                      }`}
                      fill={active ? "currentColor" : "none"}
                      stroke="currentColor"
                      strokeWidth={active ? 1.5 : 1.9}
                    >
                      <circle cx="12" cy="7.5" r="4" />
                      <path
                        d="M5.5 15.5C5.5 14.4 6.4 13.5 7.5 13.5H16.5C17.6 13.5 18.5 14.4 18.5 15.5V16C18.5 19.3 15.6 21 12 21C8.4 21 5.5 19.3 5.5 16V15.5Z"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
          )}
        </nav>
      )}
    </main>
  );
}
