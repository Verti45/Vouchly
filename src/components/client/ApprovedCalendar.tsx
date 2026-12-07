"use client";

import { useMemo, useRef, useState } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Play,
  Image as ImageIcon,
  Sparkles,
  X,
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
}: ApprovedCalendarProps) {
  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const [viewMode, setViewMode] = useState<"cards" | "month">("cards");
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [selectedPost, setSelectedPost] = useState<CalendarPost | null>(null);

  const carouselRef = useRef<HTMLDivElement>(null);
  const dragState = useRef({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    dragged: false,
  });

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
  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const dt = parseDateKey(initialDateKey);
    return new Date(dt.getFullYear(), dt.getMonth(), 1);
  });

  // Build horizontal swipeable day cards (all days in current month, starting with scheduled days or around today)
  const dayCards = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startDate = parseDateKey(initialDateKey);
    const startDay =
      startDate.getFullYear() === year && startDate.getMonth() === month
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
  }, [viewMonth, initialDateKey, todayKey]);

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

  function shiftMonth(delta: number) {
    setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  }

  if (items.length === 0) {
    return (
      <section className="my-auto flex flex-1 flex-col items-center justify-center">
        <div
          className={`w-full rounded-[28px] p-8 text-center ring-1 ${
            isLight
              ? "bg-white ring-black/[0.08] shadow-sm"
              : "bg-[#121212] ring-white/[0.08]"
          }`}
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-500">
            <CalendarIcon className="h-5 w-5" />
          </div>
          <p
            className={`mt-4 text-sm font-semibold ${
              isLight ? "text-neutral-950" : "text-white"
            }`}
          >
            No approved posts yet
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-neutral-500">
            Swipe right on posts in your Feed and they&apos;ll appear here by
            their posting date.
          </p>
          {onGoToFeed && (
            <button
              type="button"
              onClick={onGoToFeed}
              className={`mt-5 inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-semibold transition cursor-pointer ${
                isLight
                  ? "bg-neutral-900 text-white hover:bg-neutral-800"
                  : "bg-white text-black hover:bg-neutral-200"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Go to Feed</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
      {/* Top Month + Mode Switcher */}
      <div className="flex shrink-0 items-center justify-between gap-2">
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
          <span
            className={`px-1 text-sm font-semibold tracking-tight ${
              isLight ? "text-neutral-950" : "text-white"
            }`}
          >
            {monthLabel}
          </span>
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

      {/* Channel Filter Pills */}
      {availablePlatforms.length > 1 && (
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => setPlatformFilter("all")}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
              platformFilter === "all"
                ? isLight
                  ? "bg-neutral-900 text-white"
                  : "bg-white text-black"
                : isLight
                ? "bg-black/[0.06] text-neutral-600 hover:text-neutral-950"
                : "bg-white/[0.06] text-neutral-400 hover:text-white"
            }`}
          >
            All ({items.length})
          </button>
          {availablePlatforms.map((plat) => {
            const meta = getPlatformMeta(plat);
            const active = platformFilter === plat;
            return (
              <button
                key={plat}
                type="button"
                onClick={() => setPlatformFilter(plat)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                  active
                    ? isLight
                      ? "bg-neutral-900 text-white"
                      : "bg-white text-black"
                    : isLight
                    ? "bg-black/[0.06] text-neutral-600 hover:text-neutral-950"
                    : "bg-white/[0.06] text-neutral-400 hover:text-white"
                }`}
              >
                {meta.label}
              </button>
            );
          })}
        </div>
      )}

      {/* ── HORIZONTAL SWIPEABLE DAY CARDS + UPCOMING LIST BELOW ── */}
      {viewMode === "cards" && (
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div
            ref={carouselRef}
            onPointerDown={(e) => {
              const el = carouselRef.current;
              if (!el) return;
              dragState.current = {
                isDown: true,
                startX: e.clientX,
                scrollLeft: el.scrollLeft,
                dragged: false,
              };
            }}
            onPointerMove={(e) => {
              const el = carouselRef.current;
              if (!el || !dragState.current.isDown) return;
              const dx = e.clientX - dragState.current.startX;
              if (Math.abs(dx) > 5) {
                dragState.current.dragged = true;
                el.scrollLeft = dragState.current.scrollLeft - dx;
              }
            }}
            onPointerUp={() => {
              dragState.current.isDown = false;
            }}
            onPointerLeave={() => {
              dragState.current.isDown = false;
            }}
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                e.currentTarget.scrollBy({
                  left: e.deltaY * 1.4,
                  behavior: "smooth",
                });
              }
            }}
            className="flex shrink-0 cursor-grab touch-pan-x items-start gap-3 overflow-x-auto scroll-smooth px-1 py-2 select-none active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
          {dayCards.map((day) => {
            const dayPosts = byDate.get(day.dateKey) ?? [];
            return (
              <article
                key={day.dateKey}
                className={`flex h-[360px] w-[44%] min-w-[156px] max-w-[210px] shrink-0 flex-col overflow-hidden rounded-[22px] p-3 ring-1 ${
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
                              setSelectedPost(post);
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
                          onClick={() => setSelectedPost(dayPosts[1])}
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

          {/* Upcoming Scheduled Posts summary below the carousel (eliminates empty bottom void) */}
          <div className="space-y-2 pb-4">
            <h4
              className={`px-1 text-xs font-semibold uppercase tracking-wider ${
                isLight ? "text-neutral-500" : "text-neutral-400"
              }`}
            >
              Scheduled ({filteredItems.length})
            </h4>
            {filteredItems.map((post) => {
              const plat = getPlatformMeta(post.platform);
              return (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => setSelectedPost(post)}
                  className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1 transition cursor-pointer ${
                    isLight
                      ? "bg-white ring-black/[0.08] hover:ring-black/20 shadow-xs"
                      : "bg-[#121212] ring-white/[0.08] hover:ring-white/20"
                  }`}
                >
                  <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-neutral-200">
                    {post.media_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={post.media_url}
                        alt={post.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-neutral-500">
                        <ImageIcon className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-xs font-semibold ${
                        isLight ? "text-neutral-950" : "text-white"
                      }`}
                    >
                      {post.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-neutral-500">
                      {plat.label}
                      {post.planned_post_date
                        ? ` · ${formatShortDate(post.planned_post_date.slice(0, 10))}`
                        : ""}
                    </p>
                  </div>
                  <StatusBadge status={post.status} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── COMPACT MONTH GRID VIEW ── */}
      {viewMode === "month" && (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="rounded-[24px] bg-[#121212] p-4 ring-1 ring-white/[0.08]">
            <div className="mb-2 grid grid-cols-7 text-center text-[10px] font-semibold text-neutral-500">
              {WEEKDAYS.map((d, i) => (
                <div key={i}>{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-2">
              {monthCells.map((cell) => {
                const count = byDate.get(cell.dateKey)?.length ?? 0;
                const isSelected = cell.dateKey === selectedDateKey;
                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => setSelectedDateKey(cell.dateKey)}
                    className={`flex flex-col items-center gap-1 py-1 cursor-pointer ${
                      cell.inMonth ? "" : "opacity-30"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium transition ${
                        isSelected
                          ? "bg-white font-semibold text-black"
                          : cell.isToday
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "text-neutral-200 hover:bg-white/[0.08]"
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        count > 0 ? "bg-emerald-400" : "bg-transparent"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            {(byDate.get(selectedDateKey) ?? []).map((post) => {
              const plat = getPlatformMeta(post.platform);
              return (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => setSelectedPost(post)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl bg-[#121212] p-3.5 text-left ring-1 ring-white/[0.08] transition hover:ring-white/20 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">
                      {post.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-neutral-400">
                      {plat.label} · {formatShortDate(selectedDateKey)}
                    </p>
                  </div>
                  <StatusBadge status={post.status} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Post Detail Modal */}
      {selectedPost && (
        <div
          onClick={() => setSelectedPost(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#141414] p-5 ring-1 ring-white/[0.1] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                      getPlatformMeta(selectedPost.platform).badge
                    }`}
                  >
                    {getPlatformMeta(selectedPost.platform).label}
                  </span>
                  <StatusBadge status={selectedPost.status} />
                </div>
                <h3 className="mt-2 text-sm font-semibold text-white">
                  {selectedPost.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPost(null)}
                aria-label="Close"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-neutral-300 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedPost.caption && (
              <p className="mt-3 text-xs leading-relaxed text-neutral-300">
                {selectedPost.caption}
              </p>
            )}

            {selectedPost.planned_post_date && (
              <p className="mt-3 inline-flex items-center gap-1.5 text-[11px] text-neutral-400">
                <Clock className="h-3.5 w-3.5" />
                <span>Scheduled for {selectedPost.planned_post_date.slice(0, 10)}</span>
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
