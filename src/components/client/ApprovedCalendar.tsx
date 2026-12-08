"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Play,
  Image as ImageIcon,
  Sparkles,
} from "lucide-react";
import type { ContentItem } from "@/types/database";
import { StatusBadge } from "@/components/StatusBadge";

type CalendarPost = ContentItem & {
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

export function ApprovedCalendar({
  items,
  isLight = false,
  onGoToFeed,
  onSelectPost,
}: ApprovedCalendarProps) {
  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const [viewMode, setViewMode] = useState<"cards" | "month">("cards");
  const [platformFilter] = useState<string>("all");

  const carouselRef = useRef<HTMLDivElement>(null);
  const dragState = useRef({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    lastX: 0,
    lastTime: 0,
    velocity: 0,
    dragged: false,
  });
  const scrollAnim = useRef<{
    rafId: number | null;
    target: number | null;
    velocity: number;
  }>({
    rafId: null,
    target: null,
    velocity: 0,
  });

  function stopScrollAnim() {
    if (scrollAnim.current.rafId !== null) {
      cancelAnimationFrame(scrollAnim.current.rafId);
      scrollAnim.current.rafId = null;
    }
    scrollAnim.current.target = null;
    scrollAnim.current.velocity = 0;
  }

  function startWheelLerp() {
    if (scrollAnim.current.rafId !== null) return;
    const step = () => {
      const el = carouselRef.current;
      const target = scrollAnim.current.target;
      if (!el || target === null) {
        scrollAnim.current.rafId = null;
        return;
      }
      const diff = target - el.scrollLeft;
      if (Math.abs(diff) < 0.5) {
        el.scrollLeft = target;
        scrollAnim.current.target = null;
        scrollAnim.current.rafId = null;
        return;
      }
      el.scrollLeft += diff * 0.12;
      scrollAnim.current.rafId = requestAnimationFrame(step);
    };
    scrollAnim.current.rafId = requestAnimationFrame(step);
  }

  function startDragMomentum(initialVelocity: number) {
    stopScrollAnim();
    scrollAnim.current.velocity = initialVelocity;
    const step = () => {
      const el = carouselRef.current;
      if (!el) {
        scrollAnim.current.rafId = null;
        return;
      }
      const v = scrollAnim.current.velocity;
      if (Math.abs(v) < 0.25) {
        scrollAnim.current.velocity = 0;
        scrollAnim.current.rafId = null;
        return;
      }
      const maxScroll = el.scrollWidth - el.clientWidth;
      const next = Math.max(0, Math.min(maxScroll, el.scrollLeft - v));
      el.scrollLeft = next;
      if (next <= 0 || next >= maxScroll) {
        scrollAnim.current.velocity = 0;
        scrollAnim.current.rafId = null;
        return;
      }
      scrollAnim.current.velocity = v * 0.94;
      scrollAnim.current.rafId = requestAnimationFrame(step);
    };
    scrollAnim.current.rafId = requestAnimationFrame(step);
  }

  useEffect(() => {
    return () => {
      stopScrollAnim();
    };
  }, []);

  const filteredItems = useMemo(() => {
    if (platformFilter === "all") return items;
    return items.filter(
      (i) => i.platform.toLowerCase() === platformFilter.toLowerCase()
    );
  }, [items, platformFilter]);

  const availablePlatforms = useMemo(() => {
    const platforms = new Set<string>();
    for (const item of items) {
      platforms.add(item.platform.toLowerCase());
    }
    return Array.from(platforms).sort();
  }, [items]);

  const { byDate, sortedDates } = useMemo(() => {
    const map = new Map<string, CalendarPost[]>();
    for (const item of filteredItems) {
      const key = item.planned_post_date?.slice(0, 10) || todayKey;
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return {
      byDate: map,
      sortedDates: Array.from(map.keys()).sort(),
    };
  }, [filteredItems, todayKey]);

  const initialDateKey = useMemo(() => {
    const upcoming = sortedDates.find((d) => d >= todayKey);
    return upcoming ?? sortedDates[0] ?? todayKey;
  }, [sortedDates, todayKey]);

  const [selectedDateKey, setSelectedDateKey] = useState<string>(initialDateKey);
  const [startFromFirst, setStartFromFirst] = useState<boolean>(false);
  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const dt = parseDateKey(initialDateKey);
    return new Date(dt.getFullYear(), dt.getMonth(), 1);
  });

  // Build horizontal swipeable day cards
  const dayCards = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startDate = parseDateKey(initialDateKey);
    const startDay =
      !startFromFirst &&
      startDate.getFullYear() === year &&
      startDate.getMonth() === month
        ? Math.max(1, startDate.getDate() - 1)
        : 1;

    const result: { dateKey: string; label: string; weekday: string; isToday: boolean }[] = [];
    for (let d = startDay; d <= daysInMonth; d++) {
      const key = toDateKey(new Date(year, month, d));
      result.push({
        dateKey: key,
        label: formatShortDate(key),
        weekday: formatWeekday(key),
        isToday: key === todayKey,
      });
    }
    return result;
  }, [viewMonth, initialDateKey, todayKey, startFromFirst]);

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

  function jumpToFirstOfMonth(targetMonth: Date) {
    stopScrollAnim();
    setStartFromFirst(true);
    setSelectedDateKey(toDateKey(targetMonth));
    if (carouselRef.current) {
      carouselRef.current.scrollLeft = 0;
    }
  }

  useLayoutEffect(() => {
    if (!startFromFirst) return;
    stopScrollAnim();
    if (carouselRef.current) {
      carouselRef.current.scrollLeft = 0;
    }
  }, [viewMonth, startFromFirst]);

  function shiftMonth(delta: number) {
    const nextMonth = new Date(
      viewMonth.getFullYear(),
      viewMonth.getMonth() + delta,
      1
    );
    setViewMonth(nextMonth);
    jumpToFirstOfMonth(nextMonth);
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
      {/* Top Month + Mode Switcher */}
      <div className="flex shrink-0 items-center justify-between gap-2 px-4">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className={`flex h-8 w-8 items-center justify-center rounded-full transition cursor-pointer ${
              isLight
                ? "bg-black/[0.06] text-neutral-700 hover:bg-black/[0.1] hover:text-neutral-950"
                : "bg-white/[0.06] text-neutral-300 hover:bg-white/[0.12] hover:text-white"
            }`}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => jumpToFirstOfMonth(viewMonth)}
            title="Jump to 1st of month"
            className={`rounded-full px-2 py-1 text-sm font-semibold tracking-tight transition cursor-pointer ${
              isLight
                ? "text-neutral-950 hover:bg-black/[0.06]"
                : "text-white hover:bg-white/[0.08]"
            }`}
          >
            {monthLabel}
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className={`flex h-8 w-8 items-center justify-center rounded-full transition cursor-pointer ${
              isLight
                ? "bg-black/[0.06] text-neutral-700 hover:bg-black/[0.1] hover:text-neutral-950"
                : "bg-white/[0.06] text-neutral-300 hover:bg-white/[0.12] hover:text-white"
            }`}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div
          className={`inline-flex rounded-full p-0.5 text-[11px] ${
            isLight ? "bg-black/[0.06]" : "bg-white/[0.06]"
          }`}
        >
          <button
            type="button"
            onClick={() => setViewMode("cards")}
            className={`rounded-full px-3 py-1 font-medium transition cursor-pointer ${
              viewMode === "cards"
                ? isLight
                  ? "bg-neutral-900 text-white"
                  : "bg-white text-black"
                : isLight
                ? "text-neutral-600 hover:text-neutral-950"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            Cards
          </button>
          <button
            type="button"
            onClick={() => setViewMode("month")}
            className={`rounded-full px-3 py-1 font-medium transition cursor-pointer ${
              viewMode === "month"
                ? isLight
                  ? "bg-neutral-900 text-white"
                  : "bg-white text-black"
                : isLight
                ? "text-neutral-600 hover:text-neutral-950"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            Month
          </button>
        </div>
      </div>

      {/* ── HORIZONTAL SWIPEABLE DAY CARDS ── */}
      {viewMode === "cards" && (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div
            ref={carouselRef}
            onPointerDown={(e) => {
              const el = carouselRef.current;
              if (!el) return;
              stopScrollAnim();
              dragState.current = {
                isDown: true,
                startX: e.clientX,
                scrollLeft: el.scrollLeft,
                lastX: e.clientX,
                lastTime: performance.now(),
                velocity: 0,
                dragged: false,
              };
            }}
            onPointerMove={(e) => {
              const el = carouselRef.current;
              if (!el || !dragState.current.isDown) return;
              const now = performance.now();
              const dt = Math.max(1, now - dragState.current.lastTime);
              const dx = e.clientX - dragState.current.startX;
              const stepDx = e.clientX - dragState.current.lastX;
              if (Math.abs(dx) > 5) {
                dragState.current.dragged = true;
                el.scrollLeft = dragState.current.scrollLeft - dx;
                dragState.current.velocity = (stepDx / dt) * 16;
              }
              dragState.current.lastX = e.clientX;
              dragState.current.lastTime = now;
            }}
            onPointerUp={() => {
              if (!dragState.current.isDown) return;
              dragState.current.isDown = false;
              if (dragState.current.dragged && Math.abs(dragState.current.velocity) > 0.5) {
                startDragMomentum(dragState.current.velocity);
              }
            }}
            onPointerLeave={() => {
              if (!dragState.current.isDown) return;
              dragState.current.isDown = false;
              if (dragState.current.dragged && Math.abs(dragState.current.velocity) > 0.5) {
                startDragMomentum(dragState.current.velocity);
              }
            }}
            onWheel={(e) => {
              const el = carouselRef.current;
              if (!el) return;
              const delta =
                Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
              if (delta === 0) return;
              e.preventDefault();
              const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
              const base =
                scrollAnim.current.target !== null
                  ? scrollAnim.current.target
                  : el.scrollLeft;
              scrollAnim.current.target = Math.max(
                0,
                Math.min(maxScroll, base + delta * 1.5)
              );
              startWheelLerp();
            }}
            className="my-auto flex shrink-0 cursor-grab touch-pan-x items-start gap-3 overflow-x-auto px-0 py-2 select-none active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
          {dayCards.map((day) => {
            const dayPosts = byDate.get(day.dateKey) ?? [];
            return (
              <article
                key={day.dateKey}
                className={`flex w-[300px] shrink-0 h-[400px] flex-col overflow-hidden rounded-[22px] p-3.5 ring-1 ${
                  isLight
                    ? "bg-white ring-black/[0.08] shadow-sm"
                    : "bg-[#121212] ring-white/[0.08]"
                }`}
              >
                {/* Compact Day Card Header (fits 2 full cards + 3rd peeking) */}
                <div className="flex shrink-0 items-start justify-between gap-1 pb-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3
                        className={`text-sm font-bold tracking-tight ${
                          isLight ? "text-neutral-950" : "text-white"
                        }`}
                      >
                        {day.label}
                      </h3>
                      {day.isToday && (
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" title="Today" />
                      )}
                    </div>
                    <p className="truncate text-[10px] text-neutral-500">
                      {day.weekday.slice(0, 3)}
                    </p>
                  </div>
                  {dayPosts.length > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                        isLight
                          ? "bg-black/[0.07] text-neutral-700"
                          : "bg-white/[0.08] text-neutral-300"
                      }`}
                    >
                      {dayPosts.length}
                    </span>
                  )}
                </div>

                {/* Day Card Body: Clean primary post tile + "+N more" pill (never half-clipped) */}
                <div className="flex min-h-0 flex-1 flex-col justify-between gap-2 overflow-hidden">
                  {dayPosts.length === 0 ? (
                    <div
                      className={`flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed p-3 text-center ${
                        isLight
                          ? "border-black/[0.1] bg-neutral-50"
                          : "border-white/[0.07] bg-black/40"
                      }`}
                    >
                      <CalendarIcon className="h-4 w-4 text-neutral-400" />
                      <p className="mt-1.5 text-[10px] text-neutral-400">
                        Empty
                      </p>
                    </div>
                  ) : (
                    <>
                      {dayPosts.slice(0, 1).map((post) => {
                        const isVideo =
                          post.media_type === "video" ||
                          post.platform === "tiktok" ||
                          post.platform === "youtube";
                        return (
                          <button
                            key={post.id}
                            type="button"
                            onClick={() => {
                              if (dragState.current.dragged) {
                                dragState.current.dragged = false;
                                return;
                              }
                              onSelectPost?.(post);
                            }}
                            className={`flex shrink-0 flex-col overflow-hidden rounded-2xl text-left ring-1 transition cursor-pointer ${
                              isLight
                                ? "bg-neutral-50 ring-black/[0.08] hover:ring-black/20"
                                : "bg-black ring-white/[0.08] hover:ring-white/25"
                            }`}
                          >
                            <div className="relative aspect-[4/5] w-full overflow-hidden bg-neutral-200">
                              {post.media_url ? (
                                isVideo ? (
                                  <video
                                    src={post.media_url}
                                    poster={post.poster_url}
                                    muted
                                    playsInline
                                    className="pointer-events-none h-full w-full object-cover"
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
                                    <Play className="h-6 w-6" />
                                  ) : (
                                    <ImageIcon className="h-6 w-6" />
                                  )}
                                </div>
                              )}
                            </div>
                            <div className="shrink-0 space-y-0.5 p-2">
                              <p
                                className={`line-clamp-1 text-[11px] font-semibold ${
                                  isLight ? "text-neutral-950" : "text-white"
                                }`}
                              >
                                {post.title}
                              </p>
                              {post.caption && (
                                <p
                                  className={`line-clamp-2 text-[10px] leading-snug ${
                                    isLight
                                      ? "text-neutral-600"
                                      : "text-neutral-400"
                                  }`}
                                >
                                  {post.caption}
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                      {dayPosts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onSelectPost?.(dayPosts[1])}
                          className={`w-full shrink-0 rounded-xl py-1.5 text-center text-[10px] font-semibold transition cursor-pointer ${
                            isLight
                              ? "bg-black/[0.06] text-neutral-700 hover:bg-black/[0.1]"
                              : "bg-white/[0.08] text-neutral-300 hover:bg-white/[0.14]"
                          }`}
                        >
                          +{dayPosts.length - 1} more scheduled
                        </button>
                      )}
                    </>
                  )}
                </div>
              </article>
            );
          })}
          </div>
        </div>
      )}

      {/* ── FULL-WIDTH 7-COLUMN MONTH GRID VIEW ── */}
      {viewMode === "month" && (
        <div className="mx-auto flex min-h-0 w-full flex-1 flex-col gap-3 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div
            className={`overflow-hidden rounded-2xl border ${
              isLight
                ? "border-zinc-200 bg-white"
                : "border-zinc-800 bg-zinc-950"
            }`}
          >
            <div
              className={`grid grid-cols-7 border-b ${
                isLight
                  ? "border-zinc-200 bg-zinc-50"
                  : "border-zinc-800 bg-zinc-900/50"
              }`}
            >
              {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((d) => (
                <div
                  key={d}
                  className="py-2.5 text-center text-[11px] font-medium uppercase tracking-wider text-zinc-500"
                >
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {monthCells.map((cell, idx) => {
                const dayPosts = byDate.get(cell.dateKey) ?? [];
                const isSelected = cell.dateKey === selectedDateKey;
                const isLastCol = idx % 7 === 6;
                return (
                  <div
                    key={cell.dateKey}
                    onClick={() => setSelectedDateKey(cell.dateKey)}
                    className={`min-h-[96px] sm:min-h-[112px] p-2 sm:p-2.5 border-b transition flex flex-col gap-1.5 cursor-pointer ${
                      isLight ? "border-zinc-200/80" : "border-zinc-800/80"
                    } ${!isLastCol ? "border-r" : ""} ${
                      !cell.inMonth
                        ? isLight
                          ? "bg-zinc-50/70 opacity-45"
                          : "bg-zinc-950/60 opacity-45"
                        : isSelected
                          ? isLight
                            ? "bg-zinc-100/80"
                            : "bg-zinc-900/60"
                          : isLight
                            ? "bg-white hover:bg-zinc-50"
                            : "bg-zinc-950 hover:bg-zinc-900/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-medium ${
                          cell.isToday
                            ? isLight
                              ? "bg-zinc-900 text-white font-semibold"
                              : "bg-zinc-100 text-zinc-950 font-semibold"
                            : isLight
                              ? "text-zinc-700"
                              : "text-zinc-300"
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {dayPosts.length > 0 && (
                        <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                          {dayPosts.length}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-1 overflow-hidden">
                      {dayPosts.slice(0, 3).map((post) => {
                        const plat = getPlatformMeta(post.platform);
                        return (
                          <button
                            key={post.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectPost?.(post);
                            }}
                            className={`flex items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left text-[11px] font-medium transition cursor-pointer ${
                              isLight
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-900 hover:border-emerald-500/60"
                                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-100 hover:border-emerald-500/60"
                            }`}
                          >
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                            <span className="truncate flex-1">{post.title}</span>
                            <span className="shrink-0 text-[9.5px] opacity-60">
                              {plat.short}
                            </span>
                          </button>
                        );
                      })}
                      {dayPosts.length > 3 && (
                        <span className="px-1 text-[10px] font-medium text-zinc-500">
                          +{dayPosts.length - 3} more
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
