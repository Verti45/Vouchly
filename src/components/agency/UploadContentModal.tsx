"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { X, Upload, Loader2, Plus, Image as ImageIcon, Film, Lock, Play, Pause, Globe } from "lucide-react";
import type { ClientWorkspace, SocialPlatform } from "@/types/database";
import { compressImageForUpload } from "@/lib/compressImage";
import { compressVideoForUpload } from "@/lib/compressVideo";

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
    plannedPostTime: string;
    file: File | null;
    files?: File[];
    websiteUrl?: string;
    musicFile?: File | null;
    musicStartTime?: number;
  }) => Promise<void> | void;
}

const PLATFORMS: { value: SocialPlatform; label: string }[] = [
  { value: "instagram", label: "Instagram" },
  { value: "website", label: "Website" },
  { value: "blog", label: "Blog" },
  { value: "youtube", label: "YouTube" },
  { value: "tiktok", label: "TikTok" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "facebook", label: "Facebook" },
  { value: "x", label: "X (Twitter)" },
];

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, "0")}`;
}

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
  const [plannedPostTime, setPlannedPostTime] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [musicFile, setMusicFile] = useState<File | null>(null);
  const [musicDuration, setMusicDuration] = useState(0);
  const [musicStartTime, setMusicStartTime] = useState(0);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const [dragSlideIdx, setDragSlideIdx] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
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
    if (!open) {
      setClientId(lockedClient?.id ?? clients[0]?.id ?? "");
      setTitle("");
      setCaption("");
      setPlannedPostDate("");
      setPlannedPostTime("");
      setFile(null);
      setFiles([]);
      setMusicFile(null);
      setMusicDuration(0);
      setMusicStartTime(0);
      setMusicPlaying(false);
      setErrorMsg(null);
      setVideoProgress(null);
      return;
    }
    if (initialDate) {
      setPlannedPostDate(initialDate);
    }
    if (initialFile) {
      if (
        initialFile.type.startsWith("image/") ||
        initialFile.type.startsWith("video/") ||
        initialFile.type.startsWith("audio/")
      ) {
        setErrorMsg(null);
        setFile(initialFile);
      } else {
        setErrorMsg("Only image, video, or audio files are supported.");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialDate, initialFile]);

  const previewUrl = useMemo(() => {
    if (!file) return null;
    return URL.createObjectURL(file);
  }, [file]);

  const musicPreviewUrl = useMemo(() => {
    if (!musicFile) return null;
    return URL.createObjectURL(musicFile);
  }, [musicFile]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!open) return null;

  function applySelectedFiles(selectedList: FileList | File[] | null) {
    if (!selectedList) return;
    const arr = Array.from(selectedList);
    if (arr.length === 0) return;

    const valid = arr.filter(
      (f) =>
        f.type.startsWith("image/") ||
        f.type.startsWith("video/") ||
        f.type.startsWith("audio/")
    );
    if (valid.length === 0) {
      setErrorMsg("Only image, video, or audio files are supported.");
      return;
    }
    setErrorMsg(null);
    if (valid.length > 1) {
      const imagesOnly = valid.filter((f) => f.type.startsWith("image/"));
      const next = imagesOnly.length > 0 ? imagesOnly : [valid[0]];
      setFiles(next);
      setFile(next[0]);
      return;
    }
    setFiles([valid[0]]);
    setFile(valid[0]);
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

    if (platform === "website") {
      const rawUrl = websiteUrl.trim();
      const normalizedUrl = /^https?:\/\//i.test(rawUrl)
        ? rawUrl
        : rawUrl
          ? `https://${rawUrl}`
          : "";
      let parsed: URL | null = null;
      try {
        if (normalizedUrl) parsed = new URL(normalizedUrl);
      } catch {
        parsed = null;
      }
      if (!parsed || (parsed.protocol !== "https:" && parsed.protocol !== "http:")) {
        setErrorMsg("Please enter a valid website URL (e.g. https://example.com).");
        return;
      }
      const finalTitle = title.trim() || parsed.hostname.replace(/^www\./, "");
      setSubmitting(true);
      setErrorMsg(null);
      try {
        await onSubmit({
          clientId,
          title: finalTitle,
          caption: caption.trim(),
          platform,
          plannedPostDate,
          plannedPostTime,
          file: null,
          websiteUrl: parsed.toString(),
        });
        setTitle("");
        setCaption("");
        setPlannedPostDate("");
        setPlannedPostTime("");
        setWebsiteUrl("");
        onClose();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Failed to save website link.");
      } finally {
        setSubmitting(false);
      }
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
    setVideoProgress(null);
    try {
      const processedFile = file.type.startsWith("video/")
        ? await compressVideoForUpload(file, {
            onProgress: (pct) => setVideoProgress(pct),
          })
        : await compressImageForUpload(file);
      setVideoProgress(null);

      const compressedFiles =
        files.length > 0
          ? await Promise.all(files.map((f) => compressImageForUpload(f)))
          : files;

      await onSubmit({
        clientId,
        title: finalTitle,
        caption: caption.trim(),
        platform,
        plannedPostDate,
        plannedPostTime,
        file: processedFile,
        files: compressedFiles,
        musicFile,
        musicStartTime: musicFile ? musicStartTime : undefined,
      });
      setTitle("");
      setCaption("");
      setPlannedPostDate("");
      setPlannedPostTime("");
      setFile(null);
      setFiles([]);
      setMusicFile(null);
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

          {/* Mode Switcher: Upload Media vs Website URL */}
          <div className="grid grid-cols-2 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
            <button
              type="button"
              onClick={() => {
                setPlatform("instagram");
                setErrorMsg(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                platform !== "website"
                  ? "bg-amber-400 text-zinc-950"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload Media</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPlatform("website");
                setErrorMsg(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                platform === "website"
                  ? "bg-amber-400 text-zinc-950"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Website URL</span>
            </button>
          </div>

          {/* Drag-and-Drop Media Zone with Live Preview (or Website URL Input) */}
          {platform === "website" ? (
            <div className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4">
              <label
                htmlFor="website-url-input"
                className="flex items-center gap-2 text-xs font-medium text-zinc-200"
              >
                <Globe className="h-4 w-4 text-amber-400" />
                <span>Website URL</span>
              </label>
              <input
                id="website-url-input"
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://example.com"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/60 focus:outline-none"
              />
            </div>
          ) : (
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
                applySelectedFiles(e.dataTransfer.files);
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
                        playsInline
                        preload="metadata"
                        className="max-h-44 w-auto object-contain"
                      />
                    ) : file.type.startsWith("audio/") ? (
                      <audio
                        src={previewUrl}
                        controls
                        preload="metadata"
                        className="w-full max-w-sm p-3"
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
                    <span className="truncate max-w-[240px]">
                      {files.length > 1
                        ? `${files.length} images selected (Carousel)`
                        : file.name}
                    </span>
                    <span className="text-zinc-500">· Click to change</span>
                  </div>
                  {files.length > 1 && (
                    <div
                      className="flex gap-1.5 overflow-x-auto pt-1"
                      onClick={(e) => e.preventDefault()}
                    >
                      {files.map((f, idx) => (
                        <div
                          key={`${f.name}-${idx}`}
                          draggable
                          onDragStart={(e) => {
                            e.stopPropagation();
                            setDragSlideIdx(idx);
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (dragSlideIdx === null || dragSlideIdx === idx) {
                              setDragSlideIdx(null);
                              return;
                            }
                            const next = [...files];
                            const [moved] = next.splice(dragSlideIdx, 1);
                            next.splice(idx, 0, moved);
                            setFiles(next);
                            setFile(next[0] ?? null);
                            setDragSlideIdx(null);
                          }}
                          onDragEnd={() => setDragSlideIdx(null)}
                          title="Drag to reorder slide"
                          className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border bg-zinc-900 cursor-grab active:cursor-grabbing transition ${
                            dragSlideIdx === idx
                              ? "border-amber-400 opacity-60 scale-95"
                              : "border-zinc-700 hover:border-zinc-500"
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={URL.createObjectURL(f)}
                            alt={f.name}
                            className="h-full w-full object-cover pointer-events-none"
                          />
                          <span className="absolute left-0.5 bottom-0.5 rounded bg-black/75 px-1 text-[9px] font-semibold text-white">
                            {idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const next = files.filter((_, i) => i !== idx);
                              setFiles(next);
                              setFile(next[0] ?? null);
                            }}
                            className="absolute right-0.5 top-0.5 rounded-full bg-black/75 p-0.5 text-white hover:bg-red-600 cursor-pointer"
                            aria-label={`Remove slide ${idx + 1}`}
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5 py-2">
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/15 text-amber-400">
                    <Upload className="h-4 w-4" />
                  </div>
                  <p className="text-xs font-medium text-zinc-200">
                    Drag &amp; drop image, video, or audio here, or{" "}
                    <span className="text-amber-400 underline">browse</span>
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    MP4, MOV, MP3, WAV, PNG, JPG, WebP
                  </p>
                </div>
              )}
              <input
                type="file"
                accept="image/*,video/*,audio/*"
                multiple
                className="hidden"
                onChange={(e) => applySelectedFiles(e.target.files)}
              />
            </label>
            {musicFile && (
              <div className="mt-2 rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2.5 space-y-2">
                <audio
                  ref={musicAudioRef}
                  src={musicPreviewUrl ?? undefined}
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur)) setMusicDuration(dur);
                    setMusicStartTime(0);
                  }}
                  onEnded={() => setMusicPlaying(false)}
                />
                <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                  <button
                    type="button"
                    onClick={() => {
                      const audio = musicAudioRef.current;
                      if (!audio) return;
                      if (musicPlaying) {
                        audio.pause();
                        setMusicPlaying(false);
                      } else {
                        audio.currentTime = musicStartTime;
                        void audio.play();
                        setMusicPlaying(true);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-2.5 py-1 text-amber-300 hover:bg-amber-500/25 transition-colors"
                  >
                    {musicPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    {musicPlaying ? "Pause" : "Preview"}
                  </button>
                  <span>
                    Start at <strong className="text-zinc-200">{formatTime(musicStartTime)}</strong>
                    {musicDuration > 0 ? ` / ${formatTime(musicDuration)}` : ""}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, Math.floor(musicDuration))}
                  step={1}
                  value={musicStartTime}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setMusicStartTime(next);
                    if (musicAudioRef.current) {
                      musicAudioRef.current.currentTime = next;
                    }
                  }}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>
            )}
          </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Post Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Music <span className="text-zinc-500">(optional)</span>
            </label>
            <label
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const dropped = Array.from(e.dataTransfer.files || []).find((f) =>
                  f.type.startsWith("audio/")
                );
                if (dropped) {
                  setMusicFile(dropped);
                }
              }}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-zinc-700 bg-zinc-950/70 px-3 py-2.5 text-xs text-zinc-400 transition-colors hover:border-amber-500/60 hover:text-zinc-200"
            >
              <span className="truncate">
                {musicFile ? (
                  <span className="text-amber-300 font-medium">{musicFile.name}</span>
                ) : (
                  <>
                    Drag &amp; drop a song here, or{" "}
                    <span className="text-amber-400 underline">browse</span> (MP3, WAV, M4A)
                  </>
                )}
              </span>
              {musicFile && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setMusicFile(null);
                  }}
                  className="shrink-0 rounded-md px-1.5 py-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                  title="Remove music"
                >
                  ✕
                </button>
              )}
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const picked = e.target.files?.[0];
                  if (picked && picked.type.startsWith("audio/")) {
                    setMusicFile(picked);
                  }
                  e.target.value = "";
                }}
              />
            </label>
            {musicFile && (
              <div className="mt-2 rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2.5 space-y-2">
                <audio
                  ref={musicAudioRef}
                  src={musicPreviewUrl ?? undefined}
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur)) setMusicDuration(dur);
                    setMusicStartTime(0);
                  }}
                  onEnded={() => setMusicPlaying(false)}
                />
                <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                  <button
                    type="button"
                    onClick={() => {
                      const audio = musicAudioRef.current;
                      if (!audio) return;
                      if (musicPlaying) {
                        audio.pause();
                        setMusicPlaying(false);
                      } else {
                        audio.currentTime = musicStartTime;
                        void audio.play();
                        setMusicPlaying(true);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-2.5 py-1 text-amber-300 hover:bg-amber-500/25 transition-colors"
                  >
                    {musicPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    {musicPlaying ? "Pause" : "Preview"}
                  </button>
                  <span>
                    Start at <strong className="text-zinc-200">{formatTime(musicStartTime)}</strong>
                    {musicDuration > 0 ? ` / ${formatTime(musicDuration)}` : ""}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, Math.floor(musicDuration))}
                  step={1}
                  value={musicStartTime}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setMusicStartTime(next);
                    if (musicAudioRef.current) {
                      musicAudioRef.current.currentTime = next;
                    }
                  }}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>
            )}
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

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Planned Post Time (Philippine time)
            </label>
            <input
              type="time"
              value={plannedPostTime}
              required={Boolean(plannedPostDate)}
              onChange={(e) => setPlannedPostTime(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Caption / Notes (optional)
            </label>
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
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
                  <span>
                    {videoProgress !== null
                      ? `Compressing video (${videoProgress}%)...`
                      : platform === "website"
                        ? "Preparing preview..."
                        : "Uploading..."}
                  </span>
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
