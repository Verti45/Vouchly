"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { motion, type PanInfo } from "motion/react";
import {
  Mic,
  MicOff,
  Pencil,
  Eraser,
  Undo2,
  Send,
  Sparkles,
  Calendar,
  CheckCircle2,
  Flame,
  History,
  User,
  LogOut,
} from "lucide-react";
import type { ContentItem } from "@/types/database";
import { StatusBadge } from "@/components/StatusBadge";
import type {
  AnnotationLine,
  AnnotationText,
  AnnotationTool,
} from "@/components/client/PreviewAnnotationCanvas";
import { useVoiceDictation } from "@/hooks/useVoiceDictation";

const ImageAnnotatorModal = dynamic(
  () =>
    import("@/components/client/ImageAnnotatorModal").then(
      (mod) => mod.ImageAnnotatorModal
    ),
  { ssr: false }
);

const PreviewAnnotationCanvas = dynamic(
  () =>
    import("@/components/client/PreviewAnnotationCanvas").then(
      (mod) => mod.PreviewAnnotationCanvas
    ),
  { ssr: false }
);

type ClientTab = "feed" | "approved" | "activity" | "profile";

interface ActivityEntry {
  id: string;
  title: string;
  action: "approved" | "changes_requested";
  note?: string;
  timestamp: string;
}

const INITIAL_FEED_ITEMS: ContentItem[] = [
  {
    id: "preview-1",
    client_id: "client-1",
    title: "Summer Glow Serum — Launch Reel",
    caption:
      "3-second hook + morning routine B-roll. Ready for your sign-off before Friday's drop!",
    platform: "tiktok",
    planned_post_date: "2026-12-06",
    status: "pending",
    current_version_id: "ver-1",
    created_by: "agency-user",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "preview-2",
    client_id: "client-1",
    title: "Hydration Carousel — 5 Tips",
    caption:
      "Swipeable educational carousel for Instagram. Clean dark-mode typography.",
    platform: "instagram",
    planned_post_date: "2026-12-08",
    status: "pending",
    current_version_id: "ver-2",
    created_by: "agency-user",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const SWIPE_THRESHOLD = 110;

export function ClientFeedClient() {
  const [activeTab, setActiveTab] = useState<ClientTab>("feed");
  const [items, setItems] = useState<ContentItem[]>(INITIAL_FEED_ITEMS);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [confirmApproveItem, setConfirmApproveItem] =
    useState<ContentItem | null>(null);
  const [annotateItem, setAnnotateItem] = useState<ContentItem | null>(null);

  // Inline Messenger-style doodle/text/eraser state on the active card
  const [activeTool, setActiveTool] = useState<AnnotationTool>(null);
  const [lines, setLines] = useState<AnnotationLine[]>([]);
  const [texts, setTexts] = useState<AnnotationText[]>([]);
  const previewRef = useRef<HTMLDivElement>(null);
  const micControlsRef = useRef<HTMLDivElement>(null);

  const voice = useVoiceDictation();

  // Clicking/tapping outside the preview content exits the active tool (dims buttons back)
  // while keeping it active when tapping the mic/send controls so you can speak while doodling.
  useEffect(() => {
    if (!activeTool) return;
    function handleOutsidePointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (previewRef.current?.contains(target)) return;
      if (micControlsRef.current?.contains(target)) return;
      setActiveTool(null);
    }
    document.addEventListener("pointerdown", handleOutsidePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
    };
  }, [activeTool]);

  const pendingItems = items.filter(
    (item) => item.status === "pending" || item.status === "resubmitted"
  );
  const approvedItems = items.filter((item) => item.status === "approved");
  const currentItem = pendingItems[0] ?? null;

  const hasDraftFeedback =
    lines.length > 0 || texts.length > 0 || voice.fullText.length > 0;

  function clearInlineDraft() {
    setActiveTool(null);
    setLines([]);
    setTexts([]);
    voice.reset();
  }

  function toggleTool(tool: Exclude<AnnotationTool, null>) {
    setActiveTool((prev) => (prev === tool ? null : tool));
  }

  function handleUndo() {
    if (texts.length > 0 && (lines.length === 0 || activeTool === "text")) {
      setTexts((prev) => prev.slice(0, -1));
    } else {
      setLines((prev) => prev.slice(0, -1));
    }
  }

  function handleDragEnd(
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) {
    if (!currentItem || activeTool !== null) return;
    if (info.offset.x > SWIPE_THRESHOLD) {
      voice.stop();
      setConfirmApproveItem(currentItem);
    } else if (info.offset.x < -SWIPE_THRESHOLD) {
      voice.stop();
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
    setActivity((prev) => [
      {
        id: `act-${Date.now()}`,
        title: confirmApproveItem.title,
        action: "approved",
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      },
      ...prev,
    ]);
    setConfirmApproveItem(null);
    clearInlineDraft();
  }

  function handleFeedbackSubmit(payload: {
    comment: string;
    lines: AnnotationLine[];
    texts: AnnotationText[];
  }) {
    const target = annotateItem ?? currentItem;
    if (!target) return;

    const totalMarks = payload.lines.length + payload.texts.length;
    setItems((prev) =>
      prev.map((item) =>
        item.id === target.id ? { ...item, status: "changes_requested" } : item
      )
    );
    setActivity((prev) => [
      {
        id: `act-${Date.now()}`,
        title: target.title,
        action: "changes_requested",
        note:
          payload.comment ||
          (totalMarks > 0 ? `${totalMarks} annotation(s)` : undefined),
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      },
      ...prev,
    ]);
    setAnnotateItem(null);
    clearInlineDraft();
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-between bg-zinc-950 px-4 pt-5 pb-4 text-zinc-50">
      <header className="flex items-center justify-between">
        <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs font-medium text-amber-400">
          <Sparkles className="h-3.5 w-3.5" />
          <span>SwipeApprove FYP</span>
        </div>
        <span className="text-xs text-zinc-400">
          {pendingItems.length} pending
        </span>
      </header>

      {activeTab === "feed" && (
        <>
          <section className="my-4 flex flex-1 flex-col justify-center">
            {currentItem ? (
              <motion.article
                key={currentItem.id}
                drag={activeTool ? false : "x"}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.45}
                onDragEnd={handleDragEnd}
                whileDrag={{ scale: 0.98 }}
                className={`rounded-3xl border border-zinc-800 bg-zinc-900/85 p-5 shadow-2xl ${
                  activeTool
                    ? "cursor-default"
                    : "cursor-grab active:cursor-grabbing"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-zinc-300">
                    {currentItem.platform}
                  </span>
                  <div className="flex items-center gap-2">
                    {activeTool && (
                      <button
                        type="button"
                        onClick={() => setActiveTool(null)}
                        className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-300 transition hover:bg-amber-400/25"
                      >
                        Done editing
                      </button>
                    )}
                    <StatusBadge status={currentItem.status} />
                  </div>
                </div>

                {/* Preview frame with inline Konva canvas + Messenger-style right tool rail */}
                <div
                  ref={previewRef}
                  className="relative mt-4 flex aspect-[4/5] flex-col items-center justify-center overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-b from-zinc-900 to-zinc-950 p-6 text-center"
                >
                  <p className="text-xs font-medium uppercase tracking-widest text-amber-400/80">
                    {currentItem.platform} Preview
                  </p>
                  <p className="mt-2 text-base font-semibold text-zinc-100">
                    {currentItem.title}
                  </p>
                  <p className="mt-3 text-[11px] text-zinc-500">
                    {activeTool === "draw"
                      ? "Doodle mode active · Speak into the mic while drawing"
                      : activeTool === "text"
                      ? "Text mode active · Tap anywhere to place a note"
                      : activeTool === "eraser"
                      ? "Eraser active · Drag over doodles or tap text"
                      : "Swipe right to approve · Swipe left for changes"}
                  </p>

                  <PreviewAnnotationCanvas
                    activeTool={activeTool}
                    color="#f59e0b"
                    lines={lines}
                    texts={texts}
                    onLinesChange={setLines}
                    onTextsChange={setTexts}
                  />

                  {/* Messenger-style floating icon buttons on the right (icon backgrounds only, low opacity when idle) */}
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className={`absolute top-3 right-3 z-20 flex flex-col items-center gap-2 transition-opacity duration-200 ${
                      activeTool
                        ? "opacity-100"
                        : "opacity-40 hover:opacity-80"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleTool("draw")}
                      aria-label="Draw"
                      title="Draw"
                      className={`flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-md transition ${
                        activeTool === "draw"
                          ? "bg-amber-400 text-zinc-950 shadow-md"
                          : "bg-black/55 text-white hover:bg-black/75"
                      }`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleTool("text")}
                      aria-label="Add text"
                      title="Text"
                      className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold tracking-tight backdrop-blur-md transition ${
                        activeTool === "text"
                          ? "bg-amber-400 text-zinc-950 shadow-md"
                          : "bg-black/55 text-white hover:bg-black/75"
                      }`}
                    >
                      Aa
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleTool("eraser")}
                      aria-label="Eraser"
                      title="Eraser"
                      className={`flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-md transition ${
                        activeTool === "eraser"
                          ? "bg-amber-400 text-zinc-950 shadow-md"
                          : "bg-black/55 text-white hover:bg-black/75"
                      }`}
                    >
                      <Eraser className="h-4 w-4" />
                    </button>
                    {(lines.length > 0 || texts.length > 0) && (
                      <button
                        type="button"
                        onClick={handleUndo}
                        aria-label="Undo"
                        title="Undo"
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md transition hover:bg-black/75"
                      >
                        <Undo2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4 space-y-1.5">
                  {currentItem.caption && (
                    <p className="text-sm leading-relaxed text-zinc-300">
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
                <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                <p className="mt-3 text-base font-semibold text-zinc-200">
                  You&apos;re all caught up!
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  No pending posts left in your feed. Check the Approved or
                  Activity tabs below.
                </p>
              </div>
            )}
          </section>

          {/* Live voice transcript + center Mic button (pure swipeable — no X / Check buttons) */}
          <div ref={micControlsRef} className="mb-4 flex flex-col items-center gap-2.5">
            {(voice.isListening || voice.fullText || voice.error) && (
              <div className="w-full rounded-2xl border border-zinc-800 bg-zinc-900/90 px-3.5 py-2 text-center text-xs">
                {voice.error ? (
                  <p className="text-red-400">{voice.error}</p>
                ) : (
                  <p className="text-zinc-200">
                    {voice.isListening && (
                      <span className="mr-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-red-500 align-middle" />
                    )}
                    {voice.fullText || "Listening... speak your instructions while doodling"}
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={!currentItem}
                onClick={voice.toggle}
                aria-label={
                  voice.isListening
                    ? "Stop voice instructions"
                    : "Record voice instructions"
                }
                title={
                  voice.isListening
                    ? "Stop voice instructions"
                    : "Speak instructions while doodling"
                }
                className={`flex h-14 w-14 items-center justify-center rounded-full border transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  voice.isListening
                    ? "animate-pulse border-red-400 bg-red-500 text-white shadow-lg shadow-red-500/30"
                    : "border-zinc-700 bg-zinc-900 text-zinc-100 hover:border-amber-400/60 hover:bg-zinc-800"
                }`}
              >
                {voice.isListening ? (
                  <MicOff className="h-6 w-6" />
                ) : (
                  <Mic className="h-6 w-6" />
                )}
              </button>

              {hasDraftFeedback && currentItem && (
                <button
                  type="button"
                  onClick={() => {
                    voice.stop();
                    handleFeedbackSubmit({
                      comment: voice.fullText,
                      lines,
                      texts,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-4 py-2.5 text-xs font-semibold text-zinc-950 shadow-lg transition hover:bg-amber-300"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Send Feedback</span>
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {activeTab === "approved" && (
        <section className="my-4 flex-1 space-y-3 overflow-y-auto">
          <h2 className="text-sm font-semibold text-zinc-200">
            Approved Content ({approvedItems.length})
          </h2>
          {approvedItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-500">
              No approved posts yet. Swipe right on a post in your Feed to
              approve it.
            </div>
          ) : (
            approvedItems.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium uppercase text-zinc-400">
                    {item.platform}
                  </span>
                  <StatusBadge status={item.status} />
                </div>
                <p className="mt-2 font-medium text-zinc-100">{item.title}</p>
              </div>
            ))
          )}
        </section>
      )}

      {activeTab === "activity" && (
        <section className="my-4 flex-1 space-y-3 overflow-y-auto">
          <h2 className="text-sm font-semibold text-zinc-200">
            Recent Activity
          </h2>
          {activity.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-500">
              Your approvals and revision requests will appear here.
            </div>
          ) : (
            activity.map((entry) => (
              <div
                key={entry.id}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-zinc-100">
                    {entry.title}
                  </span>
                  <span className="text-zinc-500">{entry.timestamp}</span>
                </div>
                <p className="mt-1 text-zinc-400">
                  {entry.action === "approved"
                    ? "Approved"
                    : `Changes requested${entry.note ? `: ${entry.note}` : ""}`}
                </p>
              </div>
            ))
          )}
        </section>
      )}

      {activeTab === "profile" && (
        <section className="my-4 flex-1 space-y-4">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
            <h2 className="text-sm font-semibold text-zinc-100">
              Client Workspace
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Signed in via Google OAuth
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Switch Account</span>
              </Link>
            </div>
          </div>
        </section>
      )}

      <nav className="grid grid-cols-4 gap-1 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab("feed")}
          className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium transition ${
            activeTab === "feed"
              ? "bg-zinc-800 text-amber-400"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Flame className="h-4 w-4" />
          <span>Feed</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("approved")}
          className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium transition ${
            activeTab === "approved"
              ? "bg-zinc-800 text-emerald-400"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>Approved</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("activity")}
          className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium transition ${
            activeTab === "activity"
              ? "bg-zinc-800 text-sky-400"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <History className="h-4 w-4" />
          <span>Activity</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("profile")}
          className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium transition ${
            activeTab === "profile"
              ? "bg-zinc-800 text-zinc-100"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <User className="h-4 w-4" />
          <span>Profile</span>
        </button>
      </nav>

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
        initialComment={voice.fullText}
        initialLines={lines}
        initialTexts={texts}
        onClose={() => setAnnotateItem(null)}
        onSubmit={handleFeedbackSubmit}
      />
    </main>
  );
}
