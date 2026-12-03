"use client";

import { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { motion, type PanInfo } from "motion/react";
import {
  Check,
  X,
  MessageSquare,
  Sparkles,
  Calendar,
  CheckCircle2,
} from "lucide-react";
import type { ContentItem } from "@/types/database";
import { StatusBadge } from "@/components/StatusBadge";
import type { AnnotationLine } from "@/components/client/ImageAnnotatorModal";

const ImageAnnotatorModal = dynamic(
  () =>
    import("@/components/client/ImageAnnotatorModal").then(
      (mod) => mod.ImageAnnotatorModal
    ),
  { ssr: false }
);

const SWIPE_THRESHOLD = 110;

export function ClientFeedClient() {
  const [items, setItems] = useState<ContentItem[]>([]);
  const [confirmApproveItem, setConfirmApproveItem] =
    useState<ContentItem | null>(null);
  const [annotateItem, setAnnotateItem] = useState<ContentItem | null>(null);

  const pendingItems = items.filter(
    (item) => item.status === "pending" || item.status === "resubmitted"
  );
  const currentItem = pendingItems[0] ?? null;

  function handleDragEnd(
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) {
    if (!currentItem) return;
    if (info.offset.x > SWIPE_THRESHOLD) {
      setConfirmApproveItem(currentItem);
    } else if (info.offset.x < -SWIPE_THRESHOLD) {
      setAnnotateItem(currentItem);
    }
  }

  function confirmApproval() {
    if (!confirmApproveItem) return;
    setItems((prev) =>
      prev.map((item) =>
        item.id === confirmApproveItem.id
          ? { ...item, status: "approved" }
          : item
      )
    );
    setConfirmApproveItem(null);
  }

  function handleFeedbackSubmit(_payload: {
    comment: string;
    lines: AnnotationLine[];
  }) {
    if (!annotateItem) return;
    setItems((prev) =>
      prev.map((item) =>
        item.id === annotateItem.id
          ? { ...item, status: "changes_requested" }
          : item
      )
    );
    setAnnotateItem(null);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-between bg-zinc-950 px-4 py-6 text-zinc-50">
      <header className="flex items-center justify-between">
        <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs font-medium text-amber-400">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Review Feed</span>
        </div>
        <Link
          href="/agency"
          className="text-xs text-zinc-400 transition hover:text-zinc-200"
        >
          Agency View
        </Link>
      </header>

      <section className="my-6 flex flex-1 flex-col justify-center">
        {currentItem ? (
          <motion.article
            key={currentItem.id}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.45}
            onDragEnd={handleDragEnd}
            whileDrag={{ scale: 0.98 }}
            className="cursor-grab rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 shadow-2xl active:cursor-grabbing"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-zinc-300">
                {currentItem.platform}
              </span>
              <StatusBadge status={currentItem.status} />
            </div>

            <div className="mt-5 flex aspect-[4/5] items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-950 text-xs text-zinc-500">
              Media Preview
            </div>

            <div className="mt-4 space-y-2">
              <h2 className="text-lg font-semibold text-zinc-100">
                {currentItem.title}
              </h2>
              {currentItem.caption && (
                <p className="text-sm leading-relaxed text-zinc-400">
                  {currentItem.caption}
                </p>
              )}
              {currentItem.planned_post_date && (
                <p className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Planned: {currentItem.planned_post_date}</span>
                </p>
              )}
            </div>
          </motion.article>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-zinc-800 bg-zinc-900/60 p-8 text-center">
            <p className="text-base font-semibold text-zinc-200">
              No pending posts to review
            </p>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              When your agency uploads content for approval, you can swipe right
              to approve or swipe left to request changes.
            </p>
          </div>
        )}
      </section>

      <footer className="flex items-center justify-center gap-4 pb-2">
        <button
          type="button"
          disabled={!currentItem}
          onClick={() => currentItem && setAnnotateItem(currentItem)}
          aria-label="Request changes"
          className="flex h-14 w-14 items-center justify-center rounded-full border border-red-500/30 bg-red-500/10 text-red-400 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <X className="h-6 w-6" />
        </button>
        <button
          type="button"
          disabled={!currentItem}
          onClick={() => currentItem && setAnnotateItem(currentItem)}
          aria-label="Add comment or annotation"
          className="flex h-12 w-12 items-center justify-center rounded-full border border-zinc-800 bg-zinc-900 text-zinc-300 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <MessageSquare className="h-5 w-5" />
        </button>
        <button
          type="button"
          disabled={!currentItem}
          onClick={() => currentItem && setConfirmApproveItem(currentItem)}
          aria-label="Approve content"
          className="flex h-14 w-14 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Check className="h-6 w-6" />
        </button>
      </footer>

      {confirmApproveItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-center gap-3 text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
              <h2 className="text-base font-semibold text-zinc-50">
                Confirm Approval
              </h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              Are you sure you want to approve{" "}
              <span className="font-medium text-zinc-200">
                {confirmApproveItem.title}
              </span>
              ? This records your approval for the current version.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmApproveItem(null)}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmApproval}
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
              >
                Approve Post
              </button>
            </div>
          </div>
        </div>
      )}

      <ImageAnnotatorModal
        open={Boolean(annotateItem)}
        title={annotateItem?.title ?? ""}
        onClose={() => setAnnotateItem(null)}
        onSubmit={handleFeedbackSubmit}
      />
    </main>
  );
}
