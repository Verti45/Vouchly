"use client";

import { useMemo, useState } from "react";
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

interface ApprovedCalendarProps {
  items: ContentItem[];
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

function formatAgendaDate(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  return parseDateKey(dateKey).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

function formatShortDate(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  return parseDateKey(dateKey).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function ApprovedCalendar({ items, onGoToFeed }: ApprovedCalendarProps) {
  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [selectedPost, setSelectedPost] = useState<ContentItem | null>(null);

  const filteredItems = useMemo(() => {
    if (platformFilter === "all") return items;
    return items.filter(
      (i) => i.platform.toLowerCase() === platformFilter.toLowerCase()
    );
  }, [items, platformFilter]);

  const { byDate, unscheduled, sortedDates, availablePlatforms } = useMemo(() => {
    const map = new Map<string, ContentItem[]>();
    const noDate: ContentItem[] = [];
    const platforms = new Set<string>();
    for (const item of filteredItems) {
      platforms.add(item.platform.toLowerCase());
      const key = item.planned_post_date?.slice(0, 10);
      if (key && /^\d{4}-\d{2}-\d{2}$/.test(key)) {
        const list = map.get(key) ?? [];
        list.push(item);
        map.set(key, list);
      } else {
        noDate.push(item);
      }
    }
    return {
      byDate: map,
      unscheduled: noDate,
      sortedDates: Array.from(map.keys()).sort(),
      availablePlatforms: Array.from(platforms).sort(),
    };
  }, [filteredItems]);

  const initialDateKey = useMemo(() => {
    const upcoming = sortedDates.find((d) => d >= todayKey);
    return upcoming ?? sortedDates[0] ?? todayKey;
  }, [sortedDates, todayKey]);

  const [selectedDateKey, setSelectedDateKey] = useState<string>(initialDateKey);
  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const dt = parseDateKey(initialDateKey);
    return new Date(dt.getFullYear(), dt.getMonth(), 1);
  });

  const monthCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay(); // Sun-first like iOS Calendar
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

  const selectedDayPosts = byDate.get(selectedDateKey) ?? [];

  function selectDate(dateKey: string) {
    setSelectedDateKey(dateKey);
    const dt = parseDateKey(dateKey);
    if (
      dt.getFullYear() !== viewMonth.getFullYear() ||
      dt.getMonth() !== viewMonth.getMonth()
    ) {
      setViewMonth(new Date(dt.getFullYear(), dt.getMonth(), 1));
    }
  }

  if (items.length === 0) {
    return (
      <section className="my-4 flex-1 flex flex-col gap-3 overflow-y-auto">
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 p-8 sm:p-10 text-center space-y-3">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400">
            <CalendarIcon className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-zinc-200">
              No approved posts scheduled yet
            </p>
            <p className="text-xs text-zinc-500 max-w-sm mx-auto">
              Approved posts automatically appear on their scheduled date here.
            </p>
          </div>
          {onGoToFeed && (
            <button
              type="button"
              onClick={onGoToFeed}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/15 border border-amber-400/30 px-4 py-2 text-xs font-medium text-amber-300 hover:bg-amber-400/25 transition-colors cursor-pointer"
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
    <section className="my-2 flex-1 flex flex-col gap-4 overflow-y-auto">
      {/* Platform Filter Pills */}
      {availablePlatforms.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setPlatformFilter("all")}
            className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium border transition-colors cursor-pointer ${
              platformFilter === "all"
                ? "border-zinc-600 bg-zinc-800 text-zinc-100"
                : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:text-zinc-200"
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
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium border transition-colors cursor-pointer ${
                  active
                    ? meta.badge
                    : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {meta.label}
              </button>
            );
          })}
        </div>
      )}

      {/* iOS Calendar Split Layout: Month Grid + Selected Day Agenda */}
      <div className="grid gap-4 lg:grid-cols-[360px_1fr] items-start">
        {/* ── iOS-Style Month Grid (Fits 100% on mobile, zero horizontal scroll) ── */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3.5 sm:p-4 space-y-3">
          {/* Month Header */}
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-100">
              {monthLabel}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => selectDate(todayKey)}
                className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() =>
                  setViewMonth(
                    (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                  )
                }
                aria-label="Previous month"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setViewMonth(
                    (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                  )
                }
                aria-label="Next month"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Weekday Row */}
          <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-zinc-500">
            {WEEKDAYS.map((wd, idx) => (
              <div key={`${wd}-${idx}`} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          {/* 7-Column Days Grid */}
          <div className="grid grid-cols-7 gap-y-1 text-center">
            {monthCells.map((cell) => {
              const dayPosts = byDate.get(cell.dateKey) ?? [];
              const isSelected = cell.dateKey === selectedDateKey;
              const hasPosts = dayPosts.length > 0;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => selectDate(cell.dateKey)}
                  className={`flex flex-col items-center justify-center py-1 rounded-xl transition cursor-pointer ${
                    !cell.inMonth ? "opacity-30" : ""
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium transition ${
                      isSelected
                        ? "bg-emerald-500 text-zinc-950 font-bold shadow-sm"
                        : cell.isToday
                          ? "bg-amber-400/15 text-amber-300 font-bold ring-1 ring-amber-400/50"
                          : hasPosts
                            ? "text-zinc-100 hover:bg-zinc-800"
                            : "text-zinc-400 hover:bg-zinc-800/60"
                    }`}
                  >
                    {cell.dayNum}
                  </span>

                  {/* Colored Platform Dots */}
                  <div className="mt-1 flex h-1.5 items-center justify-center gap-0.5">
                    {dayPosts.slice(0, 3).map((post) => (
                      <span
                        key={post.id}
                        className={`h-1.5 w-1.5 rounded-full ${
                          getPlatformMeta(post.platform).dot
                        }`}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Quick Jump Pills */}
          {sortedDates.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-zinc-800/80">
              <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 shrink-0">
                Scheduled:
              </span>
              {sortedDates.map((dk) => {
                const active = dk === selectedDateKey;
                return (
                  <button
                    key={dk}
                    type="button"
                    onClick={() => selectDate(dk)}
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-medium border transition cursor-pointer ${
                      active
                        ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-200"
                        : "border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {formatShortDate(dk)} ({byDate.get(dk)?.length ?? 0})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Selected Day Agenda (Updates immediately on date tap) ── */}
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-semibold text-zinc-100">
              {formatAgendaDate(selectedDateKey)}
            </h3>
            <span className="text-xs text-zinc-400">
              {selectedDayPosts.length}{" "}
              {selectedDayPosts.length === 1 ? "post" : "posts"}
            </span>
          </div>

          {selectedDayPosts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-6 text-center text-xs text-zinc-500">
              No approved posts scheduled for {formatShortDate(selectedDateKey)}.
              Tap any date with a colored dot to view scheduled posts.
            </div>
          ) : (
            <div className="space-y-2.5">
              {selectedDayPosts.map((post) => {
                const plat = getPlatformMeta(post.platform);
                const isVideo =
                  post.platform.toLowerCase() === "tiktok" ||
                  post.platform.toLowerCase() === "youtube";
                return (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => setSelectedPost(post)}
                    className="w-full text-left rounded-2xl border border-zinc-800 bg-zinc-900/75 hover:border-zinc-700 p-4 transition cursor-pointer flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold border ${plat.badge}`}
                        >
                          {plat.label}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                          <Clock className="h-3 w-3" />
                          <span>Ready to post</span>
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-zinc-100">
                        {post.title}
                      </p>
                      {post.caption && (
                        <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                          {post.caption}
                        </p>
                      )}
                    </div>

                    <div className="h-12 w-12 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center shrink-0">
                      {isVideo ? (
                        <Play className="h-4 w-4 text-zinc-300 fill-zinc-300" />
                      ) : (
                        <ImageIcon className="h-4 w-4 text-zinc-400" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Unscheduled Approved Posts */}
          {unscheduled.length > 0 && (
            <div className="pt-2 space-y-2">
              <p className="px-1 text-xs font-semibold text-zinc-400">
                Unscheduled Approved ({unscheduled.length})
              </p>
              <div className="space-y-2">
                {unscheduled.map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => setSelectedPost(post)}
                    className="w-full text-left rounded-2xl border border-zinc-800 bg-zinc-900/60 hover:border-zinc-700 p-3.5 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span className="text-[10px] font-semibold uppercase text-zinc-400">
                        {post.platform}
                      </span>
                      <p className="truncate text-sm font-medium text-zinc-100">
                        {post.title}
                      </p>
                    </div>
                    <StatusBadge status={post.status} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Post Detail Modal */}
      {selectedPost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setSelectedPost(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold border ${
                    getPlatformMeta(selectedPost.platform).badge
                  }`}
                >
                  {getPlatformMeta(selectedPost.platform).label}
                </span>
                <StatusBadge status={selectedPost.status} />
              </div>
              <button
                type="button"
                onClick={() => setSelectedPost(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h3 className="text-base font-semibold text-zinc-100">
              {selectedPost.title}
            </h3>

            {selectedPost.planned_post_date && (
              <div className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
                <CalendarIcon className="h-3.5 w-3.5" />
                <span>
                  Planned: {formatAgendaDate(selectedPost.planned_post_date.slice(0, 10))}
                </span>
              </div>
            )}

            {selectedPost.caption && (
              <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                {selectedPost.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
