import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { guardApiRequest } from "@/lib/security/guard";
import { isSafeWebsiteUrl } from "@/lib/validation/schemas";
import { isR2Configured, uploadBufferToR2 } from "@/lib/r2";

const captureRequestSchema = z.object({
  url: z.string().trim().min(1).max(2048),
  postId: z.string().uuid(),
});

const BLOCKED_HOST_RE =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|169\.254\.169\.254|\[::1\]|0\.0\.0\.0)$/i;

function isBlockedHostname(hostname: string): boolean {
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

export async function GET(request: NextRequest) {
  const guard = await guardApiRequest(request, undefined, {
    rateLimit: { limit: 120, windowMs: 60_000 },
  });
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(request.url);
  const postId = searchParams.get("postId")?.trim() ?? "";
  if (!z.string().uuid().safeParse(postId).success) {
    return NextResponse.json({ error: "Invalid postId" }, { status: 400 });
  }

  const { data: capture, error } = await guard.supabase
    .from("website_captures")
    .select("*")
    .eq("post_id", postId)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ capture: capture ?? null });
}

export async function POST(request: NextRequest) {
  const guard = await guardApiRequest(request, captureRequestSchema, {
    rateLimit: { limit: 20, windowMs: 60_000 },
  });
  if (!guard.ok) return guard.response;

  const { supabase, user, data } = guard;
  console.log(`[website-capture] requested ${data.postId} ${data.url}`);

  if (!isSafeWebsiteUrl(data.url)) {
    return NextResponse.json(
      { error: "Invalid website URL. Use http:// or https://." },
      { status: 400 }
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(data.url);
  } catch {
    return NextResponse.json({ error: "Invalid website URL" }, { status: 400 });
  }

  if (isBlockedHostname(parsed.hostname)) {
    return NextResponse.json(
      { error: "Local or private URLs are not allowed" },
      { status: 400 }
    );
  }

  // Verify caller has RLS access to the post
  const { data: postRow, error: postError } = await supabase
    .from("content")
    .select("id, agency_id")
    .eq("id", data.postId)
    .maybeSingle();

  if (postError || !postRow) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  // Only the agency can save a capture (RLS), so don't spend a credit for anyone else
  const { data: member } = await supabase
    .from("agency_members")
    .select("user_id")
    .eq("agency_id", postRow.agency_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!member) {
    console.warn(`[website-capture] ${data.postId}: caller is not agency`);
    return NextResponse.json(
      { error: "Only the agency can capture a website" },
      { status: 403 }
    );
  }

  // One-time capture guard: if already saved in R2/Supabase, return it permanently (0 API credits)
  const { data: existingCapture } = await supabase
    .from("website_captures")
    .select("*")
    .eq("post_id", data.postId)
    .maybeSingle();

  if (
    existingCapture?.mobile_image_url ||
    existingCapture?.desktop_image_url
  ) {
    return NextResponse.json({ capture: existingCapture, cached: true });
  }

  const accessKey = process.env.SCREENSHOTONE_ACCESS_KEY;
  if (!accessKey) {
    return NextResponse.json(
      {
        error:
          "SCREENSHOTONE_ACCESS_KEY is not configured. Add it to your environment variables to enable automatic full-page captures.",
      },
      { status: 503 }
    );
  }

  if (!isR2Configured()) {
    return NextResponse.json(
      { error: "Cloudflare R2 is not configured." },
      { status: 503 }
    );
  }

  try {
    const ts = Date.now();
    // Capture mobile only (1 credit instead of 2) and persist permanently in R2
    const mobile = await fetchScreenshotOne(
      accessKey,
      parsed.toString(),
      "mobile"
    );

    const mobileUpload = await uploadBufferToR2(
      `website-captures/${data.postId}/mobile-${ts}.webp`,
      mobile.buffer,
      "image/webp"
    );

    const payload = {
      post_id: data.postId,
      source_url: parsed.toString(),
      desktop_image_url: null,
      desktop_width: null,
      desktop_height: null,
      mobile_image_url: mobileUpload.publicUrl,
      mobile_width: mobile.width,
      mobile_height: mobile.height,
      captured_at: new Date().toISOString(),
    };

    const { error: dbError } = await supabase
      .from("website_captures")
      .upsert(payload, { onConflict: "post_id" });

    if (dbError) {
      console.error(`[website-capture] ${data.postId} save failed: ${dbError.message}`);
      return NextResponse.json(
        { error: dbError.message, capture: payload },
        { status: 500 }
      );
    }

    console.log(`[website-capture] ${data.postId} saved`);
    return NextResponse.json({ capture: payload }, { status: 201 });
  } catch (err) {
    console.error(`[website-capture] ${data.postId} failed: ${String(err)}`);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to capture website preview.",
      },
      { status: 502 }
    );
  }
}
