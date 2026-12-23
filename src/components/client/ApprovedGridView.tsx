"use client";

import { useId, useMemo } from "react";
import { Image as ImageIcon } from "lucide-react";
import type { DemoFeedItem } from "@/lib/demoContent";
import { WebsiteThumbnail } from "@/components/client/WebsiteCapture";

/** Instagram-style grid corner icons: reel (video), stacked squares (carousel), globe (website), none for single photos. */
export function GridTileBadge({
  isVideo,
  isCarousel,
  isWebsite = false,
}: {
  isVideo: boolean;
  isCarousel: boolean;
  isWebsite?: boolean;
}) {
  const maskId = useId().replace(/:/g, "");
  if (!isVideo && !isCarousel && !isWebsite) return null;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="pointer-events-none absolute top-2 right-2 z-10 h-[20px] w-[20px] drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]"
    >
      {isVideo ? (
        <>
          <mask id={maskId}>
            <rect width="24" height="24" fill="white" />
            <path
              d="M10 8.2 16.2 12 10 15.8Z"
              fill="black"
              stroke="black"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </mask>
          <rect
            x="2.5"
            y="2.5"
            width="19"
            height="19"
            rx="5.5"
            fill="white"
            mask={`url(#${maskId})`}
          />
        </>
      ) : isCarousel ? (
        <>
          {/* Front solid white rounded square (top-left) */}
          <rect x="2" y="2" width="15" height="15" rx="4" fill="white" />
          {/* Curved second-layer edge (bottom-right) */}
          <path
            d="M20.8 7v7.8a6 6 0 0 1-6 6H7"
            fill="none"
            stroke="white"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <g
          fill="none"
          stroke="white"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M3.5 9h17M3.5 15h17" />
          <path d="M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18" />
        </g>
      )}
    </svg>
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
        className="grid min-h-0 flex-1 grid-cols-3 content-start gap-px overflow-y-auto pb-[max(6.25rem,calc(env(safe-area-inset-bottom)+5.75rem))] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
      <div className="grid grid-cols-3 gap-px">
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
            <GridTileBadge
              isVideo={item.media_type === "video"}
              isCarousel={(item.media_urls?.length ?? 0) > 1}
              isWebsite={item.media_type === "website"}
            />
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
                <>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/55 to-transparent"
                  />
                  <p className="pointer-events-none absolute bottom-1 left-1.5 text-[10px] font-semibold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
                    {`${month} ${day} ${time}`}
                  </p>
                </>
              );
            })()}
          </button>
        ))}
      </div>
    </div>
  );
}
