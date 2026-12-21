import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { guardApiRequest } from "@/lib/security/guard";
import { isSafeWebsiteUrl } from "@/lib/validation/schemas";
import {
  isBlockedHostname,
  saveWebsiteCapture,
} from "@/lib/websiteCaptureServer";

const captureRequestSchema = z.object({
  url: z.string().trim().min(1).max(2048),
  postId: z.string().uuid(),
});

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

  const result = await saveWebsiteCapture(supabase, data.postId, parsed.toString());
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ capture: result.capture }, { status: 201 });
}
