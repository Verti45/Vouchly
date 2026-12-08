"use client";

import { useEffect, useMemo, useState } from "react";
import { X, Upload, Loader2, Plus, Image as ImageIcon, Film, Lock } from "lucide-react";
import type { ClientWorkspace, SocialPlatform } from "@/types/database";

interface UploadContentModalProps {
  open: boolean;
  clients: ClientWorkspace[];
  lockedClient?: ClientWorkspace | null;
  initialDate?: string | null;
  initialFile?: File | null;
  onClose: () => void;
  onCreateClient?: (name: string) => Promise<ClientWorkspace | null>;
  onSubmit: (payload: {
    clientId: string;
    title: string;
    caption: string;
    platform: SocialPlatform;
    plannedPostDate: string;
    file: File | null;
  }) => Promise<void> | void;
}

const PLATFORMS: { value: SocialPlatform; label: string }[] = [
  { value: "instagram", label: "Instagram" },
  { value: "blog", label: "Blog" },
  { value: "youtube", label: "YouTube" },
  { value: "tiktok", label: "TikTok" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "facebook", label: "Facebook" },
  { value: "x", label: "X (Twitter)" },
];

function filenameToTitle(filename: string): string {
  const withoutExt = filename.replace(/\.[^/.]+$/, "");
  return withoutExt.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
}

export function UploadContentModal({
  open,
  clients,
  lockedClient,
  initialDate,
  initialFile,
  onClose,
  onCreateClient,
  onSubmit,
}: UploadContentModalProps) {
  const [clientId, setClientId] = useState(lockedClient?.id ?? clients[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [platform, setPlatform] = useState<SocialPlatform>("instagram");
  const [plannedPostDate, setPlannedPostDate] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [addingClient, setAddingClient] = useState(false);
  const [newClientName, setNewClientName] = useState("");
  const [creatingClient, setCreatingClient] = useState(false);

  useEffect(() => {
    if (lockedClient) {
      setClientId(lockedClient.id);
      return;
    }
    if (!clientId && clients.length > 0) {
      setClientId(clients[0].id);
    }
  }, [lockedClient, clients, clientId]);

  useEffect(() => {
    if (!open) return;
    if (initialDate) {
      setPlannedPostDate(initialDate);
    }
    if (initialFile) {
      if (
        initialFile.type.startsWith("image/") ||
        initialFile.type.startsWith("video/")
      ) {
        setErrorMsg(null);
        setFile(initialFile);
        if (!title.trim()) {
          setTitle(filenameToTitle(initialFile.name));
        }
      } else {
        setErrorMsg("Only image or video files are supported.");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialDate, initialFile]);

  const previewUrl = useMemo(() => {
    if (!file) return null;
    return URL.createObjectURL(file);
  }, [file]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!open) return null;

  function applySelectedFile(selected: File | null) {
    if (!selected) return;
    if (!selected.type.startsWith("image/") && !selected.type.startsWith("video/")) {
      setErrorMsg("Only image or video files are supported.");
      return;
    }
    setErrorMsg(null);
    setFile(selected);
    if (!title.trim()) {
      setTitle(filenameToTitle(selected.name));
    }
  }

  async function handleQuickCreateClient() {
    const trimmed = newClientName.trim();
    if (!trimmed || !onCreateClient) return;
    setCreatingClient(true);
    setErrorMsg(null);
    try {
      const created = await onCreateClient(trimmed);
      if (created) {
        setClientId(created.id);
        setNewClientName("");
        setAddingClient(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create client.");
    } finally {
      setCreatingClient(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!clientId) {
      setErrorMsg("Please select or create a client workspace first.");
      return;
    }
    if (!file) {
      setErrorMsg("Please drop or select an image or video file.");
      return;
    }
    const finalTitle = title.trim() || filenameToTitle(file.name);
    if (!finalTitle) {
      setErrorMsg("Please enter a post title.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onSubmit({
        clientId,
        title: finalTitle,
        caption: caption.trim(),
        platform,
        plannedPostDate,
        file,
      });
      setTitle("");
      setCaption("");
      setPlannedPostDate("");
      setFile(null);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to upload content.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-5 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-zinc-50">
              Upload Content
            </h2>
            <p className="text-xs text-zinc-400">
              Drop media, pick a client, and send for approval.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Drag-and-Drop Media Zone with Live Preview */}
          <div>
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const dropped = e.dataTransfer.files?.[0] ?? null;
                applySelectedFile(dropped);
              }}
              className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-4 text-center transition cursor-pointer ${
                dragOver
                  ? "border-amber-400 bg-amber-400/10"
                  : "border-zinc-800 bg-zinc-950/60 hover:border-zinc-700"
              }`}
            >
              {file && previewUrl ? (
                <div className="w-full space-y-2">
                  <div className="relative mx-auto max-h-44 overflow-hidden rounded-xl border border-zinc-800 bg-black flex items-center justify-center">
                    {file.type.startsWith("video/") ? (
                      <video
                        src={previewUrl}
                        controls
                        className="max-h-44 w-auto object-contain"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={previewUrl}
                        alt={file.name}
                        className="max-h-44 w-auto object-contain"
                      />
                    )}
                  </div>
                  <div className="flex items-center justify-center gap-2 text-xs text-zinc-300">
                    {file.type.startsWith("video/") ? (
                      <Film className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <ImageIcon className="h-3.5 w-3.5 text-amber-400" />
                    )}
                    <span className="truncate max-w-[240px]">{file.name}</span>
                    <span className="text-zinc-500">· Click to change</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5 py-2">
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/15 text-amber-400">
                    <Upload className="h-4 w-4" />
                  </div>
                  <p className="text-xs font-medium text-zinc-200">
                    Drag &amp; drop image or video here, or{" "}
                    <span className="text-amber-400 underline">browse</span>
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    MP4, MOV, PNG, JPG, WebP
                  </p>
                </div>
              )}
              <input
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={(e) =>
                  applySelectedFile(e.target.files?.[0] ?? null)
                }
              />
            </label>
          </div>

          {/* Client Workspace Selector + Quick Inline Add (or Locked Active Client) */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="block text-xs font-medium text-zinc-300">
                Client Workspace
              </label>
              {!lockedClient && onCreateClient && (
                <button
                  type="button"
                  onClick={() => setAddingClient((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>{addingClient ? "Cancel" : "New Client"}</span>
                </button>
              )}
            </div>

            {lockedClient ? (
              <div
                aria-label={`Locked client workspace: ${lockedClient.name}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2.5 text-sm text-zinc-100 select-none"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  <span className="truncate font-medium">{lockedClient.name}</span>
                </span>
                <span className="shrink-0 rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                  Locked
                </span>
              </div>
            ) : addingClient ? (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  placeholder="Client name (e.g. Lumina Skincare)"
                  className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleQuickCreateClient()}
                  disabled={creatingClient || !newClientName.trim()}
                  className="rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
                >
                  {creatingClient ? "Adding..." : "Add"}
                </button>
              </div>
            ) : (
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                required
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              >
                {clients.length === 0 ? (
                  <option value="">No client workspaces yet — click + New Client</option>
                ) : (
                  clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Post Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Auto-filled from filename, or type a title"
              required
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Platform
              </label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              >
                {PLATFORMS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Planned Post Date
              </label>
              <input
                type="date"
                value={plannedPostDate}
                onChange={(e) => setPlannedPostDate(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Caption / Notes (optional)
            </label>
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add post copy or context for the client..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400 cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Uploading...</span>
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" />
                  <span>Submit for Approval</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
