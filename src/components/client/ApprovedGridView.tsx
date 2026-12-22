"use client";

import { useMemo } from "react";
import { Image as ImageIcon, Play } from "lucide-react";
import type { DemoFeedItem } from "@/lib/demoContent";
import { WebsiteThumbnail } from "@/components/client/WebsiteCapture";

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  approved: { label: "Approved", className: "bg-emerald-500 text-white" },
  pending: { label: "Pending", className: "bg-amber-400 text-neutral-900" },
  resubmitted: { label: "Pending", className: "bg-amber-400 text-neutral-900" },
  changes_requested: { label: "Changes", className: "bg-rose-500 text-white" },
};

/** Small status pill for a grid tile. */
export function StatusBadge({ status }: { status: string }) {
  const badge = STATUS_BADGE[status];
  if (!badge) return null;
  return (
    <span
      aria-label={`Status: ${badge.label}`}
      className={`pointer-events-none absolute top-1.5 left-1.5 z-10 rounded-full px-1.5 py-0.5 text-[9px] leading-none font-bold shadow ${badge.className}`}
    >
      {badge.label}
    </span>
  );
}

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
    return [...items]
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
        aria-label="Loading content gallery"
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
          No contents yet.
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
            <StatusBadge status={item.status} />
            {item.media_type === "website" && item.media_url ? (
              <WebsiteThumbnail
                postId={item.id}
                url={item.media_url}
                title={item.title}
              />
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
