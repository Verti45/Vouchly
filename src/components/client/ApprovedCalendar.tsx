"use client";

import { toLocalDateKey } from "@/lib/utils";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useTransform,
  type PanInfo,
} from "motion/react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Play,
  Image as ImageIcon,
  Check,
  X,
} from "lucide-react";
import type { ContentItem } from "@/types/database";
import { StatusBadge } from "@/components/StatusBadge";

export type CalendarPost = ContentItem & {
  media_type?: "video" | "image";
  media_url?: string;
  poster_url?: string;
};

interface ApprovedCalendarProps {
  items: CalendarPost[];
  isLight?: boolean;
  headerTitle?: string;
  hideBanner?: boolean;
  hideDayStrip?: boolean;
  hideViewToggle?: boolean;
  onGoToFeed?: () => void;
  onSelectPost?: (post: CalendarPost) => void;
  onApprovePost?: (post: CalendarPost) => void;
  onDisapprovePost?: (post: CalendarPost) => void;
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

const PLATFORM_META: Record<
  string,
  { label: string; badge: string; dot: string; short: string }
> = {
  tiktok: {
    label: "TikTok",
    badge: "bg-pink-500/15 text-pink-300 border-pink-500/30",
    dot: "bg-pink-400",
    short: "TT",
  },
  instagram: {
    label: "Instagram",
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    dot: "bg-amber-400",
    short: "IG",
  },
  youtube: {
    label: "YouTube",
    badge: "bg-red-500/15 text-red-300 border-red-500/30",
    dot: "bg-red-400",
    short: "YT",
  },
  linkedin: {
    label: "LinkedIn",
    badge: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    dot: "bg-sky-400",
    short: "IN",
  },
  blog: {
    label: "Blog",
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    dot: "bg-emerald-400",
    short: "BG",
  },
  facebook: {
    label: "Facebook",
    badge: "bg-blue-500/15 text-blue-300 border-blue-500/30",
    dot: "bg-blue-400",
    short: "FB",
  },
  x: {
    label: "X",
    badge: "bg-zinc-500/20 text-zinc-200 border-zinc-500/30",
    dot: "bg-zinc-300",
    short: "X",
  },
};

function getPlatformMeta(platform: string) {
  return (
    PLATFORM_META[platform.toLowerCase()] ?? {
      label: platform,
      badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
      dot: "bg-emerald-400",
      short: platform.slice(0, 2).toUpperCase(),
    }
  );
}

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatShortDate(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  return parseDateKey(dateKey).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function formatWeekday(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return "";
  return parseDateKey(dateKey).toLocaleDateString("en-US", {
    weekday: "long",
  });
}

function getRelativeDayTag(dateKey: string, todayKey: string): string {
  if (dateKey === todayKey) return "Today";
  const dt = parseDateKey(dateKey);
  const today = parseDateKey(todayKey);
  const diffDays = Math.round(
    (dt.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays === 1) return "Tomorrow";
  if (diffDays === -1) return "Yesterday";
  return "";
}

function formatPostTime(plannedPostDate?: string | null): string {
  if (!plannedPostDate) return "";
  // If ISO timestamp with time component (e.g. 2026-12-10T12:00:00+00:00)
  if (plannedPostDate.includes("T")) {
    const dt = new Date(plannedPostDate);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      });
    }
  }
  return "12:00 PM";
}

interface SwipeableCalendarCardProps {
  post: CalendarPost;
  dateKey: string;
  todayKey: string;
  isLight: boolean;
  tiltDeg?: number;
  onSelect?: (post: CalendarPost) => void;
  onApprove?: (post: CalendarPost) => void;
  onDisapprove?: (post: CalendarPost) => void;
}

function SwipeableCalendarCard({
  post,
  dateKey,
  todayKey,
  isLight,
  tiltDeg = 0,
  onSelect,
  onApprove,
  onDisapprove,
}: SwipeableCalendarCardProps) {
  const x = useMotionValue(0);
  const approveOpacity = useTransform(x, [24, 95], [0, 1]);
  const approveScale = useTransform(x, [24, 95], [0.85, 1.08]);
  const disapproveOpacity = useTransform(x, [-95, -24], [1, 0]);
  const disapproveScale = useTransform(x, [-95, -24], [1.08, 0.85]);
  const rotate = useTransform(x, [-160, 0, 160], [-2.5, 0, 2.5]);
  const didDrag = useRef(false);
  const [swipeFlash, setSwipeFlash] = useState<"approve" | "feedback" | null>(
    null
  );

  const isVideo =
    post.media_type === "video" ||
    post.platform === "tiktok" ||
    post.platform === "youtube";
  const relTag = getRelativeDayTag(dateKey, todayKey);
  const isApproved = post.status === "approved";
  const postTime = formatPostTime(post.planned_post_date);

  function handleDragEnd(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    // A quick flick counts too, not only a long drag
    const flicked = Math.abs(info.velocity.x) > 500 && Math.abs(info.offset.x) > 30;
    if (Math.abs(info.offset.x) > 85 || flicked) {
      const approve = info.offset.x > 0;
      setSwipeFlash(approve ? "approve" : "feedback");
      // Carry the card off in the swipe direction before acting
      animate(x, approve ? 420 : -420, { duration: 0.26, ease: [0.32, 0.72, 0, 1] });
      setTimeout(() => {
        (approve ? onApprove : onDisapprove)?.(post);
        setSwipeFlash(null);
        animate(x, 0, { type: "spring", stiffness: 320, damping: 32 });
      }, 260);
    }
    setTimeout(() => {
      didDrag.current = false;
    }, 60);
  }

  return (
    <div
      style={tiltDeg ? { transform: `rotate(${tiltDeg}deg)` } : undefined}
      className="relative mx-[6px]"
    >
      {/* Orange tape strip centered over top border (swipes & sways with the card) */}
      <motion.span
        aria-hidden="true"
        style={{
          x,
          rotate,
          position: "absolute",
          top: "-9px",
          left: "50%",
          marginLeft: "-23px",
          width: "46px",
          height: "18px",
          backgroundColor: "#F96A13",
          borderRadius: "2px",
          zIndex: 20,
        }}
        className="pointer-events-none"
      />
      <div className="relative rounded-[24px]">
      {/* Background swipe reveal hints */}
      <div className={`${isApproved ? "hidden" : "flex"} pointer-events-none absolute inset-0 items-center justify-between px-6`}>
        <motion.div
          style={{ opacity: approveOpacity, scale: approveScale }}
          className="flex items-center gap-2 rounded-full bg-emerald-500/20 px-3.5 py-2 text-xs font-bold tracking-wider text-emerald-400 ring-1 ring-emerald-500/40"
        >
          <Check className="h-4 w-4" />
          APPROVE
        </motion.div>
        <motion.div
          style={{ opacity: disapproveOpacity, scale: disapproveScale }}
          className="flex items-center gap-2 rounded-full bg-amber-400/20 px-3.5 py-2 text-xs font-bold tracking-wider text-amber-400 ring-1 ring-amber-400/40"
        >
          FEEDBACK
          <X className="h-4 w-4" />
        </motion.div>
      </div>

      {/* Draggable Card */}
      <motion.article
        drag={isApproved ? false : "x"}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.85}
        dragTransition={{ bounceStiffness: 450, bounceDamping: 34 }}
        style={{
          x,
          rotate,
          willChange: "transform",
          ...(isLight
            ? {
                boxShadow:
                  "0 12px 32px rgba(124, 45, 18, 0.12), 0 3px 8px rgba(124, 45, 18, 0.06)",
              }
            : {}),
        }}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.98 }}
        animate={
          swipeFlash === "approve"
            ? { scale: 1.02 }
            : swipeFlash === "feedback"
              ? { scale: 0.97 }
              : { scale: 1 }
        }
        transition={{ type: "spring", stiffness: 450, damping: 32, mass: 0.8 }}
        onDragStart={() => {
          didDrag.current = true;
        }}
        onDragEnd={handleDragEnd}
        onClick={() => {
          if (didDrag.current) return;
          onSelect?.(post);
        }}
        className={`relative cursor-pointer overflow-hidden rounded-[24px] p-[18px] transition-colors select-none ${
          isLight
            ? "bg-white/30 shadow-[0_18px_42px_rgba(15,23,42,0.22),0_4px_12px_rgba(15,23,42,0.12)] backdrop-blur-2xl"
            : "bg-[#121214] ring-1 ring-white/[0.09] hover:ring-white/[0.18]"
        }`}
      >
        {/* Live Approve (green) / Feedback (amber) gradient wash while dragging */}
        <motion.div
          style={{ opacity: approveOpacity }}
          className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-r from-emerald-500/35 via-emerald-400/15 to-transparent"
        />
        <motion.div
          style={{ opacity: disapproveOpacity }}
          className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-l from-amber-400/35 via-amber-400/15 to-transparent"
        />

        {/* Approve / Feedback pop overlay */}
        <AnimatePresence>
          {swipeFlash && (
            <motion.div
              key={swipeFlash}
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.05 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className={`pointer-events-none absolute inset-0 z-20 backdrop-blur-[2px] ${
                swipeFlash === "approve"
                  ? "bg-emerald-500/20"
                  : "bg-amber-400/20"
              }`}
            />
          )}
        </AnimatePresence>
        {/* Top Date + Status Row */}
        <div className="mb-[14px] flex items-baseline justify-between gap-2">
          <div className="flex min-w-0 items-baseline">
            <h3
              className={`text-[16px] font-bold tracking-tight ${
                isLight ? "text-[#11131A]" : "text-white"
              }`}
            >
              {formatShortDate(dateKey)}
            </h3>
            <span
              className={`ml-[10px] truncate text-[13px] ${
                isLight ? "text-[#6B7280]" : "text-neutral-400"
              }`}
            >
              {formatWeekday(dateKey)}
              {relTag ? ` · ${relTag}` : isApproved ? " · Completed" : ""}
            </span>
          </div>

          {postTime && (
            <span
              className={`shrink-0 text-[12px] font-medium tabular-nums ${
                isLight ? "text-[#11131A]" : "text-neutral-300"
              }`}
            >
              {postTime}
            </span>
          )}
        </div>

        {/* Inner Media + Details Card */}
        <div
          className={`overflow-hidden ${
            isLight
              ? "bg-transparent p-0 ring-0"
              : "rounded-[20px] bg-black/50 p-3 ring-1 ring-white/[0.07]"
          }`}
        >
          {/* Media Preview */}
          <div
            className={`relative mb-4 aspect-[16/9] w-full overflow-hidden rounded-[16px] ${
              isLight ? "bg-neutral-200/70" : "bg-black"
            }`}
          >
            {post.media_url ? (
              isVideo ? (
                <video
                  src={post.media_url}
                  poster={
                    post.poster_url ||
                    "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
                  }
                  preload="auto"
                  autoPlay
                  loop
                  muted
                  playsInline
                  onLoadedData={(e) => {
                    const v = e.currentTarget;
                    v.muted = true;
                    v.play().catch(() => {});
                  }}
                  className="pointer-events-none h-full w-full object-contain"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={post.media_url}
                  alt={post.title}
                  draggable={false}
                  className="pointer-events-none h-full w-full object-cover"
                />
              )
            ) : (
              <div className="flex h-full w-full items-center justify-center text-neutral-500">
                {isVideo ? (
                  <Play className="h-7 w-7" />
                ) : (
                  <ImageIcon className="h-7 w-7" />
                )}
              </div>
            )}
          </div>

          {/* Title + Caption */}
          <div>
            <p
              className={`mb-1 truncate text-[16px] font-semibold tracking-tight ${
                isLight ? "text-[#11131A]" : "text-white"
              }`}
            >
              {post.title}
            </p>
            {post.caption && (
              <p
                className={`line-clamp-2 text-[13px] ${
                  isLight ? "text-[#6B7280]" : "text-neutral-400"
                }`}
              >
                {post.caption}
              </p>
            )}
          </div>
        </div>
      </motion.article>
      </div>
    </div>
  );
}

export function ApprovedCalendar({
  items,
  isLight = false,
  headerTitle,
  hideBanner = false,
  hideDayStrip = false,
  hideViewToggle = false,
  onSelectPost,
  onApprovePost,
  onDisapprovePost,
}: ApprovedCalendarProps) {
  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const [viewMode, setViewMode] = useState<"cards" | "grid" | "month">("cards");
  const [showAllMonthPosts, setShowAllMonthPosts] = useState(true);
  const [okapiPeeking, setOkapiPeeking] = useState(false);
  const okapiPeekTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function triggerOkapiTapPeek() {
    setOkapiPeeking(true);
    if (okapiPeekTimerRef.current) clearTimeout(okapiPeekTimerRef.current);
    okapiPeekTimerRef.current = setTimeout(() => {
      setOkapiPeeking(false);
      okapiPeekTimerRef.current = null;
    }, 950);
  }
  const [isMonthCollapsed, setIsMonthCollapsed] = useState(false);

  const verticalScrollRef = useRef<HTMLDivElement>(null);
  const monthScrollRef = useRef<HTMLDivElement>(null);
  const dayStripRef = useRef<HTMLDivElement>(null);
  const dayStripDragRef = useRef({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const monthCardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dayBtnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const isProgrammaticScroll = useRef(false);

  const { byDate, sortedDates } = useMemo(() => {
    const map = new Map<string, CalendarPost[]>();
    for (const item of items) {
      const key = item.planned_post_date
        ? toLocalDateKey(item.planned_post_date)
        : todayKey;
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return {
      byDate: map,
      sortedDates: Array.from(map.keys()).sort(),
    };
  }, [items, todayKey]);

  const initialDateKey = useMemo(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = window.sessionStorage.getItem("vouchly_calendar_active_date_v1");
        if (saved && /^\d{4}-\d{2}-\d{2}$/.test(saved)) {
          return saved;
        }
      } catch {}
    }
    const upcoming = sortedDates.find((d) => d >= todayKey);
    return upcoming ?? sortedDates[0] ?? todayKey;
  }, [sortedDates, todayKey]);

  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const dt = parseDateKey(initialDateKey);
    return new Date(dt.getFullYear(), dt.getMonth(), 1);
  });
  const [activeDateKey, setActiveDateKey] = useState<string>(initialDateKey);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem("vouchly_calendar_active_date_v1", activeDateKey);
    } catch {}
  }, [activeDateKey]);

  const isProgrammaticStripScroll = useRef(false);
  const hasPositionedStrip = useRef(false);
  const [stripAnchorMonth, setStripAnchorMonth] = useState<Date>(() =>
    new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1)
  );

  // Continuous ±90-day scrollable strip anchored to stripAnchorMonth (never rebuilds mid-scroll!)
  const weekDays = useMemo(() => {
    const anchor = new Date(
      stripAnchorMonth.getFullYear(),
      stripAnchorMonth.getMonth(),
      15
    );
    const RANGE_DAYS = 90;
    return Array.from({ length: RANGE_DAYS * 2 + 1 }, (_, idx) => {
      const dt = new Date(
        anchor.getFullYear(),
        anchor.getMonth(),
        anchor.getDate() + (idx - RANGE_DAYS)
      );
      const key = toDateKey(dt);
      const pendingOnDay = (byDate.get(key) ?? []).filter(
        (p) => p.status === "pending" || p.status === "resubmitted"
      ).length;
      return {
        dateKey: key,
        dayNum: dt.getDate(),
        shortWeekday: dt.toLocaleDateString("en-US", { weekday: "short" }),
        isToday: key === todayKey,
        count: pendingOnDay,
      };
    });
  }, [stripAnchorMonth, todayKey, byDate]);

  // Keep the active day centered: instant on mount/tab-switch (no flying across 90 days), smooth on day tap
  useEffect(() => {
    if (viewMode !== "cards") {
      hasPositionedStrip.current = false;
      return;
    }
    const strip = dayStripRef.current;
    const btn = dayBtnRefs.current.get(activeDateKey);
    if (!strip || !btn) return;
    isProgrammaticStripScroll.current = true;
    const targetLeft = Math.max(
      0,
      btn.offsetLeft - strip.clientWidth / 2 + btn.offsetWidth / 2
    );
    if (!hasPositionedStrip.current) {
      strip.scrollLeft = targetLeft;
      hasPositionedStrip.current = true;
      const timer = setTimeout(() => {
        isProgrammaticStripScroll.current = false;
      }, 150);
      return () => clearTimeout(timer);
    }
    strip.scrollTo({ left: targetLeft, behavior: "smooth" });
    const timer = setTimeout(() => {
      isProgrammaticStripScroll.current = false;
    }, 550);
    return () => clearTimeout(timer);
  }, [activeDateKey, viewMode]);

  // All posts in the currently viewed month (for summary counts)
  const monthPosts = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const prefix = `${year}-${String(month + 1).padStart(2, "0")}-`;
    const list: { post: CalendarPost; dateKey: string }[] = [];
    for (const dateKey of sortedDates) {
      if (!dateKey.startsWith(prefix)) continue;
      for (const post of byDate.get(dateKey) ?? []) {
        list.push({ post, dateKey });
      }
    }
    return list;
  }, [viewMonth, sortedDates, byDate]);

  // Only pending/resubmitted posts appear in the active Cards review queue (or all passed items when hideBanner is used for Approved tab)
  const pendingMonthPosts = useMemo(
    () =>
      hideBanner
        ? monthPosts
        : monthPosts.filter(
            (p) => p.post.status === "pending" || p.post.status === "resubmitted"
          ),
    [monthPosts, hideBanner]
  );

  // When the first pending card changes (e.g. after approve/feedback), smoothly jump the day strip to the new first card
  const firstPendingDateKey = pendingMonthPosts[0]?.dateKey ?? null;
  useEffect(() => {
    if (viewMode === "cards" && firstPendingDateKey) {
      setActiveDateKey(firstPendingDateKey);
    }
  }, [firstPendingDateKey, viewMode]);

  const allPendingEntries = useMemo(() => {
    const list: { post: CalendarPost; dateKey: string }[] = [];
    for (const dateKey of sortedDates) {
      for (const post of byDate.get(dateKey) ?? []) {
        if (post.status === "pending" || post.status === "resubmitted") {
          list.push({ post, dateKey });
        }
      }
    }
    return list;
  }, [sortedDates, byDate]);

  const totalPendingCount = allPendingEntries.length;

  function jumpToFirstPendingCreative() {
    const first = allPendingEntries[0];
    if (!first) return;
    const dt = parseDateKey(first.dateKey);
    const targetMonth = new Date(dt.getFullYear(), dt.getMonth(), 1);
    setViewMode("cards");
    setViewMonth(targetMonth);
    setStripAnchorMonth(targetMonth);
    setActiveDateKey(first.dateKey);
    setTimeout(() => {
      scrollToDayCard(first.dateKey);
    }, 60);
  }
  const approvedCount = useMemo(
    () => monthPosts.filter((p) => p.post.status === "approved").length,
    [monthPosts]
  );

  const monthCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    return Array.from({ length: totalCells }, (_, i) => {
      const dt = new Date(year, month, 1 - startOffset + i);
      const dateKey = toDateKey(dt);
      return {
        dateKey,
        dayNum: dt.getDate(),
        inMonth: dt.getMonth() === month,
        isToday: dateKey === todayKey,
      };
    });
  }, [viewMonth, todayKey]);

  const monthWeeks = useMemo(() => {
    const weeks: Array<typeof monthCells> = [];
    for (let i = 0; i < monthCells.length; i += 7) {
      weeks.push(monthCells.slice(i, i + 7));
    }
    return weeks;
  }, [monthCells]);

  function handleMonthScroll() {
    const container = monthScrollRef.current;
    if (!container) return;
    const shouldCollapse = container.scrollTop > 20;
    if (shouldCollapse !== isMonthCollapsed) {
      setIsMonthCollapsed(shouldCollapse);
    }
    const containerTop = container.getBoundingClientRect().top;
    let closestDateKey: string | null = null;
    let closestDist = Infinity;
    for (const [key, el] of monthCardRefs.current.entries()) {
      const rect = el.getBoundingClientRect();
      const dist = Math.abs(rect.top - containerTop - 12);
      if (dist < closestDist) {
        closestDist = dist;
        closestDateKey = key;
      }
    }
    if (closestDateKey && closestDateKey !== activeDateKey) {
      setActiveDateKey(closestDateKey);
    }
  }

  const monthLabel = viewMonth.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
  const shortMonthName = viewMonth.toLocaleDateString("en-US", {
    month: "long",
  });

  // Smoothly center the active day pill in the top horizontal strip whenever activeDateKey changes
  useEffect(() => {
    const btn = dayBtnRefs.current.get(activeDateKey);
    const strip = dayStripRef.current;
    if (!btn || !strip) return;
    const targetLeft =
      btn.offsetLeft - strip.clientWidth / 2 + btn.clientWidth / 2;
    strip.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: "smooth",
    });
  }, [activeDateKey, viewMode]);

  // Scroll-spy: as user smoothly scrolls vertical cards, automatically switch the active day
  function handleVerticalScroll() {
    if (isProgrammaticScroll.current) return;
    const container = verticalScrollRef.current;
    if (!container) return;
    const containerTop = container.getBoundingClientRect().top;
    let closestDateKey: string | null = null;
    let closestDist = Infinity;

    for (const [key, el] of cardRefs.current.entries()) {
      const rect = el.getBoundingClientRect();
      const dist = Math.abs(rect.top - containerTop - 12);
      if (dist < closestDist) {
        closestDist = dist;
        closestDateKey = key;
      }
    }

    if (closestDateKey && closestDateKey !== activeDateKey) {
      setActiveDateKey(closestDateKey);
    }
  }

  function scrollToDayCard(dateKey: string) {
    setActiveDateKey(dateKey);
    const dt = parseDateKey(dateKey);
    if (
      dt.getFullYear() !== viewMonth.getFullYear() ||
      dt.getMonth() !== viewMonth.getMonth()
    ) {
      setViewMonth(new Date(dt.getFullYear(), dt.getMonth(), 1));
    }
    const targetEl = cardRefs.current.get(dateKey);
    const container = verticalScrollRef.current;
    if (targetEl && container) {
      isProgrammaticScroll.current = true;
      const top =
        targetEl.getBoundingClientRect().top -
        container.getBoundingClientRect().top +
        container.scrollTop -
        8;
      container.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      setTimeout(() => {
        isProgrammaticScroll.current = false;
      }, 450);
    }
  }

  function shiftMonth(delta: number) {
    const nextMonth = new Date(
      viewMonth.getFullYear(),
      viewMonth.getMonth() + delta,
      1
    );
    setViewMonth(nextMonth);
    setStripAnchorMonth(nextMonth);
    setActiveDateKey(toDateKey(nextMonth));
    if (verticalScrollRef.current) {
      verticalScrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function jumpToFirstOfMonth() {
    const firstKey = toDateKey(viewMonth);
    setActiveDateKey(firstKey);
    if (verticalScrollRef.current) {
      verticalScrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  return (
    <section
      className={`relative mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col overflow-hidden pt-[20px] ${
        isLight
          ? "bg-[linear-gradient(180deg,_#FFC3A0_0%,_#FECF6A_24%,_#A1E3FF_50%,_#ffffff_76%,_#ffffff_100%)]"
          : "bg-[#121316]"
      }`}
    >
      {/* Living Animated Aura Mesh Gradient (top 76%, softly fading to white) */}
      {isLight && (
        <div
          aria-hidden="true"
          style={{
            WebkitMaskImage:
              "linear-gradient(to bottom, black 58%, transparent 100%)",
            maskImage:
              "linear-gradient(to bottom, black 58%, transparent 100%)",
          }}
          className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[76%] overflow-hidden"
        >
          {/* Sky blue (#A1E3FF) aura blob */}
          <motion.div
            animate={{
              x: [0, -110, 45, 0],
              y: [0, 75, -35, 0],
              scale: [1, 1.22, 0.9, 1],
            }}
            transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
            className="absolute -top-12 -right-12 h-80 w-80 rounded-full bg-[#A1E3FF]/85 blur-[56px]"
          />
          {/* Coral pink (#FF9A8B) aura blob */}
          <motion.div
            animate={{
              x: [0, 115, -35, 0],
              y: [0, -55, 85, 0],
              scale: [1, 1.2, 0.92, 1],
            }}
            transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
            className="absolute top-12 -left-16 h-80 w-80 rounded-full bg-[#FF9A8B]/85 blur-[56px]"
          />
          {/* Golden sunrise (#FECF6A) + peach (#FFC3A0) aura blob */}
          <motion.div
            animate={{
              x: [0, -70, 80, 0],
              y: [0, 50, -40, 0],
              scale: [1, 1.16, 0.92, 1],
            }}
            transition={{ duration: 6.5, repeat: Infinity, ease: "easeInOut" }}
            className="absolute top-10 left-1/4 h-72 w-72 rounded-full bg-[#FECF6A]/75 blur-[54px]"
          />
          {/* Luminous soft white center halo */}
          <motion.div
            animate={{
              x: [0, -45, 55, 0],
              y: [0, 35, -30, 0],
              scale: [1, 1.12, 0.94, 1],
            }}
            transition={{ duration: 7.5, repeat: Infinity, ease: "easeInOut" }}
            className="absolute top-20 left-1/3 h-52 w-52 rounded-full bg-white/60 blur-[48px]"
          />
        </div>
      )}
      {/* Peeking Okapi mascot (50% of body peeking from left edge) */}
      {!hideBanner && (
        <motion.img
          src="/okapi-peek.png"
          alt="Okapi"
          draggable={false}
          onMouseEnter={() => {
            if (okapiPeekTimerRef.current) clearTimeout(okapiPeekTimerRef.current);
            setOkapiPeeking(true);
          }}
          onMouseLeave={() => {
            setOkapiPeeking(false);
          }}
          onClick={triggerOkapiTapPeek}
          initial={{ x: 0, rotate: 18, scale: 1 }}
          animate={
            okapiPeeking
              ? { x: 10, rotate: 20, scale: 1.02 }
              : { x: 0, rotate: 18, scale: 1 }
          }
          transition={
            okapiPeeking
              ? { type: "spring", stiffness: 320, damping: 20 }
              : { duration: 0.85, ease: [0.22, 1, 0.36, 1] }
          }
          style={{
            position: "absolute",
            left: "-134px",
            top: "-7px",
            width: "333px",
            height: "auto",
            zIndex: 0,
          }}
          className="cursor-pointer select-none drop-shadow-[0_10px_18px_rgba(0,0,0,0.12)]"
        />
      )}
      {/* 2. Full-Width Card / Grid / Month Segmented Control */}
      {!hideViewToggle && (
        <div className="mb-4 shrink-0 px-4">
          <div
            className={`grid grid-cols-3 rounded-[16px] p-1 ${
              isLight
                ? "bg-white/30 shadow-[0_14px_34px_rgba(15,23,42,0.2),0_4px_10px_rgba(15,23,42,0.1)] backdrop-blur-xl"
                : "bg-white/[0.08]"
            }`}
          >
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className={`rounded-[12px] py-[10px] text-[14px] font-medium transition cursor-pointer ${
                viewMode === "cards"
                  ? isLight
                    ? "bg-[#111521] text-white"
                    : "bg-white text-black"
                  : isLight
                    ? "bg-transparent text-[#4B5563] hover:text-[#11131A]"
                    : "bg-transparent text-neutral-400 hover:text-white"
              }`}
            >
              Card
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`rounded-[12px] py-[10px] text-[14px] font-medium transition cursor-pointer ${
                viewMode === "grid"
                  ? isLight
                    ? "bg-[#111521] text-white"
                    : "bg-white text-black"
                  : isLight
                    ? "bg-transparent text-[#4B5563] hover:text-[#11131A]"
                    : "bg-transparent text-neutral-400 hover:text-white"
              }`}
            >
              Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode("month")}
              className={`rounded-[12px] py-[10px] text-[14px] font-medium transition cursor-pointer ${
                viewMode === "month"
                  ? isLight
                    ? "bg-[#111521] text-white"
                    : "bg-white text-black"
                  : isLight
                    ? "bg-transparent text-[#4B5563] hover:text-[#11131A]"
                    : "bg-transparent text-neutral-400 hover:text-white"
              }`}
            >
              Month
            </button>
          </div>
        </div>
      )}

      {/* 3. Hero Approval Count Banner */}
      {!hideBanner && (
      <div className="mb-3 shrink-0 px-4">
        <div className="relative py-7 pr-1 pl-[24%] text-left">
          <p
            style={{
              textShadow:
                "0 2px 10px rgba(15, 23, 42, 0.35), 0 1px 3px rgba(15, 23, 42, 0.28)",
            }}
            className="relative z-10 text-[32px] leading-[1.12] font-bold tracking-[-0.075rem] text-white"
          >
            <span className="block whitespace-nowrap">
              You have{" "}
              <motion.button
                type="button"
                onClick={jumpToFirstPendingCreative}
                disabled={totalPendingCount === 0}
                animate={
                  totalPendingCount > 0
                    ? {
                        rotate: [0, -3.5, 3.5, -2, 2, 0],
                        scale: [1, 1.04, 1.04, 1.02, 1, 1],
                      }
                    : undefined
                }
                transition={{
                  duration: 0.55,
                  repeat: Infinity,
                  repeatDelay: 3.5,
                  ease: "easeInOut",
                }}
                className={`inline-block text-[#F96A13] transition ${
                  totalPendingCount > 0
                    ? "cursor-pointer border-b-2 border-dashed border-[#F96A13]/80 pb-0.5 hover:opacity-85 active:scale-95"
                    : "cursor-default"
                }`}
              >
                {totalPendingCount} creative{totalPendingCount === 1 ? "" : "s"}
              </motion.button>
            </span>
            <span className="block whitespace-nowrap">needed for approval</span>
          </p>
        </div>
      </div>
      )}

      {/* Month Header: <  December 2026  > (right above the day strip) */}
      <div className="relative z-10 mb-3 flex shrink-0 items-center justify-between px-4">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          aria-label="Previous month"
          className={`flex h-9 w-9 items-center justify-center rounded-full transition cursor-pointer ${
            isLight
              ? "bg-white/30 text-[#11131A] shadow-[0_12px_28px_rgba(15,23,42,0.22),0_3px_8px_rgba(15,23,42,0.12)] backdrop-blur-xl hover:bg-white/50"
              : "bg-white/[0.08] text-neutral-200 hover:bg-white/[0.14]"
          }`}
        >
          <ChevronLeft className="h-4 w-4 stroke-[2.25]" />
        </button>

        <button
          type="button"
          onClick={jumpToFirstOfMonth}
          title="Jump to 1st of month"
          className={`rounded-full px-3 py-1 text-[17px] font-semibold tracking-tight transition cursor-pointer ${
            isLight
              ? "text-[#11131A] hover:bg-black/[0.04]"
              : "text-white hover:bg-white/[0.08]"
          }`}
        >
          {headerTitle ?? monthLabel}
        </button>

        <button
          type="button"
          onClick={() => shiftMonth(1)}
          aria-label="Next month"
          className={`flex h-9 w-9 items-center justify-center rounded-full transition cursor-pointer ${
            isLight
              ? "bg-white/30 text-[#11131A] shadow-[0_12px_28px_rgba(15,23,42,0.22),0_3px_8px_rgba(15,23,42,0.12)] backdrop-blur-xl hover:bg-white/50"
              : "bg-white/[0.08] text-neutral-200 hover:bg-white/[0.14]"
          }`}
        >
          <ChevronRight className="h-4 w-4 stroke-[2.25]" />
        </button>
      </div>

      {/* ── VERTICAL SMOOTH-SCROLL CARDS VIEW ── */}
      {viewMode === "cards" && (
        <>
          {/* 4. Horizontally Scrollable Day Strip (aligned to 22px gutter) */}
          {!hideDayStrip && (
          <div
            className={`mx-4 mb-3 shrink-0 rounded-[18px] ${
              isLight
                ? "bg-white/30 px-1 py-1 shadow-[0_14px_34px_rgba(15,23,42,0.2),0_4px_10px_rgba(15,23,42,0.1)] backdrop-blur-xl"
                : ""
            }`}
          >
            <div
              ref={dayStripRef}
              onScroll={(e) => {
                if (isProgrammaticStripScroll.current) return;
                const strip = e.currentTarget;
                const centerX = strip.scrollLeft + strip.clientWidth / 2;
                let closestKey: string | null = null;
                let minDist = Infinity;
                for (const [key, btn] of dayBtnRefs.current.entries()) {
                  const btnCenter = btn.offsetLeft + btn.offsetWidth / 2;
                  const dist = Math.abs(btnCenter - centerX);
                  if (dist < minDist) {
                    minDist = dist;
                    closestKey = key;
                  }
                }
                if (closestKey) {
                  const dt = parseDateKey(closestKey);
                  if (
                    dt.getFullYear() !== viewMonth.getFullYear() ||
                    dt.getMonth() !== viewMonth.getMonth()
                  ) {
                    setViewMonth(new Date(dt.getFullYear(), dt.getMonth(), 1));
                  }
                }
              }}
              onWheel={(e) => {
                if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                  e.preventDefault();
                  e.currentTarget.scrollBy({
                    left: e.deltaY * 1.1,
                    behavior: "smooth",
                  });
                }
              }}
              onMouseDown={(e) => {
                dayStripDragRef.current = {
                  isDown: true,
                  startX: e.pageX - e.currentTarget.offsetLeft,
                  scrollLeft: e.currentTarget.scrollLeft,
                  moved: false,
                };
              }}
              onMouseMove={(e) => {
                if (!dayStripDragRef.current.isDown) return;
                const x = e.pageX - e.currentTarget.offsetLeft;
                const walk = x - dayStripDragRef.current.startX;
                if (Math.abs(walk) > 4) {
                  dayStripDragRef.current.moved = true;
                  e.preventDefault();
                  e.currentTarget.scrollLeft =
                    dayStripDragRef.current.scrollLeft - walk;
                }
              }}
              onMouseUp={() => {
                dayStripDragRef.current.isDown = false;
              }}
              onMouseLeave={() => {
                dayStripDragRef.current.isDown = false;
              }}
              style={{
                WebkitOverflowScrolling: "touch",
                WebkitMaskImage:
                  "linear-gradient(to right, transparent 0%, black 5%, black 95%, transparent 100%)",
                maskImage:
                  "linear-gradient(to right, transparent 0%, black 5%, black 95%, transparent 100%)",
              }}
              className="flex items-center gap-1.5 overflow-x-auto px-0.5 text-center touch-pan-x select-none cursor-grab active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {weekDays.map((d) => {
                const isActive = d.dateKey === activeDateKey;
                const hasPosts = d.count > 0;
                return (
                  <button
                    key={d.dateKey}
                    ref={(el) => {
                      if (el) dayBtnRefs.current.set(d.dateKey, el);
                      else dayBtnRefs.current.delete(d.dateKey);
                    }}
                    type="button"
                    onClick={() => {
                      if (dayStripDragRef.current.moved) {
                        dayStripDragRef.current.moved = false;
                        return;
                      }
                      scrollToDayCard(d.dateKey);
                    }}
                    className="relative flex w-[48px] shrink-0 flex-col items-center justify-center rounded-[16px] px-1 py-[10px] transition cursor-pointer"
                  >
                    {isActive && (
                      <motion.span
                        layoutId="active-calendar-day-pill"
                        transition={{
                          type: "spring",
                          stiffness: 420,
                          damping: 32,
                        }}
                        className={`absolute inset-0 rounded-[16px] ${
                          isLight ? "bg-[#111521]" : "bg-white"
                        }`}
                      />
                    )}
                    <span
                      className={`relative z-10 text-[11px] font-medium ${
                        isActive
                          ? isLight
                            ? "text-white"
                            : "text-black"
                          : hasPosts
                            ? "text-[#F96A13]"
                            : "text-[#6B7280]"
                      }`}
                    >
                      {d.shortWeekday}
                    </span>
                    <span
                      className={`relative z-10 mt-0.5 text-[16px] tabular-nums ${
                        isActive
                          ? isLight
                            ? "font-semibold text-white"
                            : "font-semibold text-black"
                          : hasPosts
                            ? "font-semibold text-[#F96A13]"
                            : isLight
                              ? "font-medium text-[#11131A]"
                              : "font-medium text-neutral-200"
                      }`}
                    >
                      {d.dayNum}
                    </span>
                    <span
                      className={`relative z-10 mt-1 h-1 w-1 rounded-full ${
                        hasPosts
                          ? isActive
                            ? isLight
                              ? "bg-white"
                              : "bg-black"
                            : "bg-[#F96A13]"
                          : "bg-transparent"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
          )}

          {/* Vertically Scrollable Swipeable Post Cards */}
          <div
            ref={verticalScrollRef}
            onScroll={handleVerticalScroll}
            className="screen-in flex min-h-0 flex-1 flex-col gap-[26px] overflow-y-auto scroll-smooth px-4 pt-3 pb-[var(--nav-clearance,max(2.5rem,calc(env(safe-area-inset-bottom)+1.5rem)))] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {pendingMonthPosts.length === 0 ? (
              <div
                className={`my-auto flex flex-col items-center justify-center rounded-[26px] border border-dashed p-10 text-center ${
                  isLight
                    ? "border-white/75 bg-white/65 shadow-sm backdrop-blur-xl"
                    : "border-white/[0.1] bg-[#121214]"
                }`}
              >
                <CalendarIcon className="h-7 w-7 text-neutral-500" />
                <p
                  className={`mt-3 text-sm font-semibold ${
                    isLight ? "text-neutral-900" : "text-white"
                  }`}
                >
                  All caught up for {shortMonthName}
                </p>
                <p className="mt-1 text-xs text-neutral-500">
                  Switch to Month view to see approved posts.
                </p>
              </div>
            ) : (
              <AnimatePresence mode="popLayout">
                {pendingMonthPosts.map(({ post, dateKey }, idx) => (
                  <motion.div
                    key={post.id}
                    layout
                    initial={{ opacity: 0, y: 16, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.92, y: -12 }}
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    ref={(el) => {
                      if (el) {
                        cardRefs.current.set(dateKey, el);
                      } else {
                        cardRefs.current.delete(dateKey);
                      }
                    }}
                  >
                    <SwipeableCalendarCard
                      post={post}
                      dateKey={dateKey}
                      todayKey={todayKey}
                      isLight={isLight}
                      tiltDeg={idx % 2 === 0 ? -1.8 : 1.8}
                      onSelect={onSelectPost}
                      onApprove={onApprovePost}
                      onDisapprove={onDisapprovePost}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
          </div>
        </>
      )}

      {/* ── 3-COLUMN APPROVED GRID VIEW ── */}
      {viewMode === "grid" && (
        <div className="screen-in min-h-0 flex-1 overflow-y-auto pb-[var(--nav-clearance,max(2.5rem,calc(env(safe-area-inset-bottom)+1.5rem)))] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(() => {
            const approvedList = items.filter((p) => p.status === "approved");
            if (approvedList.length === 0) {
              return (
                <div
                  className={`mx-4 mt-4 rounded-[24px] border border-dashed p-8 text-center ${
                    isLight
                      ? "border-white/75 bg-white/65 shadow-sm backdrop-blur-xl"
                      : "border-white/[0.1] bg-[#121212]"
                  }`}
                >
                  <CalendarIcon
                    className={`mx-auto h-6 w-6 ${
                      isLight ? "text-neutral-400" : "text-neutral-500"
                    }`}
                  />
                  <p
                    className={`mt-2.5 text-sm font-semibold ${
                      isLight ? "text-[#11131A]" : "text-neutral-200"
                    }`}
                  >
                    No approved posts yet
                  </p>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    Swipe right on a card to approve it and see it here.
                  </p>
                </div>
              );
            }
            return (
              <div className="grid grid-cols-3 gap-0.5">
                {approvedList.map((post) => {
                  const isVid =
                    post.media_type === "video" ||
                    /\.(mp4|mov|webm)(\?|$)/i.test(post.media_url ?? "");
                  return (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => onSelectPost?.(post)}
                      className={`group relative aspect-[3/4] w-full overflow-hidden cursor-pointer ${
                        isLight ? "bg-neutral-200" : "bg-neutral-900"
                      }`}
                    >
                      {isVid && post.media_url ? (
                        <video
                          src={post.media_url}
                          poster={
                            post.poster_url ||
                            "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
                          }
                          muted
                          playsInline
                          preload="auto"
                          onLoadedMetadata={(e) => {
                            const v = e.currentTarget;
                            if (v.currentTime === 0 && v.duration > 0.1) {
                              v.currentTime = 0.1;
                            }
                          }}
                          className="pointer-events-none h-full w-full object-cover"
                        />
                      ) : post.media_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={post.media_url}
                          alt={post.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center p-2 text-[10px] text-neutral-500">
                          {post.title}
                        </div>
                      )}
                      {isVid && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-md bg-white text-neutral-900 shadow"
                        >
                          <Play className="h-3 w-3 fill-current" />
                        </span>
                      )}
                      {(() => {
                        const rawDate = post.planned_post_date ?? post.created_at;
                        if (!rawDate) return null;
                        const dt = new Date(rawDate);
                        if (Number.isNaN(dt.getTime())) return null;
                        const month = dt.toLocaleDateString("en-US", { month: "short" });
                        const day = dt.getDate();
                        const time = dt.toLocaleTimeString("en-US", {
                          hour: "numeric",
                          minute: "2-digit",
                        });
                        return (
                          <p className="pointer-events-none absolute bottom-1 left-1 text-[10px] font-semibold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
                            {`${month}, ${day} ${time}`}
                          </p>
                        );
                      })()}
                    </button>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* ── COMPACT MONTH GRID VIEW (collapses smoothly to 1 week row on scroll) ── */}
      {viewMode === "month" && (
        <motion.div
          key="month-view-container"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="screen-in mx-auto flex min-h-0 w-full flex-1 flex-col gap-3 overflow-hidden px-4"
        >
          <motion.div
            layout
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className={`shrink-0 overflow-hidden rounded-[24px] p-4 ${
              isLight
                ? "bg-white/30 shadow-[0_14px_34px_rgba(15,23,42,0.2),0_4px_10px_rgba(15,23,42,0.1)] backdrop-blur-xl"
                : "bg-[#121212] ring-1 ring-white/[0.08]"
            }`}
          >
            <div className="mb-2 grid grid-cols-7 text-center text-[10px] font-semibold text-neutral-500">
              {WEEKDAYS.map((d, i) => (
                <div key={i}>{d}</div>
              ))}
            </div>
            <div className="flex flex-col">
              <AnimatePresence initial={false}>
                {monthWeeks.map((week, weekIdx) => {
                  const containsActive = week.some(
                    (c) => c.dateKey === activeDateKey
                  );
                  const isVisible =
                    !isMonthCollapsed ||
                    containsActive ||
                    (!monthWeeks.some((w) =>
                      w.some((c) => c.dateKey === activeDateKey)
                    ) &&
                      weekIdx === 0);
                  if (!isVisible) return null;
                  return (
                    <motion.div
                      key={week[0]?.dateKey ?? weekIdx}
                      layout
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{
                        duration: 0.24,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="grid grid-cols-7 overflow-hidden py-1"
                    >
                      {week.map((cell) => {
                        const cellPosts = byDate.get(cell.dateKey) ?? [];
                        const hasApproved = cellPosts.some(
                          (p) => p.status === "approved"
                        );
                        const hasPending = cellPosts.some(
                          (p) =>
                            p.status === "pending" || p.status === "resubmitted"
                        );
                        const isSelected = cell.dateKey === activeDateKey;
                        return (
                          <button
                            key={cell.dateKey}
                            type="button"
                            onClick={() => {
                              setActiveDateKey(cell.dateKey);
                              setShowAllMonthPosts(true);
                              const targetEl = monthCardRefs.current.get(
                                cell.dateKey
                              );
                              const container = monthScrollRef.current;
                              if (targetEl && container) {
                                const top =
                                  targetEl.getBoundingClientRect().top -
                                  container.getBoundingClientRect().top +
                                  container.scrollTop -
                                  8;
                                container.scrollTo({
                                  top: Math.max(0, top),
                                  behavior: "smooth",
                                });
                              }
                            }}
                            className={`flex flex-col items-center gap-1 py-0.5 cursor-pointer ${
                              cell.inMonth ? "" : "opacity-30"
                            }`}
                          >
                            <span
                              className={`flex h-8 w-8 items-center justify-center rounded-xl text-xs font-medium transition ${
                                isSelected
                                  ? isLight
                                    ? "bg-[#111521] font-semibold text-white"
                                    : "bg-white font-semibold text-black"
                                  : cell.isToday
                                    ? "bg-emerald-500/20 text-emerald-400"
                                    : isLight
                                      ? "text-neutral-800 hover:bg-black/[0.06]"
                                      : "text-neutral-200 hover:bg-white/[0.08]"
                              }`}
                            >
                              {cell.dayNum}
                            </span>
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                hasApproved
                                  ? "bg-orange-500"
                                  : hasPending
                                    ? "bg-amber-300"
                                    : "bg-transparent"
                              }`}
                            />
                          </button>
                        );
                      })}
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </motion.div>

          {/* Full visual post cards below the Month calendar (scrolls independently & collapses calendar) */}
          <div
            ref={monthScrollRef}
            onScroll={handleMonthScroll}
            className="screen-in flex min-h-0 flex-1 flex-col gap-[26px] overflow-y-auto scroll-smooth pt-3 pb-[var(--nav-clearance,max(2.5rem,calc(env(safe-area-inset-bottom)+1.5rem)))] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {(() => {
              const displayedMonthPosts = showAllMonthPosts
                ? pendingMonthPosts
                : (byDate.get(activeDateKey) ?? [])
                    .filter(
                      (p) =>
                        p.status === "pending" || p.status === "resubmitted"
                    )
                    .map((post) => ({
                      post,
                      dateKey: activeDateKey,
                    }));
              if (displayedMonthPosts.length === 0) {
                return (
                  <div
                    className={`rounded-[24px] border border-dashed p-6 text-center text-xs ${
                      isLight
                        ? "border-white/75 bg-white/65 text-neutral-600 shadow-sm backdrop-blur-xl"
                        : "border-white/[0.1] bg-[#121212] text-neutral-400"
                    }`}
                  >
                    {showAllMonthPosts
                      ? `No posts scheduled in ${shortMonthName}.`
                      : `No posts on ${formatShortDate(activeDateKey)}.`}
                  </div>
                );
              }
              return displayedMonthPosts.map(({ post, dateKey }, idx) => (
                <div
                  key={post.id}
                  ref={(el) => {
                    if (el) monthCardRefs.current.set(dateKey, el);
                    else monthCardRefs.current.delete(dateKey);
                  }}
                >
                  <SwipeableCalendarCard
                    post={post}
                    dateKey={dateKey}
                    todayKey={todayKey}
                    isLight={isLight}
                    tiltDeg={idx % 2 === 0 ? -1.8 : 1.8}
                    onSelect={onSelectPost}
                    onApprove={onApprovePost}
                    onDisapprove={onDisapprovePost}
                  />
                </div>
              ));
            })()}
          </div>
        </motion.div>
      )}
    </section>
  );
}
