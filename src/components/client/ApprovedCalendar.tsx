"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AnimatePresence,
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
  onSelect?: (post: CalendarPost) => void;
  onApprove?: (post: CalendarPost) => void;
  onDisapprove?: (post: CalendarPost) => void;
}

function SwipeableCalendarCard({
  post,
  dateKey,
  todayKey,
  isLight,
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
    if (info.offset.x > 85) {
      setSwipeFlash("approve");
      setTimeout(() => {
        onApprove?.(post);
        setSwipeFlash(null);
      }, 240);
    } else if (info.offset.x < -85) {
      setSwipeFlash("feedback");
      setTimeout(() => {
        onDisapprove?.(post);
        setSwipeFlash(null);
      }, 240);
    }
    setTimeout(() => {
      didDrag.current = false;
    }, 60);
  }

  return (
    <div className="relative overflow-hidden rounded-[26px]">
      {/* Background swipe reveal hints */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-between px-6">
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
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.55}
        dragTransition={{ bounceStiffness: 450, bounceDamping: 34 }}
        style={{ x, rotate, willChange: "transform" }}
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
        className={`relative cursor-pointer overflow-hidden rounded-[26px] p-4 ring-1 transition-colors select-none ${
          isLight
            ? "bg-white ring-indigo-500/20 shadow-sm hover:ring-indigo-500/35"
            : "bg-[#121214] ring-white/[0.09] hover:ring-white/[0.18]"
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
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-baseline gap-2">
            <h3
              className={`text-[15px] font-bold tracking-tight ${
                isLight ? "text-neutral-950" : "text-white"
              }`}
            >
              {formatShortDate(dateKey)}
            </h3>
            <span className="truncate text-xs text-neutral-500">
              {formatWeekday(dateKey)}
              {relTag ? ` · ${relTag}` : isApproved ? " · Completed" : ""}
            </span>
          </div>

          {postTime && (
            <span
              className={`shrink-0 text-xs font-medium tabular-nums ${
                isLight ? "text-neutral-500" : "text-neutral-400"
              }`}
            >
              {postTime}
            </span>
          )}
        </div>

        {/* Inner Media + Details Card */}
        <div
          className={`overflow-hidden rounded-[20px] p-3 ring-1 ${
            isLight
              ? "bg-neutral-50/90 ring-black/[0.06]"
              : "bg-black/50 ring-white/[0.07]"
          }`}
        >
          {/* Media Preview */}
          <div
            className={`relative aspect-[16/10] w-full overflow-hidden rounded-2xl ${
              isLight ? "bg-neutral-200/70" : "bg-black"
            }`}
          >
            {post.media_url ? (
              isVideo ? (
                <video
                  src={post.media_url}
                  poster={post.poster_url || undefined}
                  autoPlay
                  loop
                  muted
                  playsInline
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
          <div className="mt-3">
            <p
              className={`truncate text-sm font-bold tracking-tight ${
                isLight ? "text-neutral-950" : "text-white"
              }`}
            >
              {post.title}
            </p>
            {post.caption && (
              <p className="mt-0.5 line-clamp-2 text-xs text-neutral-500">
                {post.caption}
              </p>
            )}
          </div>
        </div>
      </motion.article>
    </div>
  );
}

export function ApprovedCalendar({
  items,
  isLight = false,
  onSelectPost,
  onApprovePost,
  onDisapprovePost,
}: ApprovedCalendarProps) {
  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const [viewMode, setViewMode] = useState<"cards" | "month">("cards");
  const [showAllMonthPosts, setShowAllMonthPosts] = useState(true);

  const verticalScrollRef = useRef<HTMLDivElement>(null);
  const dayStripRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dayBtnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const isProgrammaticScroll = useRef(false);

  const { byDate, sortedDates } = useMemo(() => {
    const map = new Map<string, CalendarPost[]>();
    for (const item of items) {
      const key = item.planned_post_date?.slice(0, 10) || todayKey;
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
    const upcoming = sortedDates.find((d) => d >= todayKey);
    return upcoming ?? sortedDates[0] ?? todayKey;
  }, [sortedDates, todayKey]);

  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const dt = parseDateKey(initialDateKey);
    return new Date(dt.getFullYear(), dt.getMonth(), 1);
  });
  const [activeDateKey, setActiveDateKey] = useState<string>(initialDateKey);

  // All days in the currently viewed month for the horizontal day strip
  const monthDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: daysInMonth }, (_, i) => {
      const dt = new Date(year, month, i + 1);
      const key = toDateKey(dt);
      const pendingOnDay = (byDate.get(key) ?? []).filter(
        (p) => p.status === "pending" || p.status === "resubmitted"
      ).length;
      return {
        dateKey: key,
        dayNum: i + 1,
        shortWeekday: dt.toLocaleDateString("en-US", { weekday: "short" }),
        isToday: key === todayKey,
        count: pendingOnDay,
      };
    });
  }, [viewMonth, todayKey, byDate]);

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

  // Only pending/resubmitted posts appear in the active Cards review queue
  const pendingMonthPosts = useMemo(
    () =>
      monthPosts.filter(
        (p) => p.post.status === "pending" || p.post.status === "resubmitted"
      ),
    [monthPosts]
  );

  // When the first pending card changes (e.g. after approve/feedback), smoothly jump the day strip to the new first card
  const firstPendingDateKey = pendingMonthPosts[0]?.dateKey ?? null;
  useEffect(() => {
    if (viewMode === "cards" && firstPendingDateKey) {
      setActiveDateKey(firstPendingDateKey);
    }
  }, [firstPendingDateKey, viewMode]);

  const pendingCount = useMemo(
    () => monthPosts.filter((p) => p.post.status !== "approved").length,
    [monthPosts]
  );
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

  const monthLabel = viewMonth.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
  const shortMonthName = viewMonth.toLocaleDateString("en-US", {
    month: "long",
  });
  const shortMonthAbbr = viewMonth.toLocaleDateString("en-US", {
    month: "short",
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
    <section className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
      {/* 1. Top Month Header: <  December 2026  > */}
      <div className="flex shrink-0 items-center justify-between px-4 pt-1">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          aria-label="Previous month"
          className={`flex h-9 w-9 items-center justify-center rounded-full transition cursor-pointer ${
            isLight
              ? "bg-neutral-100 text-neutral-800 hover:bg-neutral-200"
              : "bg-white/[0.08] text-neutral-200 hover:bg-white/[0.14]"
          }`}
        >
          <ChevronLeft className="h-4 w-4 stroke-[2.25]" />
        </button>

        <button
          type="button"
          onClick={jumpToFirstOfMonth}
          title="Jump to 1st of month"
          className={`rounded-full px-3 py-1 text-[15px] font-semibold tracking-tight transition cursor-pointer ${
            isLight
              ? "text-neutral-900 hover:bg-black/[0.04]"
              : "text-white hover:bg-white/[0.08]"
          }`}
        >
          {monthLabel}
        </button>

        <button
          type="button"
          onClick={() => shiftMonth(1)}
          aria-label="Next month"
          className={`flex h-9 w-9 items-center justify-center rounded-full transition cursor-pointer ${
            isLight
              ? "bg-neutral-100 text-neutral-800 hover:bg-neutral-200"
              : "bg-white/[0.08] text-neutral-200 hover:bg-white/[0.14]"
          }`}
        >
          <ChevronRight className="h-4 w-4 stroke-[2.25]" />
        </button>
      </div>

      {/* 2. Full-Width Card / Month Segmented Control */}
      <div className="shrink-0 px-4">
        <div
          className={`grid grid-cols-2 rounded-xl p-1 text-xs ${
            isLight ? "bg-neutral-100" : "bg-white/[0.08]"
          }`}
        >
          <button
            type="button"
            onClick={() => setViewMode("cards")}
            className={`rounded-lg py-2 font-semibold transition cursor-pointer ${
              viewMode === "cards"
                ? isLight
                  ? "bg-[#111827] text-white shadow-sm"
                  : "bg-white text-black shadow-sm"
                : isLight
                  ? "text-neutral-600 hover:text-neutral-950"
                  : "text-neutral-400 hover:text-white"
            }`}
          >
            Card
          </button>
          <button
            type="button"
            onClick={() => setViewMode("month")}
            className={`rounded-lg py-2 font-semibold transition cursor-pointer ${
              viewMode === "month"
                ? isLight
                  ? "bg-[#111827] text-white shadow-sm"
                  : "bg-white text-black shadow-sm"
                : isLight
                  ? "text-neutral-600 hover:text-neutral-950"
                  : "text-neutral-400 hover:text-white"
            }`}
          >
            Month
          </button>
        </div>
      </div>

      {/* 3. Hero Approval Count Banner */}
      <div className="shrink-0 px-4">
        <div
          className={`relative overflow-hidden rounded-2xl px-5 py-5 text-center ${
            isLight ? "bg-neutral-100/90" : "bg-white/[0.06]"
          }`}
        >
          <p
            className={`text-[21px] leading-[1.28] font-medium tracking-tight ${
              isLight ? "text-[#111827]" : "text-white"
            }`}
          >
            You have{" "}
            <span className="font-bold text-orange-500">
              {pendingCount} creative{pendingCount === 1 ? "" : "s"}
            </span>
            <br />
            needed for approval
          </p>
        </div>
      </div>

      {/* ── VERTICAL SMOOTH-SCROLL CARDS VIEW ── */}
      {viewMode === "cards" && (
        <>
          {/* 4. Animated Horizontal Day Strip */}
          <div className="shrink-0">
            <div
              ref={dayStripRef}
              className="flex gap-1.5 overflow-x-auto px-4 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {monthDays.map((d) => {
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
                    onClick={() => scrollToDayCard(d.dateKey)}
                    className="relative flex w-12 shrink-0 flex-col items-center justify-center rounded-2xl py-2.5 transition cursor-pointer"
                  >
                    {isActive && (
                      <motion.span
                        layoutId="active-calendar-day-pill"
                        transition={{
                          type: "spring",
                          stiffness: 420,
                          damping: 32,
                        }}
                        className={`absolute inset-0 rounded-2xl ${
                          isLight ? "bg-[#111827]" : "bg-white"
                        }`}
                      />
                    )}
                    <span
                      className={`relative z-10 text-[10px] font-medium ${
                        isActive
                          ? isLight
                            ? "text-white/80"
                            : "text-black/70"
                          : hasPosts
                            ? "text-orange-500"
                            : "text-neutral-500"
                      }`}
                    >
                      {d.shortWeekday}
                    </span>
                    <span
                      className={`relative z-10 mt-0.5 text-sm font-bold tabular-nums ${
                        isActive
                          ? isLight
                            ? "text-white"
                            : "text-black"
                          : hasPosts
                            ? "text-orange-500"
                            : isLight
                              ? "text-neutral-900"
                              : "text-neutral-200"
                      }`}
                    >
                      {d.dayNum}
                    </span>
                    <span
                      className={`relative z-10 mt-1 h-1 w-1 rounded-full ${
                        isActive
                          ? isLight
                            ? "bg-white"
                            : "bg-black"
                          : hasPosts
                            ? "bg-orange-500"
                            : "bg-transparent"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
            <div
              className={`mx-auto mt-1 h-[2px] w-28 rounded-full ${
                isLight ? "bg-[#111827]/70" : "bg-white/30"
              }`}
            />
          </div>

          {/* Vertically Scrollable Swipeable Post Cards */}
          <div
            ref={verticalScrollRef}
            onScroll={handleVerticalScroll}
            className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto scroll-smooth px-4 pb-10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {pendingMonthPosts.length === 0 ? (
              <div
                className={`my-auto flex flex-col items-center justify-center rounded-[26px] border border-dashed p-10 text-center ${
                  isLight
                    ? "border-black/[0.1] bg-white"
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
                {pendingMonthPosts.map(({ post, dateKey }) => (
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

      {/* ── COMPACT MONTH GRID VIEW ── */}
      {viewMode === "month" && (
        <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col gap-3 overflow-y-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div
            className={`rounded-[24px] p-4 ring-1 ${
              isLight
                ? "bg-white ring-black/[0.08]"
                : "bg-[#121212] ring-white/[0.08]"
            }`}
          >
            <div className="mb-2 grid grid-cols-7 text-center text-[10px] font-semibold text-neutral-500">
              {WEEKDAYS.map((d, i) => (
                <div key={i}>{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-2">
              {monthCells.map((cell) => {
                const cellPosts = byDate.get(cell.dateKey) ?? [];
                const hasApproved = cellPosts.some((p) => p.status === "approved");
                const hasPending = cellPosts.some(
                  (p) => p.status === "pending" || p.status === "resubmitted"
                );
                const isSelected = !showAllMonthPosts && cell.dateKey === activeDateKey;
                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => {
                      setActiveDateKey(cell.dateKey);
                      setShowAllMonthPosts(false);
                    }}
                    className={`flex flex-col items-center gap-1 py-1 cursor-pointer ${
                      cell.inMonth ? "" : "opacity-30"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-xl text-xs font-medium transition ${
                        isSelected
                          ? isLight
                            ? "bg-neutral-950 font-semibold text-white"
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
            </div>

            {/* Legend + All in Month pill */}
            <div
              className={`mt-3 flex items-center justify-between border-t pt-3 ${
                isLight ? "border-black/[0.06]" : "border-white/[0.08]"
              }`}
            >
              <div className="flex items-center gap-3 text-[11px] text-neutral-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                  Pending
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-orange-500" />
                  Approved
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowAllMonthPosts(true)}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                  showAllMonthPosts
                    ? isLight
                      ? "bg-neutral-950 text-white"
                      : "bg-white text-black"
                    : isLight
                      ? "bg-black/[0.06] text-neutral-700 hover:bg-black/[0.1]"
                      : "bg-white/[0.08] text-neutral-300 hover:bg-white/[0.14]"
                }`}
              >
                All in {shortMonthAbbr} ({monthPosts.length})
              </button>
            </div>
          </div>

          {/* Full visual post cards below the Month calendar */}
          <div className="flex flex-col gap-4 pb-8">
            {(() => {
              const displayedMonthPosts = showAllMonthPosts
                ? monthPosts
                : (byDate.get(activeDateKey) ?? []).map((post) => ({
                    post,
                    dateKey: activeDateKey,
                  }));
              if (displayedMonthPosts.length === 0) {
                return (
                  <div
                    className={`rounded-[24px] border border-dashed p-6 text-center text-xs ${
                      isLight
                        ? "border-black/[0.1] bg-white text-neutral-500"
                        : "border-white/[0.1] bg-[#121212] text-neutral-400"
                    }`}
                  >
                    {showAllMonthPosts
                      ? `No posts scheduled in ${shortMonthName}.`
                      : `No posts on ${formatShortDate(activeDateKey)}.`}
                  </div>
                );
              }
              return displayedMonthPosts.map(({ post, dateKey }) => (
                <SwipeableCalendarCard
                  key={post.id}
                  post={post}
                  dateKey={dateKey}
                  todayKey={todayKey}
                  isLight={isLight}
                  onSelect={onSelectPost}
                  onApprove={onApprovePost}
                  onDisapprove={onDisapprovePost}
                />
              ));
            })()}
          </div>
        </div>
      )}
    </section>
  );
}
