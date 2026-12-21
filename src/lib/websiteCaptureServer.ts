import type { createClient } from "@/lib/supabase/server";
import { isR2Configured, uploadBufferToR2 } from "@/lib/r2";

const BLOCKED_HOST_RE =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|169\.254\.169\.254|\[::1\]|0\.0\.0\.0)$/i;

export function isBlockedHostname(hostname: string): boolean {
  return BLOCKED_HOST_RE.test(hostname) || hostname.endsWith(".localhost");
}

/**
 * Lightweight WebP dimension parser (supports VP8, VP8L, VP8X).
 */
function parseWebpDimensions(
  buf: Buffer
): { width: number; height: number } | null {
  if (
    buf.length < 30 ||
    buf.toString("ascii", 0, 4) !== "RIFF" ||
    buf.toString("ascii", 8, 12) !== "WEBP"
  ) {
    return null;
  }

  const chunkType = buf.toString("ascii", 12, 16);
  if (chunkType === "VP8X" && buf.length >= 30) {
    const width = 1 + buf.readUIntLE(24, 3);
    const height = 1 + buf.readUIntLE(27, 3);
    return { width, height };
  }
  if (chunkType === "VP8L" && buf.length >= 25) {
    const bits = buf.readUInt32LE(21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    return { width, height };
  }
  if (chunkType === "VP8 " && buf.length >= 30) {
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return { width, height };
  }
  return null;
}

async function fetchScreenshotOne(
  accessKey: string,
  targetUrl: string,
  viewport: "desktop" | "mobile"
): Promise<{ buffer: Buffer; width: number; height: number }> {
  const apiUrl = new URL("https://api.screenshotone.com/take");
  apiUrl.searchParams.set("access_key", accessKey);
  apiUrl.searchParams.set("url", targetUrl);
  apiUrl.searchParams.set(
    "viewport_width",
    viewport === "desktop" ? "1440" : "390"
  );
  apiUrl.searchParams.set("full_page", "true");
  apiUrl.searchParams.set("full_page_max_height", "10000");
  apiUrl.searchParams.set("format", "webp");
  apiUrl.searchParams.set("image_quality", "75");
  // 2x would make a 10,000px page 20,000px tall, past WebP's 16,383px limit
  apiUrl.searchParams.set(
    "device_scale_factor",
    viewport === "desktop" ? "1" : "1.5"
  );
  apiUrl.searchParams.set("block_ads", "true");
  apiUrl.searchParams.set("block_cookie_banners", "true");
  apiUrl.searchParams.set("block_trackers", "true");
  apiUrl.searchParams.set("block_chats", "true");
  apiUrl.searchParams.set("delay", "0");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35_000);
  try {
    const res = await fetch(apiUrl.toString(), { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`ScreenshotOne returned ${res.status}`);
    }
    const arr = await res.arrayBuffer();
    const buffer = Buffer.from(arr);
    const dims = parseWebpDimensions(buffer);
    return {
      buffer,
      width: dims?.width ?? (viewport === "desktop" ? 1440 : 585),
      height: dims?.height ?? (viewport === "desktop" ? 2400 : 1266),
    };
  } finally {
    clearTimeout(timeout);
  }
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

type CaptureResult =
  | { ok: true; capture: Record<string, unknown> }
  | { ok: false; status: number; error: string };

// So an upload and a review opened right after it don't spend two credits
const running = new Map<string, Promise<CaptureResult>>();

/** Captures the page, stores the image in R2 and records it for the post. */
export function saveWebsiteCapture(
  supabase: Supabase,
  postId: string,
  url: string
): Promise<CaptureResult> {
  const existing = running.get(postId);
  if (existing) return existing;
  const task = capture(supabase, postId, url).finally(() =>
    running.delete(postId)
  );
  running.set(postId, task);
  return task;
}

async function capture(
  supabase: Supabase,
  postId: string,
  url: string
): Promise<CaptureResult> {
  const accessKey = process.env.SCREENSHOTONE_ACCESS_KEY;
  if (!accessKey) {
    return {
      ok: false,
      status: 503,
      error:
        "SCREENSHOTONE_ACCESS_KEY is not configured. Add it to your environment variables to enable automatic full-page captures.",
    };
  }
  if (!isR2Configured()) {
    return { ok: false, status: 503, error: "Cloudflare R2 is not configured." };
  }

  console.log(`[website-capture] capturing ${postId} ${url}`);
  try {
    // Mobile only (1 credit instead of 2), kept permanently in R2
    const mobile = await fetchScreenshotOne(accessKey, url, "mobile");
    const upload = await uploadBufferToR2(
      `website-captures/${postId}/mobile-${Date.now()}.webp`,
      mobile.buffer,
      "image/webp"
    );
    const payload = {
      post_id: postId,
      source_url: url,
      desktop_image_url: null,
      desktop_width: null,
      desktop_height: null,
      mobile_image_url: upload.publicUrl,
      mobile_width: mobile.width,
      mobile_height: mobile.height,
      captured_at: new Date().toISOString(),
    };
    const { error } = await supabase
      .from("website_captures")
      .upsert(payload, { onConflict: "post_id" });
    if (error) {
      console.error(`[website-capture] ${postId} save failed: ${error.message}`);
      return { ok: false, status: 500, error: error.message };
    }
    console.log(`[website-capture] ${postId} saved`);
    return { ok: true, capture: payload };
  } catch (err) {
    console.error(`[website-capture] ${postId} failed: ${String(err)}`);
    return {
      ok: false,
      status: 502,
      error:
        err instanceof Error ? err.message : "Failed to capture website preview.",
    };
  }
}
