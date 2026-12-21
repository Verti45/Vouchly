"use client";

import { useMemo } from "react";
import { Image as ImageIcon, Play } from "lucide-react";
import type { DemoFeedItem } from "@/lib/demoContent";

interface ApprovedGridViewProps {
  items: DemoFeedItem[];
  isLight: boolean;
  isLoading?: boolean;
  onSelectItem: (item: DemoFeedItem) => void;
}

export function ApprovedGridView({
  items,
  isLight,
  isLoading = false,
  onSelectItem,
}: ApprovedGridViewProps) {
  const approvedItems = useMemo(() => {
    return items
      .filter((item) => item.status === "approved")
      .sort((a, b) => {
        const timeA = new Date(a.updated_at || a.created_at).getTime() || 0;
        const timeB = new Date(b.updated_at || b.created_at).getTime() || 0;
        return timeB - timeA;
      });
  }, [items]);

  if (isLoading) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading approved content gallery"
        className="grid min-h-0 flex-1 grid-cols-3 content-start gap-0.5 overflow-y-auto pb-[max(6.25rem,calc(env(safe-area-inset-bottom)+5.75rem))] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {Array.from({ length: 9 }).map((_, idx) => (
          <div
            key={idx}
            className={`aspect-[3/4] w-full animate-pulse ${
              isLight ? "bg-black/[0.06]" : "bg-white/[0.06]"
            }`}
          />
        ))}
      </div>
    );
  }

  if (approvedItems.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center px-6 text-center">
        <p
          className={`text-sm font-medium ${
            isLight ? "text-neutral-500" : "text-neutral-400"
          }`}
        >
          No approved contents yet.
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-[max(6.25rem,calc(env(safe-area-inset-bottom)+5.75rem))] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div className="grid grid-cols-3 gap-0.5">
        {approvedItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectItem(item)}
            aria-label={`View ${item.title}`}
            className={`group relative aspect-[3/4] w-full overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-400 cursor-pointer ${
              isLight ? "bg-neutral-200" : "bg-neutral-900"
            }`}
          >
            {item.media_type === "website" && item.media_url ? (
              <div className="relative h-full w-full overflow-hidden bg-white">
                <iframe
                  src={item.media_url}
                  title={item.title}
                  sandbox="allow-scripts allow-same-origin allow-forms"
                  loading="lazy"
                  tabIndex={-1}
                  style={{
                    width: "400%",
                    height: "400%",
                    transform: "scale(0.25)",
                    transformOrigin: "top left",
                  }}
                  className="pointer-events-none border-0 bg-white"
                />
              </div>
            ) : item.media_type === "video" && item.media_url ? (
              <>
                <video
                  src={item.media_url}
                  poster={
                    item.poster_url ||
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
                  className="pointer-events-none h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-md bg-white text-neutral-900 shadow"
                >
                  <Play className="h-3 w-3 translate-x-[0.5px] fill-current" />
                </span>
              </>
            ) : item.media_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.media_url}
                alt={item.title}
                loading="lazy"
                draggable={false}
                className="h-full w-full select-none object-cover transition-transform duration-200 group-hover:scale-[1.03]"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-neutral-500">
                <ImageIcon className="h-6 w-6 opacity-60" />
              </div>
            )}
            {(() => {
              const rawDate = item.planned_post_date ?? item.created_at;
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
        ))}
      </div>
    </div>
  );
}
