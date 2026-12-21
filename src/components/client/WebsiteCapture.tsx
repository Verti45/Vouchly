"use client";

import { useEffect, useState } from "react";
import { Globe } from "lucide-react";

/** Marks on a website are stored in this page width, so they line up on any screen. */
export const WEBSITE_PAGE_WIDTH = 390;

const captureCache = new Map<string, string>();
const inFlight = new Map<string, Promise<string | null>>();

const STORAGE_PREFIX = "vouchly_capture:";

function readCache(postId: string): string | null {
  const hit = captureCache.get(postId);
  if (hit) return hit;
  try {
    return window.localStorage.getItem(STORAGE_PREFIX + postId);
  } catch {
    return null;
  }
}

function writeCache(postId: string, imageUrl: string) {
  captureCache.set(postId, imageUrl);
  try {
    window.localStorage.setItem(STORAGE_PREFIX + postId, imageUrl);
  } catch {}
}

interface CaptureResponse {
  capture?: { mobile_image_url?: string; desktop_image_url?: string } | null;
}

function pickImage(json: CaptureResponse): string | null {
  return (
    json.capture?.mobile_image_url || json.capture?.desktop_image_url || null
  );
}

async function fetchSavedCapture(postId: string): Promise<string | null> {
  const res = await fetch(
    `/api/website-capture?postId=${encodeURIComponent(postId)}`
  );
  if (!res.ok) return null;
  const image = pickImage((await res.json()) as CaptureResponse);
  if (image) writeCache(postId, image);
  return image;
}

/** Downloads a saved capture before the post is opened, so it shows at once. */
export async function preloadWebsiteCapture(postId: string) {
  const imageUrl =
    readCache(postId) ?? (await fetchSavedCapture(postId).catch(() => null));
  if (imageUrl) new window.Image().src = imageUrl;
}

/**
 * Waits for the capture the server is already making. Costs no credits.
 * Resolves false if it still isn't saved after about a minute.
 */
export async function waitForWebsiteCapture(postId: string): Promise<boolean> {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    await new Promise((resolve) => window.setTimeout(resolve, 2000));
    if (await fetchSavedCapture(postId).catch(() => null)) return true;
  }
  return false;
}

/**
 * Takes and saves the capture (agency only). The server returns the saved one
 * if it already exists, so calling this again costs nothing.
 */
export function requestWebsiteCapture(
  postId: string,
  url: string
): Promise<string | null> {
  const cached = readCache(postId);
  if (cached) return Promise.resolve(cached);
  const running = inFlight.get(postId);
  if (running) return running;

  const task = fetch("/api/website-capture", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, postId }),
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const image = pickImage((await res.json()) as CaptureResponse);
      if (image) writeCache(postId, image);
      return image;
    })
    .catch(() => null)
    .finally(() => inFlight.delete(postId));

  inFlight.set(postId, task);
  return task;
}

/** Reads the saved capture. With `poll`, keeps checking until it is ready. */
export function useWebsiteCapture(postId: string, poll = false) {
  const [result, setResult] = useState<{
    postId: string;
    imageUrl: string | null;
  } | null>(null);

  useEffect(() => {
    if (readCache(postId)) return;
    let active = true;
    let timer: number | undefined;
    const check = async () => {
      const imageUrl = await fetchSavedCapture(postId).catch(() => null);
      if (!active) return;
      setResult({ postId, imageUrl });
      if (!imageUrl && poll) timer = window.setTimeout(check, 3000);
    };
    void check();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [postId, poll]);

  const current = result?.postId === postId ? result : null;
  const imageUrl = readCache(postId) ?? current?.imageUrl ?? null;
  return { imageUrl, checked: imageUrl !== null || current !== null };
}

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Card thumbnail: the saved capture, or a placeholder. Never loads the live site. */
export function WebsiteThumbnail({
  postId,
  url,
  title,
}: {
  postId: string;
  url: string;
  title: string;
}) {
  const { imageUrl } = useWebsiteCapture(postId);

  if (imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={imageUrl}
        alt={title}
        loading="lazy"
        decoding="async"
        draggable={false}
        className="pointer-events-none h-full w-full object-cover object-top"
      />
    );
  }

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#1D3457] px-2 text-white">
      <Globe className="h-6 w-6 text-white/80" />
      <span className="max-w-full truncate text-[10px] font-medium text-white/80">
        {hostnameOf(url)}
      </span>
    </div>
  );
}
