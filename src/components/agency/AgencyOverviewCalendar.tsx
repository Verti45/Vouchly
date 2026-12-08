"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Plus,
  Upload,
  X,
  Film,
  Image as ImageIcon,
  Calendar as CalendarIcon,
  LayoutGrid,
  Columns3,
  ArrowLeft,
} from "lucide-react";
import type { ClientWorkspace } from "@/types/database";
import type { SharedContentItem } from "@/lib/vouchlySync";
import { StatusBadge } from "@/components/StatusBadge";

interface AgencyOverviewCalendarProps {
  items: SharedContentItem[];
  clients: ClientWorkspace[];
  onSelectPost: (item: SharedContentItem) => void;
  onClickDate: (dateKey: string) => void;
  onDropFileOnDate: (dateKey: string, file: File) => void;
}

const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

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

function addDays(dateKey: string, delta: number): string {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + delta);
  return toDateKey(dt);
}

function formatDayHeading(dateKey: string): string {
  return parseDateKey(dateKey).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getPlatformShort(platform: string): string {
  const p = platform.toLowerCase();
  if (p.includes("instagram")) return "IG";
  if (p.includes("tiktok")) return "TT";
  if (p.includes("youtube")) return "YT";
  if (p.includes("linkedin")) return "LI";
  if (p.includes("twitter") || p === "x") return "X";
  return platform.slice(0, 2).toUpperCase();
}

function getStatusDot(status: string): string {
  if (status === "approved") return "bg-emerald-500 dark:bg-emerald-400";
  if (status === "changes_requested") return "bg-red-500 dark:bg-red-400";
  return "bg-amber-500 dark:bg-amber-400";
}

function getPillStyle(status: string): string {
  if (status === "approved") {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100 hover:border-emerald-500/60";
  }
  if (status === "changes_requested") {
    return "border-red-500/30 bg-red-500/10 text-red-900 dark:text-red-100 hover:border-red-500/60";
  }
  return "border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/90 text-zinc-900 dark:text-zinc-100 hover:border-zinc-400 dark:hover:border-zinc-600";
}

export function AgencyOverviewCalendar({
  items,
  clients,
  onSelectPost,
  onClickDate,
  onDropFileOnDate,
}: AgencyOverviewCalendarProps) {
  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"month" | "cards">("month");
  const [dragOverDateKey, setDragOverDateKey] = useState<string | null>(null);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [modalDragOver, setModalDragOver] = useState(false);
  const cardsScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = cardsScrollRef.current;
    if (!el || viewMode !== "cards") return;

    function handleWheel(e: WheelEvent) {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      if (!el) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    }

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [viewMode]);

  useEffect(() => {
    if (viewMode !== "cards" || !cardsScrollRef.current) return;
    cardsScrollRef.current.scrollLeft = 0;
  }, [viewMonth, viewMode]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const clientName =
        clients.find((c) => c.id === item.client_id)?.name.toLowerCase() ?? "";
      return (
        item.title.toLowerCase().includes(q) ||
        item.platform.toLowerCase().includes(q) ||
        clientName.includes(q)
      );
    });
  }, [items, clients, searchQuery]);

  const { byDate, unscheduled } = useMemo(() => {
    const map = new Map<string, SharedContentItem[]>();
    const noDate: SharedContentItem[] = [];
    for (const item of filteredItems) {
      const key = item.planned_post_date?.slice(0, 10);
      if (key && /^\d{4}-\d{2}-\d{2}$/.test(key)) {
        const list = map.get(key) ?? [];
        list.push(item);
        map.set(key, list);
      } else {
        noDate.push(item);
      }
    }
    return { byDate: map, unscheduled: noDate };
  }, [filteredItems]);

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

  const cardDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: daysInMonth }, (_, i) => {
      const dt = new Date(year, month, i + 1);
      const dateKey = toDateKey(dt);
      return {
        dateKey,
        shortDate: dt.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }),
        weekdayShort: dt.toLocaleDateString("en-US", { weekday: "short" }),
        isToday: dateKey === todayKey,
      };
    });
  }, [viewMonth, todayKey]);

  const monthLabel = viewMonth
    .toLocaleDateString("en-US", { month: "long", year: "numeric" })
    .toUpperCase();

  const selectedDayPosts = selectedDateKey
    ? byDate.get(selectedDateKey) ?? []
    : [];

  return (
    <section className="space-y-3">
      {/* Calendar Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-0.5">
            <button
              type="button"
              onClick={() =>
                setViewMonth(
                  (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                )
              }
              aria-label="Previous month"
              className="rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-3 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {viewMonth.toLocaleDateString("en-US", {
                month: "long",
                year: "numeric",
              })}
            </span>
            <button
              type="button"
              onClick={() =>
                setViewMonth(
                  (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                )
              }
              aria-label="Next month"
              className="rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const now = new Date();
              setViewMonth(new Date(now.getFullYear(), now.getMonth(), 1));
            }}
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Today
          </button>

          {/* Month | Cards View Toggle */}
          <div className="inline-flex items-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("month")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                viewMode === "month"
                  ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                  : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Month</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                viewMode === "cards"
                  ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                  : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              <span>Cards</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search posts or clients..."
              className="w-60 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 pl-8 pr-3 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none"
            />
          </div>
          <span className="hidden xl:inline text-[11px] text-zinc-500">
            Click a day to inspect · Drag &amp; drop media onto any day
          </span>
        </div>
      </div>

      {viewMode === "month" ? (
        /* Full-Width 7-Column Month Grid */
        <div className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          {/* Weekday Header */}
          <div className="grid grid-cols-7 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70">
            {WEEKDAYS.map((wd) => (
              <div
                key={wd}
                className="border-r last:border-r-0 border-zinc-200/80 dark:border-zinc-800/80 px-3 py-2 text-[11px] font-semibold tracking-wider text-zinc-500 dark:text-zinc-400"
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Month Subheader */}
          <div className="flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 px-3 py-2">
            <span className="text-[11px] font-semibold tracking-wider text-zinc-700 dark:text-zinc-300">
              {monthLabel}
            </span>
            <span className="rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 px-2.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:text-zinc-400">
              {filteredItems.length} post{filteredItems.length === 1 ? "" : "s"}
            </span>
          </div>

          {/* Day Cells */}
          <div className="grid grid-cols-7 divide-x divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
            {monthCells.map((cell) => {
              const dayPosts = byDate.get(cell.dateKey) ?? [];
              const isDragTarget = dragOverDateKey === cell.dateKey;

              return (
                <div
                  key={cell.dateKey}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverDateKey !== cell.dateKey) {
                      setDragOverDateKey(cell.dateKey);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverDateKey === cell.dateKey) {
                      setDragOverDateKey(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverDateKey(null);
                    const file = e.dataTransfer.files?.[0];
                    if (file) {
                      onDropFileOnDate(cell.dateKey, file);
                    }
                  }}
                  onClick={() => setSelectedDateKey(cell.dateKey)}
                  className={`group relative min-h-[124px] p-2.5 transition cursor-pointer flex flex-col gap-1.5 ${
                    isDragTarget
                      ? "bg-zinc-100 dark:bg-zinc-900 ring-2 ring-inset ring-zinc-400 dark:ring-zinc-300"
                      : cell.isToday
                        ? "bg-zinc-50 dark:bg-zinc-900/50"
                        : "bg-white dark:bg-zinc-950 hover:bg-zinc-50 dark:hover:bg-zinc-900/30"
                  } ${!cell.inMonth ? "opacity-40" : ""}`}
                >
                  {/* Day Number + Add / Count */}
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                        cell.isToday
                          ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-50 dark:text-zinc-950"
                          : "text-zinc-700 dark:text-zinc-300"
                      }`}
                    >
                      {cell.dayNum}
                    </span>

                    <div className="flex items-center gap-1">
                      {dayPosts.length > 0 && (
                        <span className="rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:text-zinc-300">
                          {dayPosts.length}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onClickDate(cell.dateKey);
                        }}
                        title="Upload for this date"
                        className="opacity-0 group-hover:opacity-100 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-0.5 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {/* Drop Hint */}
                  {isDragTarget && (
                    <div className="flex items-center justify-center gap-1 rounded-lg border border-dashed border-zinc-400 dark:border-zinc-500 bg-zinc-100 dark:bg-zinc-900/80 py-2 text-[10px] font-medium text-zinc-700 dark:text-zinc-200">
                      <Upload className="h-3 w-3" />
                      <span>Drop to schedule</span>
                    </div>
                  )}

                  {/* Scheduled Post Pills */}
                  <div className="space-y-1">
                    {dayPosts.map((post) => {
                      const clientName =
                        clients.find((c) => c.id === post.client_id)?.name ??
                        "";
                      return (
                        <button
                          key={post.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectPost(post);
                          }}
                          className={`w-full text-left rounded-lg border px-2 py-1 text-[11px] transition flex items-center gap-1.5 cursor-pointer ${getPillStyle(
                            post.status
                          )}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full shrink-0 ${getStatusDot(
                              post.status
                            )}`}
                          />
                          <span className="truncate font-medium flex-1">
                            {post.title}
                          </span>
                          {clientName && (
                            <span className="hidden xl:inline truncate max-w-[64px] text-[9.5px] text-zinc-500 dark:text-zinc-400">
                              {clientName}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Cards Mode: Tall Rounded Day Cards with Empty & Media Previews */
        <div
          ref={cardsScrollRef}
          className="flex gap-3 overflow-x-auto pb-3"
        >
          {cardDays.map((day) => {
            const dayPosts = byDate.get(day.dateKey) ?? [];
            const isDragTarget = dragOverDateKey === day.dateKey;

            return (
              <div
                key={day.dateKey}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverDateKey !== day.dateKey) {
                    setDragOverDateKey(day.dateKey);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverDateKey === day.dateKey) {
                    setDragOverDateKey(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverDateKey(null);
                  const file = e.dataTransfer.files?.[0];
                  if (file) {
                    onDropFileOnDate(day.dateKey, file);
                  }
                }}
                onClick={() => setSelectedDateKey(day.dateKey)}
                className={`group w-[268px] shrink-0 min-h-[540px] h-[calc(100dvh-270px)] max-h-[760px] rounded-2xl border p-3.5 flex flex-col gap-3 snap-start transition cursor-pointer ${
                  isDragTarget
                    ? "border-zinc-400 dark:border-zinc-300 bg-zinc-100 dark:bg-zinc-900 ring-2 ring-zinc-400/40"
                    : day.isToday
                      ? "border-zinc-400 dark:border-zinc-600 bg-white dark:bg-zinc-900/70 shadow-sm"
                      : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:border-zinc-300 dark:hover:border-zinc-700"
                }`}
              >
                {/* Card Header */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 leading-tight">
                      {day.shortDate}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {day.weekdayShort}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    {dayPosts.length > 0 && (
                      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 px-1.5 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200">
                        {dayPosts.length}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onClickDate(day.dateKey);
                      }}
                      title="Upload for this date"
                      className="opacity-0 group-hover:opacity-100 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-1 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {isDragTarget && (
                  <div className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-400 dark:border-zinc-500 bg-zinc-100 dark:bg-zinc-900/80 py-3 text-[11px] font-medium text-zinc-700 dark:text-zinc-200">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Drop to schedule</span>
                  </div>
                )}

                {/* Card Body */}
                {dayPosts.length === 0 ? (
                  <div className="flex-1 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/30 flex flex-col items-center justify-center gap-1.5 p-4 text-center">
                    <CalendarIcon className="h-4 w-4 text-zinc-400 dark:text-zinc-600" />
                    <span className="text-xs font-medium text-zinc-400 dark:text-zinc-500">
                      Empty
                    </span>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col gap-2.5 overflow-y-auto">
                    {dayPosts.map((post) => {
                      const isVideo =
                        post.media_type === "video" ||
                        post.platform.toLowerCase() === "tiktok" ||
                        post.platform.toLowerCase() === "youtube";
                      const previewImg =
                        post.poster_url || (!isVideo ? post.media_url : "");

                      return (
                        <button
                          key={post.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectPost(post);
                          }}
                          className="w-full text-left rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 overflow-hidden hover:border-zinc-400 dark:hover:border-zinc-600 transition cursor-pointer"
                        >
                          <div className="relative h-40 w-full bg-zinc-100 dark:bg-zinc-950 overflow-hidden">
                            {previewImg ? (
                              <img
                                src={previewImg}
                                alt={post.title}
                                className="h-full w-full object-cover"
                              />
                            ) : isVideo && post.media_url ? (
                              <video
                                src={post.media_url}
                                muted
                                playsInline
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-zinc-400 dark:text-zinc-600">
                                {isVideo ? (
                                  <Film className="h-6 w-6" />
                                ) : (
                                  <ImageIcon className="h-6 w-6" />
                                )}
                              </div>
                            )}

                            <span className="absolute top-2 left-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-amber-400/95 text-[10px] font-bold text-zinc-950 shadow-sm">
                              {getPlatformShort(post.platform)}
                            </span>
                          </div>

                          <div className="p-2.5 space-y-1">
                            <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                              {post.title}
                            </p>
                            {post.caption && (
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-snug">
                                {post.caption}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Unscheduled Posts Strip */}
      {unscheduled.length > 0 && (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-3 flex items-center gap-2 overflow-x-auto">
          <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 shrink-0">
            Unscheduled ({unscheduled.length}):
          </span>
          {unscheduled.map((post) => (
            <button
              key={post.id}
              type="button"
              onClick={() => onSelectPost(post)}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1 text-xs text-zinc-800 dark:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-700 cursor-pointer"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${getStatusDot(
                  post.status
                )}`}
              />
              <span>{post.title}</span>
            </button>
          ))}
        </div>
      )}

      {/* ── Centered Zoom-In Day Overlay Modal (Fixed Card Size) ── */}
      <AnimatePresence>
        {selectedDateKey && (
          <motion.div
            key="day-overlay-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setSelectedDateKey(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/75 p-4 backdrop-blur-sm"
          >
            <motion.div
              key={`day-overlay-${selectedDateKey}`}
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              onDragOver={(e) => {
                e.preventDefault();
                setModalDragOver(true);
              }}
              onDragLeave={() => setModalDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setModalDragOver(false);
                const file = e.dataTransfer.files?.[0];
                if (file && selectedDateKey) {
                  onDropFileOnDate(selectedDateKey, file);
                  setSelectedDateKey(null);
                }
              }}
              className={`w-full max-w-lg h-[500px] max-h-[85dvh] flex flex-col rounded-2xl border bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden transition ${
                modalDragOver
                  ? "border-zinc-400 dark:border-zinc-300 ring-2 ring-zinc-400/50"
                  : "border-zinc-200 dark:border-zinc-800"
              }`}
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 px-5 py-4 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-200 shrink-0">
                    <CalendarIcon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                      {formatDayHeading(selectedDateKey)}
                    </h2>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {selectedDayPosts.length} scheduled{" "}
                      {selectedDayPosts.length === 1 ? "post" : "posts"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDateKey(addDays(selectedDateKey, -1))
                    }
                    aria-label="Previous day"
                    className="rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDateKey(todayKey)}
                    className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDateKey(addDays(selectedDateKey, 1))
                    }
                    aria-label="Next day"
                    className="rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDateKey(null)}
                    aria-label="Return to calendar"
                    className="ml-1 rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {modalDragOver && (
                  <div className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zinc-400 bg-zinc-100 dark:bg-zinc-950/80 py-4 text-xs font-medium text-zinc-900 dark:text-zinc-100">
                    <Upload className="h-4 w-4" />
                    <span>Drop media to upload for this date</span>
                  </div>
                )}

                {selectedDayPosts.length === 0 ? (
                  <div
                    onClick={() => {
                      const dk = selectedDateKey;
                      setSelectedDateKey(null);
                      onClickDate(dk);
                    }}
                    className="h-full min-h-[260px] rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 hover:border-zinc-400 dark:hover:border-zinc-700 p-8 flex flex-col items-center justify-center text-center gap-2 transition cursor-pointer"
                  >
                    <CalendarIcon className="h-5 w-5 text-zinc-400 dark:text-zinc-500" />
                    <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      Empty
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs">
                      Nothing scheduled for this day yet. Drag &amp; drop a
                      video or photo here, or click Upload below.
                    </p>
                  </div>
                ) : (
                  selectedDayPosts.map((post) => {
                    const clientName =
                      clients.find((c) => c.id === post.client_id)?.name ??
                      "Client";
                    const isVideo =
                      post.media_type === "video" ||
                      post.platform.toLowerCase() === "tiktok" ||
                      post.platform.toLowerCase() === "youtube";

                    return (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => {
                          setSelectedDateKey(null);
                          onSelectPost(post);
                        }}
                        className="w-full text-left rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/80 hover:border-zinc-400 dark:hover:border-zinc-600 p-4 transition space-y-2.5 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-zinc-200 dark:bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-800 dark:text-zinc-300">
                              {post.platform}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[10.5px] text-zinc-500 dark:text-zinc-400">
                              {isVideo ? (
                                <Film className="h-3 w-3" />
                              ) : (
                                <ImageIcon className="h-3 w-3" />
                              )}
                              <span>{isVideo ? "Video" : "Photo"}</span>
                            </span>
                          </div>
                          <StatusBadge status={post.status} />
                        </div>

                        <div>
                          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {post.title}
                          </p>
                          {post.caption && (
                            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                              {post.caption}
                            </p>
                          )}
                        </div>

                        {post.status === "changes_requested" &&
                          post.last_feedback && (
                            <div className="rounded-xl border border-red-500/25 bg-red-500/5 px-3 py-2 text-[11px] text-red-700 dark:text-red-200">
                              {post.last_feedback}
                            </div>
                          )}

                        <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-2 border-t border-zinc-200/80 dark:border-zinc-800/80">
                          <span className="font-medium text-zinc-600 dark:text-zinc-400">
                            {clientName}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-zinc-900 dark:text-zinc-100">
                            View media &amp; feedback →
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-between gap-2 border-t border-zinc-200 dark:border-zinc-800 px-5 py-3.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedDateKey(null)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Return</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const dk = selectedDateKey;
                    setSelectedDateKey(null);
                    onClickDate(dk);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 dark:bg-zinc-50 px-4 py-2 text-xs font-semibold text-zinc-50 dark:text-zinc-950 hover:bg-zinc-700 dark:hover:bg-zinc-200 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Upload for this day</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
