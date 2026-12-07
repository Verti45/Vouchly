"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  motion,
  useMotionValue,
  useTransform,
  type PanInfo,
} from "motion/react";
import {
  Mic,
  MicOff,
  Pencil,
  Eraser,
  Undo2,
  Send,
  Calendar,
  CheckCircle2,
  Flame,
  History,
  User,
  LogOut,
  Volume2,
  VolumeX,
  RotateCcw,
  Clock,
  RefreshCw,
  ShieldCheck,
  X,
  MoreHorizontal,
  Play,
  Pause,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { ContentItem, SocialPlatform } from "@/types/database";
import { StatusBadge } from "@/components/StatusBadge";
import { ApprovedCalendar } from "@/components/client/ApprovedCalendar";
import {
  readSharedContent,
  writeSharedContent,
  appendSharedFeedback,
  subscribeSharedSync,
} from "@/lib/vouchlySync";
import type {
  AnnotationLine,
  AnnotationText,
  AnnotationTool,
} from "@/components/client/PreviewAnnotationCanvas";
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

type ClientTab = "feed" | "approved" | "activity" | "profile";

interface ActivityEntry {
  id: string;
  title: string;
  action: "approved" | "changes_requested";
  note?: string;
  timestamp: string;
}

interface DemoFeedItem extends ContentItem {
  media_type: "video" | "image";
  media_url: string;
  poster_url?: string;
  version_number: number;
  previous_feedback?: string;
  last_feedback?: string;
  brand_name?: string;
  read_time?: string;
  blog_excerpt?: string[];
}

type PlatformFilter = "all" | SocialPlatform;

const PLATFORM_TABS: { id: PlatformFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "tiktok", label: "TikTok" },
  { id: "instagram", label: "Instagram" },
  { id: "youtube", label: "YouTube" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "blog", label: "Blog" },
];

const INK_COLOR_OPTIONS = [
  { label: "Amber", value: "#f59e0b" },
  { label: "Red", value: "#ef4444" },
  { label: "White", value: "#ffffff" },
  { label: "Sky", value: "#38bdf8" },
];

const INITIAL_FEED_ITEMS: DemoFeedItem[] = [
  {
    id: "preview-1",
    client_id: "client-1",
    title: "Summer Glow Serum — Launch Reel",
    caption:
      "3-second hook + golden hour motion reel. Ready for your sign-off before Friday's drop!",
    platform: "tiktok",
    planned_post_date: "2026-12-06",
    status: "pending",
    current_version_id: "ver-1",
    created_by: "agency-user",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    media_type: "video",
    media_url: "/demo/reel-1.mp4",
    version_number: 1,
  },
  {
    id: "preview-2",
    client_id: "client-1",
    title: "Hydration Carousel — 5 Skincare Tips",
    caption:
      "Swipeable educational carousel for Instagram. Clean dark-mode product framing.",
    platform: "instagram",
    planned_post_date: "2026-12-08",
    status: "pending",
    current_version_id: "ver-2",
    created_by: "agency-user",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    media_type: "image",
    media_url:
      "https://images.unsplash.com/photo-1608248597279-f99d160bfcbc?auto=format&fit=crop&w=900&q=80",
    version_number: 2,
  },
  {
    id: "preview-3",
    client_id: "client-1",
    title: "Midnight Runner — Streetwear Drop Teaser",
    caption:
      "Fast-cut 15s YouTube Short with bass drop transition. Let us know if the pacing feels right.",
    platform: "youtube",
    planned_post_date: "2026-12-10",
    status: "resubmitted",
    current_version_id: "ver-3",
    created_by: "agency-user",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    media_type: "video",
    media_url: "/demo/reel-2.mp4",
    version_number: 2,
    previous_feedback: "v1 feedback: Make the intro hook brighter and speed up the cut at 0:04.",
  },
  {
    id: "preview-4",
    client_id: "client-1",
    title: "Q4 Brand Refresh — Studio Spotlight",
    caption:
      "We just unveiled our Q4 packaging refresh — built with 100% recyclable glass and a cleaner minimalist silhouette. Proud of the team behind this launch!",
    platform: "linkedin",
    planned_post_date: "2026-12-12",
    status: "pending",
    current_version_id: "ver-4",
    created_by: "agency-user",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    media_type: "image",
    media_url:
      "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=900&q=80",
    version_number: 1,
    brand_name: "GlowLab Skincare",
  },
  {
    id: "preview-5",
    client_id: "client-1",
    title: "5 Winter Hydration Myths Every Skincare Routine Should Drop",
    caption:
      "Long-form SEO blog post covering 5 winter hydration myths + product links for the website.",
    platform: "blog",
    planned_post_date: "2026-12-15",
    status: "pending",
    current_version_id: "ver-5",
    created_by: "agency-user",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    media_type: "image",
    media_url:
      "https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=900&q=80",
    version_number: 1,
    brand_name: "glowlab.com/blog",
    read_time: "4 min read",
    blog_excerpt: [
      "Cold air strips moisture faster than most people realize — and heavier creams alone aren't always the answer.",
      "1. Layering a humectant serum on damp skin locks in 2x more hydration before you seal it with moisturizer.",
      "2. Skipping SPF in winter still exposes your skin barrier to UVA rays that accelerate dryness.",
    ],
  },
];

const SWIPE_THRESHOLD = 110;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ClientFeedClient() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ClientTab>("feed");
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>("all");
  const [items, setItems] = useState<DemoFeedItem[]>(INITIAL_FEED_ITEMS);
  const [isLoadingFeed, setIsLoadingFeed] = useState(true);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [confirmApproveItem, setConfirmApproveItem] =
    useState<DemoFeedItem | null>(null);
  const [annotateItem, setAnnotateItem] = useState<DemoFeedItem | null>(null);
  const [isMuted, setIsMuted] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [inkColor, setInkColor] = useState("#f59e0b");
  const [showDetailsSheet, setShowDetailsSheet] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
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
  const previewRef = useRef<HTMLDivElement>(null);
  const micControlsRef = useRef<HTMLDivElement>(null);
  const tabsScrollRef = useRef<HTMLDivElement>(null);
  const tabsDragState = useRef({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    dragged: false,
  });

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
  const pendingItems =
    platformFilter === "all"
      ? allPendingItems
      : allPendingItems.filter((item) => item.platform === platformFilter);
  const approvedItems = items.filter((item) => item.status === "approved");
  const waitingOnAgencyItems = items.filter(
    (item) => item.status === "changes_requested"
  );
  const currentItem = pendingItems[0] ?? null;

  useEffect(() => {
    let active = true;

    async function hydrateFeed() {
      try {
        const res = await fetch("/api/content", { cache: "no-store" });
        if (res.ok) {
          const json = (await res.json()) as {
            content?: Array<
              ContentItem & {
                current_version?: {
                  id: string;
                  version_number: number;
                  media_path: string;
                  media_type: string;
                } | null;
              }
            >;
          };

          if (active && Array.isArray(json.content) && json.content.length > 0) {
            const hydrated = await Promise.all(
              json.content.map(async (row) => {
                const version = row.current_version;
                let signedUrl = "";
                if (version?.media_path) {
                  try {
                    const urlRes = await fetch("/api/media/signed-url", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ media_path: version.media_path }),
                    });
                    if (urlRes.ok) {
                      const urlJson = (await urlRes.json()) as {
                        signed_url?: string;
                      };
                      signedUrl = urlJson.signed_url ?? "";
                    }
                  } catch {
                    // Fallback to empty URL if signing fails
                  }
                }
                return {
                  ...row,
                  media_type: version?.media_type?.startsWith("video")
                    ? ("video" as const)
                    : ("image" as const),
                  media_url: signedUrl,
                  version_number: version?.version_number ?? 1,
                };
              })
            );

            if (active) {
              setItems(hydrated);
              setIsLoadingFeed(false);
              return;
            }
          }
        }
      } catch {
        // Fall back to shared local demo items when offline or unauthenticated
      }

      if (active) {
        setItems(readSharedContent(INITIAL_FEED_ITEMS));
        setIsLoadingFeed(false);
      }
    }

    hydrateFeed();
    const unsub = subscribeSharedSync(() => {
      setItems(readSharedContent(INITIAL_FEED_ITEMS));
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    setShowDetailsSheet(false);
    setIsPaused(false);
    dragX.set(0);
  }, [currentItem?.id, dragX]);

  function toggleVideoPlayback() {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
      setIsPaused(false);
    } else {
      vid.pause();
      setIsPaused(true);
    }
  }

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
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
    setItems((prev) =>
      prev.map((item) =>
        item.id === undoToast.itemId
          ? { ...item, status: undoToast.previousStatus }
          : item
      )
    );
    setActivity((prev) => prev.slice(1));
    setUndoToast(null);
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
  }

  function simulateAgencyResubmit(itemId: string) {
    setItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? {
              ...item,
              status: "resubmitted",
              version_number: item.version_number + 1,
              previous_feedback:
                item.last_feedback ??
                `v${item.version_number} feedback: Changes requested`,
            }
          : item
      )
    );
    setActiveTab("feed");
  }

  const hasDraftFeedback =
    lines.length > 0 || texts.length > 0 || voice.fullText.length > 0;

  function clearInlineDraft() {
    setActiveTool(null);
    setLines([]);
    setTexts([]);
    voice.reset();
  }

  function toggleTool(tool: Exclude<AnnotationTool, null>) {
    setActiveTool((prev) => (prev === tool ? null : tool));
  }

  function handleUndo() {
    if (texts.length > 0 && (lines.length === 0 || activeTool === "text")) {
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
    if (info.offset.x > SWIPE_THRESHOLD) {
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate(12);
      }
      voice.stop();
      setConfirmApproveItem(currentItem);
    } else if (info.offset.x < -SWIPE_THRESHOLD) {
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate(12);
      }
      voice.stop();
      setAnnotateItem(currentItem);
    }
  }

  function confirmApproval() {
    if (!confirmApproveItem) return;
    const prevStatus = confirmApproveItem.status;
    const targetId = confirmApproveItem.id;
    const targetVersionId = confirmApproveItem.current_version_id;
    const targetTitle = confirmApproveItem.title;
    setItems((prev) => {
      const next = prev.map((item) =>
        item.id === targetId ? { ...item, status: "approved" as const } : item
      );
      writeSharedContent(next);
      return next;
    });
    if (UUID_RE.test(targetId) && targetVersionId && UUID_RE.test(targetVersionId)) {
      fetch(`/api/content/${targetId}/approvals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version_id: targetVersionId,
          decision: "approved",
        }),
      }).catch(() => {});
    }
    setActivity((prev) => [
      {
        id: `act-${Date.now()}`,
        title: targetTitle,
        action: "approved",
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      },
      ...prev,
    ]);
    setConfirmApproveItem(null);
    clearInlineDraft();
    showUndoNotice(targetId, prevStatus, `Approved "${targetTitle}"`);
  }

  function handleFeedbackSubmit(payload: {
    comment: string;
    lines: AnnotationLine[];
    texts: AnnotationText[];
  }) {
    const target = annotateItem ?? currentItem;
    if (!target) return;

    const prevStatus = target.status;
    const totalMarks = payload.lines.length + payload.texts.length;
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
      lines: payload.lines,
      texts: payload.texts,
      author_name: userProfile.name,
      created_at: new Date().toISOString(),
    });
    if (
      UUID_RE.test(target.id) &&
      target.current_version_id &&
      UUID_RE.test(target.current_version_id)
    ) {
      fetch(`/api/content/${target.id}/approvals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version_id: target.current_version_id,
          decision: "changes_requested",
          comment: noteSummary,
          annotation_data:
            totalMarks > 0
              ? {
                  stageWidth: 360,
                  stageHeight: 450,
                  shapes: [
                    ...payload.lines.map((l) => ({
                      type: "freehand" as const,
                      points: l.points,
                      stroke: l.color,
                      strokeWidth: l.strokeWidth ?? 3.5,
                    })),
                    ...payload.texts.map((t) => ({
                      id: t.id,
                      type: "pin" as const,
                      x: t.x,
                      y: t.y,
                      stroke: t.color,
                      label: t.text,
                    })),
                  ],
                }
              : null,
        }),
      }).catch(() => {});
    }
    setActivity((prev) => [
      {
        id: `act-${Date.now()}`,
        title: target.title,
        action: "changes_requested",
        note: noteSummary,
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      },
      ...prev,
    ]);
    setAnnotateItem(null);
    clearInlineDraft();
    showUndoNotice(target.id, prevStatus, `Changes sent for "${target.title}"`);
  }

  return (
    <main
      className={`mx-auto flex h-[100dvh] flex-col overflow-hidden bg-zinc-950 px-4 pt-4 pb-3 text-zinc-50 transition-all ${
        activeTab === "approved" && approvedItems.length > 0
          ? "max-w-5xl"
          : "max-w-md"
      }`}
    >
      <header className="flex shrink-0 items-center justify-end pb-2">
        <span className="text-xs text-zinc-400">
          {pendingItems.length} left to review
        </span>
      </header>

      {activeTab === "feed" && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden py-1">
          {/* Platform / Channel Classification Tabs (swipe/drag + mouse-wheel horizontal scroll, hidden scrollbar) */}
          <div
            ref={tabsScrollRef}
            onPointerDown={(e) => {
              const el = tabsScrollRef.current;
              if (!el) return;
              tabsDragState.current = {
                isDown: true,
                startX: e.clientX,
                scrollLeft: el.scrollLeft,
                dragged: false,
              };
            }}
            onPointerMove={(e) => {
              const el = tabsScrollRef.current;
              if (!el || !tabsDragState.current.isDown) return;
              const dx = e.clientX - tabsDragState.current.startX;
              if (Math.abs(dx) > 4) {
                tabsDragState.current.dragged = true;
                el.scrollLeft = tabsDragState.current.scrollLeft - dx;
              }
            }}
            onPointerUp={() => {
              tabsDragState.current.isDown = false;
            }}
            onPointerLeave={() => {
              tabsDragState.current.isDown = false;
            }}
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                e.currentTarget.scrollLeft += e.deltaY;
              }
            }}
            className="mb-2 flex shrink-0 cursor-grab touch-pan-x items-center gap-2 overflow-x-auto pb-0.5 select-none active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {PLATFORM_TABS.map((tab) => {
              const count =
                tab.id === "all"
                  ? allPendingItems.length
                  : allPendingItems.filter((i) => i.platform === tab.id).length;
              const isSelected = platformFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={(e) => {
                    if (tabsDragState.current.dragged) {
                      tabsDragState.current.dragged = false;
                      return;
                    }
                    setPlatformFilter(tab.id);
                    e.currentTarget.scrollIntoView({
                      behavior: "smooth",
                      inline: "center",
                      block: "nearest",
                    });
                  }}
                  className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                    isSelected
                      ? "border-amber-400/60 bg-amber-400 text-zinc-950"
                      : "border-zinc-800 bg-zinc-900/90 text-zinc-300 hover:border-zinc-700 hover:text-white"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 text-[10px] font-semibold ${
                      isSelected
                        ? "bg-zinc-950/20 text-zinc-950"
                        : "bg-zinc-800 text-zinc-400"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <section className="flex min-h-0 flex-1 flex-col">
            {isLoadingFeed ? (
              <div
                aria-busy="true"
                aria-label="Loading review feed"
                className="flex min-h-0 flex-1 animate-pulse flex-col rounded-3xl border border-zinc-800 bg-zinc-900/75 p-3.5"
              >
                <div className="flex shrink-0 items-center justify-between">
                  <div className="h-6 w-20 rounded-lg bg-zinc-800" />
                  <div className="h-6 w-20 rounded-full bg-zinc-800" />
                </div>
                <div className="mt-2.5 min-h-0 flex-1 rounded-2xl bg-zinc-800/70" />
                <div className="mt-2.5 flex shrink-0 items-center justify-between gap-2">
                  <div className="space-y-1.5 flex-1">
                    <div className="h-3.5 w-3/4 rounded bg-zinc-800" />
                    <div className="h-3 w-1/3 rounded bg-zinc-800/80" />
                  </div>
                  <div className="h-7 w-16 rounded-full bg-zinc-800" />
                </div>
              </div>
            ) : currentItem ? (
              <motion.article
                key={currentItem.id}
                style={{ x: dragX, rotate: cardRotate }}
                drag={activeTool ? false : "x"}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.45}
                onDragEnd={handleDragEnd}
                whileDrag={{ scale: 0.98 }}
                className={`relative flex min-h-0 flex-1 flex-col rounded-3xl border border-zinc-800 bg-zinc-900/85 p-3.5 shadow-2xl ${
                  activeTool
                    ? "cursor-default"
                    : "cursor-grab active:cursor-grabbing"
                }`}
              >
                {/* Live swipe stamps visible while dragging */}
                <motion.div
                  style={{ opacity: approveStampOpacity }}
                  className="pointer-events-none absolute top-16 left-7 z-30 -rotate-12 rounded-xl border-2 border-emerald-400 bg-emerald-950/85 px-3 py-1 text-sm font-extrabold tracking-widest text-emerald-300 shadow-lg backdrop-blur-sm"
                >
                  APPROVE
                </motion.div>
                <motion.div
                  style={{ opacity: changesStampOpacity }}
                  className="pointer-events-none absolute top-16 right-7 z-30 rotate-12 rounded-xl border-2 border-red-400 bg-red-950/85 px-3 py-1 text-sm font-extrabold tracking-widest text-red-300 shadow-lg backdrop-blur-sm"
                >
                  CHANGES
                </motion.div>
                <div className="flex shrink-0 items-center justify-between gap-2">
                  <span className="rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-zinc-300">
                    {currentItem.platform}
                  </span>
                  <div className="flex items-center gap-2">
                    {activeTool && (
                      <button
                        type="button"
                        onClick={() => setActiveTool(null)}
                        className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-300 transition hover:bg-amber-400/25"
                      >
                        Done editing
                      </button>
                    )}
                    <StatusBadge status={currentItem.status} />
                  </div>
                </div>

                {/* Preview frame uses flex-1 min-h-0 so the card header, ... More row, Mic, and Nav are NEVER cropped */}
                <div
                  ref={previewRef}
                  className="relative mt-2.5 min-h-0 w-full flex-1 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950"
                >
                  {/* 1. Video preview (YouTube & TikTok only) */}
                  {(currentItem.platform === "tiktok" ||
                    currentItem.platform === "youtube") &&
                  currentItem.media_type === "video" ? (
                    <>
                      <video
                        ref={videoRef}
                        key={currentItem.media_url}
                        src={currentItem.media_url}
                        poster={currentItem.poster_url}
                        autoPlay
                        loop
                        muted={isMuted}
                        playsInline
                        className="pointer-events-none h-full w-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-4 pt-12 text-left">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300 backdrop-blur-sm">
                            v{currentItem.version_number}
                          </span>
                          <span className="text-[10px] font-medium uppercase tracking-widest text-zinc-300">
                            {currentItem.platform === "tiktok"
                              ? "TikTok Reel"
                              : "YouTube Short"}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-white drop-shadow">
                          {currentItem.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-300/90">
                          {activeTool === "draw"
                            ? "Doodle mode · Speak into the mic while drawing"
                            : activeTool === "text"
                            ? "Text mode · Tap anywhere to place a note"
                            : activeTool === "eraser"
                            ? "Eraser · Drag over doodles or tap text"
                            : "Swipe right to approve · Swipe left for changes"}
                        </p>
                      </div>
                      <div
                        onPointerDown={(e) => e.stopPropagation()}
                        className="absolute top-3 left-3 z-20 flex items-center gap-2"
                      >
                        <button
                          type="button"
                          onClick={toggleVideoPlayback}
                          aria-label={isPaused ? "Play video" : "Pause video"}
                          title={isPaused ? "Play" : "Pause to annotate frame"}
                          className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md transition hover:bg-black/75"
                        >
                          {isPaused ? (
                            <Play className="h-4 w-4 fill-current" />
                          ) : (
                            <Pause className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsMuted((m) => !m)}
                          aria-label={isMuted ? "Unmute video" : "Mute video"}
                          title={isMuted ? "Unmute" : "Mute"}
                          className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md transition hover:bg-black/75"
                        >
                          {isMuted ? (
                            <VolumeX className="h-4 w-4" />
                          ) : (
                            <Volume2 className="h-4 w-4" />
                          )}
                        </button>
                      </div>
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
                      <div className="flex flex-1 flex-col gap-2 overflow-hidden p-4 pr-12">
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
                      <div className="flex shrink-0 items-center gap-2.5 px-3.5 pt-3.5 pb-2">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 text-xs font-bold text-sky-300">
                          {(currentItem.brand_name ?? "GL").slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0 pr-10">
                          <p className="truncate text-xs font-semibold text-zinc-100">
                            {currentItem.brand_name ?? "Brand Page"}
                          </p>
                          <p className="text-[10px] text-zinc-400">
                            Company Update · v{currentItem.version_number} · Public
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 px-3.5 pb-2.5 pr-12">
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
                    /* 4. Instagram / Photo Post preview */
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={currentItem.media_url}
                        alt={currentItem.title}
                        draggable={false}
                        className="pointer-events-none h-full w-full select-none object-cover"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-4 pt-12 text-left">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300 backdrop-blur-sm">
                            v{currentItem.version_number}
                          </span>
                          <span className="text-[10px] font-medium uppercase tracking-widest text-zinc-300">
                            Photo Post
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-white drop-shadow">
                          {currentItem.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-300/90">
                          {activeTool === "draw"
                            ? "Doodle mode · Speak into the mic while drawing"
                            : activeTool === "text"
                            ? "Text mode · Tap anywhere to place a note"
                            : activeTool === "eraser"
                            ? "Eraser · Drag over doodles or tap text"
                            : "Swipe right to approve · Swipe left for changes"}
                        </p>
                      </div>
                    </>
                  )}

                  <PreviewAnnotationCanvas
                    activeTool={activeTool}
                    color={inkColor}
                    lines={lines}
                    texts={texts}
                    onLinesChange={setLines}
                    onTextsChange={setTexts}
                  />

                  {/* Messenger-style floating icon buttons on the right (44px touch targets, low opacity when idle) */}
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className={`absolute top-3 right-3 z-20 flex flex-col items-center gap-2.5 transition-opacity duration-200 ${
                      activeTool
                        ? "opacity-100"
                        : "opacity-40 hover:opacity-80"
                    }`}
                  >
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
                    {(lines.length > 0 || texts.length > 0) && (
                      <button
                        type="button"
                        onClick={handleUndo}
                        aria-label="Undo"
                        title="Undo"
                        className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md transition hover:bg-black/75"
                      >
                        <Undo2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Compact 1-line caption + "... more" button (opens full details & previous feedback sheet) */}
                <div className="mt-2.5 flex shrink-0 items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    {currentItem.caption && (
                      <p className="truncate text-xs text-zinc-300">
                        {currentItem.caption}
                      </p>
                    )}
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-zinc-500">
                      {currentItem.planned_post_date && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          <span>{currentItem.planned_post_date}</span>
                        </span>
                      )}
                      {currentItem.status === "resubmitted" &&
                        currentItem.previous_feedback && (
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() => setShowDetailsSheet(true)}
                            className="inline-flex items-center gap-1 font-medium text-sky-400 hover:text-sky-300"
                          >
                            <RefreshCw className="h-2.5 w-2.5" />
                            <span>v{currentItem.version_number} changes</span>
                          </button>
                        )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => setShowDetailsSheet(true)}
                    aria-label="See more details"
                    title="See full caption & previous feedback"
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-zinc-800 bg-zinc-950/90 px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
                  >
                    <MoreHorizontal className="h-3.5 w-3.5" />
                    <span>More</span>
                  </button>
                </div>
              </motion.article>
            ) : platformFilter !== "all" && allPendingItems.length > 0 ? (
              <div className="my-auto flex flex-col items-center justify-center rounded-3xl border border-zinc-800 bg-zinc-900/60 p-8 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                <p className="mt-3 text-base font-semibold text-zinc-200">
                  No pending{" "}
                  {PLATFORM_TABS.find((t) => t.id === platformFilter)?.label ??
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
              <div className="my-auto flex flex-col items-center justify-center rounded-3xl border border-zinc-800 bg-zinc-900/60 p-8 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                <p className="mt-3 text-base font-semibold text-zinc-200">
                  You&apos;re all caught up!
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  No pending posts left in your feed. Check the Approved or
                  Activity tabs below.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setItems(INITIAL_FEED_ITEMS);
                    setPlatformFilter("all");
                    clearInlineDraft();
                  }}
                  className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-800/80 px-4 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Demo Feed</span>
                </button>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Pinned Mic bar (outside scroll area so it is never cropped) */}
      {activeTab === "feed" && currentItem && (
        <div
          ref={micControlsRef}
          className="mt-2 flex shrink-0 flex-col items-center gap-1.5"
        >
          {(voice.isListening || voice.fullText || voice.error) && (
            <div className="w-full rounded-2xl border border-zinc-800 bg-zinc-900/90 px-3.5 py-2 text-center text-xs">
              {voice.error ? (
                <p className="text-red-400">{voice.error}</p>
              ) : (
                <p className="text-zinc-200">
                  {voice.isListening && (
                    <span className="mr-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-red-500 align-middle" />
                  )}
                  {voice.fullText ||
                    "Listening... speak your instructions while doodling"}
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={voice.toggle}
              aria-label={
                voice.isListening
                  ? "Stop voice instructions"
                  : "Record voice instructions"
              }
              title={
                voice.isListening
                  ? "Stop voice instructions"
                  : "Speak instructions while doodling"
              }
              className={`flex h-12 w-12 items-center justify-center rounded-full border transition ${
                voice.isListening
                  ? "animate-pulse border-red-400 bg-red-500 text-white shadow-lg shadow-red-500/30"
                  : "border-zinc-700 bg-zinc-900 text-zinc-100 hover:border-amber-400/60 hover:bg-zinc-800"
              }`}
            >
              {voice.isListening ? (
                <MicOff className="h-5 w-5" />
              ) : (
                <Mic className="h-5 w-5" />
              )}
            </button>

            {hasDraftFeedback && (
              <button
                type="button"
                onClick={() => {
                  voice.stop();
                  handleFeedbackSubmit({
                    comment: voice.fullText,
                    lines,
                    texts,
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-4 py-2 text-xs font-semibold text-zinc-950 shadow-lg transition hover:bg-amber-300"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Send Feedback</span>
              </button>
            )}
          </div>
          {!voice.isListening && !hasDraftFeedback && (
            <p className="text-[10px] text-zinc-500">
              Tap mic to speak instructions while drawing
            </p>
          )}
        </div>
      )}

      {activeTab === "approved" && (
        <ApprovedCalendar
          items={approvedItems}
          onGoToFeed={() => setActiveTab("feed")}
        />
      )}

      {activeTab === "activity" && (
        <section className="my-4 flex-1 space-y-3 overflow-y-auto">
          <h2 className="text-sm font-semibold text-zinc-200">
            Recent Activity
          </h2>
          {activity.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-500">
              Your approvals and revision requests will appear here.
            </div>
          ) : (
            activity.map((entry) => (
              <div
                key={entry.id}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-zinc-100">
                    {entry.title}
                  </span>
                  <span className="text-zinc-500">{entry.timestamp}</span>
                </div>
                <p className="mt-1 text-zinc-400">
                  {entry.action === "approved"
                    ? "Approved"
                    : `Changes requested${entry.note ? `: ${entry.note}` : ""}`}
                </p>
              </div>
            ))
          )}
        </section>
      )}

      {activeTab === "profile" && (
        <section className="my-4 flex-1 space-y-4 overflow-y-auto pr-0.5">
          {/* Account & Role Card */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
            <div className="flex items-center gap-3">
              {userProfile.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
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
                  <p className="truncate text-sm font-semibold text-zinc-100">
                    {userProfile.name}
                  </p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                    <ShieldCheck className="h-3 w-3" />
                    Approver
                  </span>
                </div>
                <p className="truncate text-xs text-zinc-400">
                  {userProfile.email}
                </p>
              </div>
            </div>

            {/* Quick Review Stats */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5 text-center">
                <p className="text-base font-bold text-amber-400">
                  {pendingItems.length}
                </p>
                <p className="text-[10px] text-zinc-400">To Review</p>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5 text-center">
                <p className="text-base font-bold text-red-400">
                  {waitingOnAgencyItems.length}
                </p>
                <p className="text-[10px] text-zinc-400">Waiting Fix</p>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5 text-center">
                <p className="text-base font-bold text-emerald-400">
                  {approvedItems.length}
                </p>
                <p className="text-[10px] text-zinc-400">Approved</p>
              </div>
            </div>
          </div>

          {/* Waiting on Agency (Disapproved -> Resubmit tracker) */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                <Clock className="h-3.5 w-3.5 text-red-400" />
                <span>Waiting on Agency ({waitingOnAgencyItems.length})</span>
              </h2>
            </div>
            {waitingOnAgencyItems.length === 0 ? (
              <p className="mt-2 text-xs text-zinc-500">
                Disapproved posts appear here while the agency works on fixes.
                Once resubmitted, they return to the top of your Feed.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {waitingOnAgencyItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3"
                  >
                    <div className="flex shrink-0 items-center justify-between gap-2">
                      <p className="truncate text-xs font-medium text-zinc-100">
                        {item.title}
                      </p>
                      <StatusBadge status={item.status} />
                    </div>
                    {item.last_feedback && (
                      <p className="mt-1 text-[11px] text-zinc-400">
                        {item.last_feedback}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => simulateAgencyResubmit(item.id)}
                      className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-sky-500/15 px-2.5 py-1 text-[11px] font-medium text-sky-300 transition hover:bg-sky-500/25"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Simulate Agency Fix (Resubmit v{item.version_number + 1})</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Review Preferences */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Review Preferences
            </h2>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-zinc-200">
                  Video Autoplay Sound
                </p>
                <p className="text-[11px] text-zinc-500">
                  Default audio state for reels in your feed
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-950 px-3 py-1 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
              >
                {isMuted ? (
                  <>
                    <VolumeX className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Muted</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5 text-amber-400" />
                    <span>Unmuted</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-zinc-200">
                  Doodle &amp; Text Ink
                </p>
                <p className="text-[11px] text-zinc-500">
                  Color used when marking up content
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                {INK_COLOR_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setInkColor(opt.value)}
                    aria-label={`Ink color ${opt.label}`}
                    title={opt.label}
                    style={{ backgroundColor: opt.value }}
                    className={`h-9 w-9 rounded-full transition ${
                      inkColor === opt.value
                        ? "ring-2 ring-white ring-offset-2 ring-offset-zinc-900"
                        : "opacity-60 hover:opacity-100"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Sign Out */}
          <button
            type="button"
            onClick={() => setShowSignOutConfirm(true)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-2.5 text-xs font-medium text-red-400 transition hover:bg-red-500/10"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </section>
      )}

      <nav className="mx-auto mt-2 grid w-full max-w-md shrink-0 grid-cols-4 gap-1 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab("feed")}
          className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium transition ${
            activeTab === "feed"
              ? "bg-zinc-800 text-amber-400"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Flame className="h-4 w-4" />
          <span>Feed</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("approved")}
          className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium transition ${
            activeTab === "approved"
              ? "bg-zinc-800 text-emerald-400"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>Approved</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("activity")}
          className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium transition ${
            activeTab === "activity"
              ? "bg-zinc-800 text-sky-400"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <History className="h-4 w-4" />
          <span>Activity</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("profile")}
          className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium transition ${
            activeTab === "profile"
              ? "bg-zinc-800 text-zinc-100"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <User className="h-4 w-4" />
          <span>Profile</span>
        </button>
      </nav>

      {/* Forgiving 5-second Undo toast after swiping */}
      {undoToast && (
        <div className="fixed right-4 bottom-24 left-4 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-zinc-700 bg-zinc-900/95 px-4 py-2.5 text-xs shadow-2xl backdrop-blur-md">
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

      {/* Post Details ("More") bottom sheet */}
      {showDetailsSheet && currentItem && (
        <div
          onClick={() => setShowDetailsSheet(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-300">
                    {currentItem.platform}
                  </span>
                  <span className="rounded bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                    v{currentItem.version_number}
                  </span>
                  <StatusBadge status={currentItem.status} />
                </div>
                <h3 className="mt-2 text-base font-semibold text-zinc-50">
                  {currentItem.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDetailsSheet(false)}
                aria-label="Close details"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-zinc-300 transition hover:bg-zinc-700 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {currentItem.caption && (
              <div className="mt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Caption
                </p>
                <p className="mt-1 text-sm leading-relaxed text-zinc-200">
                  {currentItem.caption}
                </p>
              </div>
            )}

            {currentItem.planned_post_date && (
              <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-zinc-400">
                <Calendar className="h-3.5 w-3.5" />
                <span>Planned post date: {currentItem.planned_post_date}</span>
              </p>
            )}

            {currentItem.status === "resubmitted" &&
              currentItem.previous_feedback && (
                <div className="mt-4 rounded-2xl border border-sky-500/30 bg-sky-500/10 p-3">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Previous Feedback (Before v{currentItem.version_number})</span>
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-sky-100/90">
                    {currentItem.previous_feedback}
                  </p>
                </div>
              )}
          </div>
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
        mediaUrl={annotateItem?.media_url}
        mediaType={annotateItem?.media_type}
        posterUrl={annotateItem?.poster_url}
        inkColor={inkColor}
        initialComment={voice.fullText}
        initialLines={lines}
        initialTexts={texts}
        onClose={() => setAnnotateItem(null)}
        onSubmit={handleFeedbackSubmit}
      />
    </main>
  );
}
