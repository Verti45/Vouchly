"use client";

import { useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  List,
  Clock,
  Play,
  Image as ImageIcon,
  CheckCircle2,
  Sparkles,
  X,
  LayoutGrid,
} from "lucide-react";
import type { ContentItem } from "@/types/database";
import { StatusBadge } from "@/components/StatusBadge";

interface ApprovedCalendarProps {
  items: ContentItem[];
  onGoToFeed?: () => void;
}

type CalendarViewMode = "week" | "month" | "list";

const PLATFORM_META: Record<
  string,
  { label: string; badge: string; bar: string; short: string }
> = {
  tiktok: {
    label: "TikTok",
    badge: "bg-pink-500/15 text-pink-300 border-pink-500/30",
    bar: "bg-pink-400",
    short: "TT",
  },
  instagram: {
    label: "Instagram",
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    bar: "bg-amber-400",
    short: "IG",
  },
  youtube: {
    label: "YouTube",
    badge: "bg-red-500/15 text-red-300 border-red-500/30",
    bar: "bg-red-400",
    short: "YT",
  },
  linkedin: {
    label: "LinkedIn",
    badge: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    bar: "bg-sky-400",
    short: "IN",
  },
  facebook: {
    label: "Facebook",
    badge: "bg-blue-500/15 text-blue-300 border-blue-500/30",
    bar: "bg-blue-400",
    short: "FB",
  },
  x: {
    label: "X",
    badge: "bg-zinc-500/20 text-zinc-200 border-zinc-500/30",
    bar: "bg-zinc-300",
    short: "X",
  },
};

function getPlatformMeta(platform: string) {
  return (
    PLATFORM_META[platform.toLowerCase()] ?? {
      label: platform,
      badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
      bar: "bg-emerald-400",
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

function getMondayOfWeek(date: Date): Date {
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + diff);
}

function formatReadableDate(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  return parseDateKey(dateKey).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function ApprovedCalendar({ items, onGoToFeed }: ApprovedCalendarProps) {
  const todayKey = useMemo(() => toDateKey(new Date()), []);

  const [viewMode, setViewMode] = useState<CalendarViewMode>("week");
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [selectedPost, setSelectedPost] = useState<ContentItem | null>(null);

  const filteredItems = useMemo(() => {
    if (platformFilter === "all") return items;
    return items.filter(
      (i) => i.platform.toLowerCase() === platformFilter.toLowerCase()
    );
  }, [items, platformFilter]);

  // Group approved items by YYYY-MM-DD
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

  const initialAnchorDate = useMemo(() => {
    const upcoming = sortedDates.find((d) => d >= todayKey);
    const key = upcoming ?? sortedDates[0] ?? todayKey;
    return parseDateKey(key);
  }, [sortedDates, todayKey]);

  const [anchorDate, setAnchorDate] = useState<Date>(initialAnchorDate);

  // 7 days (Mon - Sun) for Week View
  const weekDays = useMemo(() => {
    const monday = getMondayOfWeek(anchorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(
        monday.getFullYear(),
        monday.getMonth(),
        monday.getDate() + i
      );
      const dateKey = toDateKey(dt);
      return {
        dateKey,
        weekday: dt.toLocaleDateString("en-US", { weekday: "long" }),
        shortDay: dt.toLocaleDateString("en-US", { weekday: "short" }),
        dayNum: dt.getDate(),
        isToday: dateKey === todayKey,
      };
    });
  }, [anchorDate, todayKey]);

  // 35/42 cells for Month View
  const monthCells = useMemo(() => {
    const year = anchorDate.getFullYear();
    const month = anchorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1; // Mon-first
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
  }, [anchorDate, todayKey]);

  const headerDateLabel = anchorDate.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const shiftPeriod = (delta: number) => {
    setAnchorDate((prev) =>
      viewMode === "week"
        ? new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + delta * 7)
        : new Date(prev.getFullYear(), prev.getMonth() + delta, 1)
    );
  };

  if (items.length === 0) {
    return (
      <section className="my-4 flex-1 flex flex-col gap-3 overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-200">
            Content Calendar (0)
          </h2>
        </div>
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 p-10 text-center space-y-3">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400">
            <CalendarIcon className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-zinc-200">
              No approved posts scheduled yet
            </p>
            <p className="text-xs text-zinc-500 max-w-sm mx-auto">
              Every post you approve in your Feed automatically appears here on
              its scheduled posting day.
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
    <section className="my-2 flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
      {/* ── Top Bar: Channels + View Mode ── */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <LayoutGrid className="h-4 w-4 text-emerald-400" />
            <span>
              {platformFilter === "all"
                ? "All Channels"
                : getPlatformMeta(platformFilter).label}
            </span>
          </div>

          <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
            {filteredItems.length} approved
          </span>

          {/* Channel Filter Pills */}
          <div className="flex items-center gap-1 ml-1">
            <button
              type="button"
              onClick={() => setPlatformFilter("all")}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border transition-colors cursor-pointer ${
                platformFilter === "all"
                  ? "border-zinc-600 bg-zinc-800 text-zinc-100"
                  : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              All
            </button>
            {availablePlatforms.map((plat) => {
              const meta = getPlatformMeta(plat);
              const active = platformFilter === plat;
              return (
                <button
                  key={plat}
                  type="button"
                  onClick={() => setPlatformFilter(plat)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border transition-colors cursor-pointer ${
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
        </div>

        {/* Calendar / List Switcher */}
        <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-900/80 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setViewMode("week")}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer ${
              viewMode === "week"
                ? "bg-emerald-500/20 text-emerald-200"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <CalendarIcon className="h-3 w-3" />
            <span>Week</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("month")}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer ${
              viewMode === "month"
                ? "bg-emerald-500/20 text-emerald-200"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <LayoutGrid className="h-3 w-3" />
            <span>Month</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer ${
              viewMode === "list"
                ? "bg-emerald-500/20 text-emerald-200"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <List className="h-3 w-3" />
            <span>List</span>
          </button>
        </div>
      </div>

      {/* ── Navigation Bar (< > Month Year · Today · Quick Jump) ── */}
      {viewMode !== "list" && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => shiftPeriod(-1)}
                aria-label="Previous"
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftPeriod(1)}
                aria-label="Next"
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <span className="text-sm font-semibold text-zinc-100">
              {headerDateLabel}
            </span>

            <button
              type="button"
              onClick={() => setAnchorDate(new Date())}
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Today
            </button>
          </div>

          {/* Quick Jump to Scheduled Dates */}
          {sortedDates.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <span className="text-[10px] uppercase tracking-wider text-zinc-500 shrink-0">
                Scheduled:
              </span>
              {sortedDates.map((dk) => (
                <button
                  key={dk}
                  type="button"
                  onClick={() => setAnchorDate(parseDateKey(dk))}
                  className="shrink-0 rounded-full border border-zinc-800 bg-zinc-900/70 px-2.5 py-0.5 text-[10.5px] font-medium text-zinc-300 hover:border-emerald-500/40 hover:text-emerald-200 transition-colors cursor-pointer"
                >
                  {formatReadableDate(dk)} ({byDate.get(dk)?.length ?? 0})
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── WEEK VIEW (Buffer-Style Social Media Content Calendar) ── */}
      {viewMode === "week" && (
        <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto overscroll-contain rounded-2xl border border-zinc-800 bg-zinc-900/50">
          <div className="grid min-w-[820px] grid-cols-7 divide-x divide-zinc-800/80">
            {weekDays.map((day) => {
              const dayPosts = byDate.get(day.dateKey) ?? [];
              return (
                <div key={day.dateKey} className="flex min-h-[420px] flex-col">
                  {/* Day Column Header */}
                  <div
                    className={`px-2.5 py-2 border-b border-zinc-800/80 text-center text-xs font-medium sticky top-0 z-10 ${
                      day.isToday
                        ? "bg-emerald-500/10 text-emerald-300 font-semibold"
                        : "bg-zinc-900/95 text-zinc-400"
                    }`}
                  >
                    <span>{day.shortDay}</span>{" "}
                    <span className={day.isToday ? "text-emerald-200 font-bold" : "text-zinc-200"}>
                      {day.dayNum}
                    </span>
                  </div>

                  {/* Day Column Cards */}
                  <div className="flex-1 p-2 space-y-2">
                    {dayPosts.map((post) => {
                      const plat = getPlatformMeta(post.platform);
                      const isVideo =
                        post.platform.toLowerCase() === "tiktok" ||
                        post.platform.toLowerCase() === "youtube";
                      return (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() => setSelectedPost(post)}
                          className="w-full text-left rounded-xl border border-zinc-800 bg-zinc-950/90 hover:border-zinc-700 p-2.5 shadow-sm transition-all cursor-pointer space-y-2 group"
                        >
                          {/* Card Top Row: Platform + Status/Time */}
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`inline-flex items-center justify-center rounded px-1.5 py-0.5 text-[9px] font-bold border ${plat.badge}`}
                              >
                                {plat.short}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[10px] text-zinc-400 truncate">
                                <Clock className="h-2.5 w-2.5 shrink-0" />
                                <span>Ready</span>
                              </span>
                            </div>
                            {isVideo ? (
                              <Play className="h-3 w-3 text-zinc-500 shrink-0" />
                            ) : (
                              <ImageIcon className="h-3 w-3 text-zinc-500 shrink-0" />
                            )}
                          </div>

                          {/* Card Body: Snippet + Media Preview Tile */}
                          <div className="flex items-start gap-2">
                            <div className="flex-1 min-w-0">
                              <p className="text-[11.5px] font-medium text-zinc-100 line-clamp-2 leading-snug group-hover:text-white">
                                {post.title}
                              </p>
                              {post.caption && (
                                <p className="mt-0.5 text-[10px] text-zinc-400 line-clamp-2 leading-snug">
                                  {post.caption}
                                </p>
                              )}
                            </div>
                            <div className="h-11 w-11 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
                              {isVideo ? (
                                <div className="h-5 w-5 rounded-full bg-zinc-800 flex items-center justify-center">
                                  <Play className="h-2.5 w-2.5 text-zinc-200 fill-zinc-200 ml-0.5" />
                                </div>
                              ) : (
                                <ImageIcon className="h-4 w-4 text-zinc-500" />
                              )}
                            </div>
                          </div>

                          {/* Card Footer: Colored Tag Pills (Buffer Style) */}
                          <div className="flex items-center gap-1 pt-0.5">
                            <span className={`h-1.5 w-5 rounded-full ${plat.bar}`} />
                            <span className="h-1.5 w-5 rounded-full bg-emerald-400" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── MONTH VIEW ── */}
      {viewMode === "month" && (
        <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto overscroll-contain rounded-2xl border border-zinc-800 bg-zinc-900/50">
          <div className="min-w-[720px]">
            <div className="sticky top-0 z-10 grid grid-cols-7 border-b border-zinc-800 bg-zinc-900/95 text-center text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <div key={d} className="py-2 border-r last:border-r-0 border-zinc-800/80">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-zinc-800/80">
              {monthCells.map((cell) => {
                const dayPosts = byDate.get(cell.dateKey) ?? [];
                return (
                  <div
                    key={cell.dateKey}
                    className={`min-h-[96px] p-1.5 space-y-1 ${
                      cell.isToday ? "bg-emerald-500/5" : ""
                    } ${!cell.inMonth ? "opacity-40" : ""}`}
                  >
                    <div className="flex items-center justify-between px-1">
                      <span
                        className={`text-[11px] font-medium ${
                          cell.isToday ? "text-emerald-300 font-bold" : "text-zinc-400"
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                    </div>
                    {dayPosts.map((post) => {
                      const plat = getPlatformMeta(post.platform);
                      return (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() => setSelectedPost(post)}
                          className="w-full text-left rounded-lg border border-zinc-800 bg-zinc-950/90 hover:border-zinc-700 px-2 py-1 text-[10.5px] text-zinc-100 truncate flex items-center gap-1.5 cursor-pointer"
                        >
                          <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${plat.bar}`} />
                          <span className="truncate">{post.title}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── LIST VIEW ── */}
      {viewMode === "list" && (
        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
          {[...filteredItems]
            .sort((a, b) =>
              (a.planned_post_date ?? "9999-99-99").localeCompare(
                b.planned_post_date ?? "9999-99-99"
              )
            )
            .map((item) => {
              const plat = getPlatformMeta(item.platform);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedPost(item)}
                  className="w-full text-left rounded-2xl border border-zinc-800 bg-zinc-900/70 hover:border-zinc-700 p-4 space-y-1.5 cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold border ${plat.badge}`}>
                        {plat.label}
                      </span>
                      {item.planned_post_date && (
                        <span className="text-[11px] text-zinc-400">
                          {formatReadableDate(item.planned_post_date)}
                        </span>
                      )}
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="font-medium text-sm text-zinc-100">{item.title}</p>
                  {item.caption && (
                    <p className="text-xs text-zinc-400 line-clamp-2">{item.caption}</p>
                  )}
                </button>
              );
            })}
        </div>
      )}

      {/* ── Unscheduled Approved Strip (if any lack planned_post_date) ── */}
      {unscheduled.length > 0 && viewMode !== "list" && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 flex items-center gap-2 overflow-x-auto text-xs">
          <span className="text-[11px] font-semibold text-zinc-400 shrink-0">
            Unscheduled ({unscheduled.length}):
          </span>
          {unscheduled.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedPost(item)}
              className="shrink-0 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] text-zinc-200 hover:border-zinc-700 cursor-pointer"
            >
              {item.title}
            </button>
          ))}
        </div>
      )}

      {/* ── Post Preview Modal ── */}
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
                <span>Planned: {formatReadableDate(selectedPost.planned_post_date)}</span>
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
