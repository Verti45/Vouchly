import { NextResponse, type NextRequest } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { createSignedReadUrlSchema } from "@/lib/validation/schemas";
import { getR2PublicUrl, isR2MediaPath } from "@/lib/r2";

export async function POST(request: NextRequest) {
  const guard = await guardApiRequest(request, createSignedReadUrlSchema, {
    rateLimit: { limit: 300, windowMs: 60_000 },
  });
  if (!guard.ok) return guard.response;

  const { supabase, data } = guard;

  // Verify the caller has RLS access to a content_versions row referencing this media_path
  const { data: version, error: versionError } = await supabase
    .from("content_versions")
    .select("id")
    .or(
      `media_path.eq."${data.media_path}",media_paths.cs.{"${data.media_path}"},music_path.eq."${data.media_path}"`
    )
    .limit(1)
    .maybeSingle();

  if (versionError || !version) {
    return NextResponse.json({ error: "Media not found" }, { status: 404 });
  }

  if (isR2MediaPath(data.media_path)) {
    return NextResponse.json({ signed_url: getR2PublicUrl(data.media_path) });
  }

  const { data: signed, error } = await supabase.storage
    .from("content-media")
    .createSignedUrl(data.media_path, data.expires_in);

  if (error || !signed) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create signed URL" },
      { status: 500 }
    );
  }

  return NextResponse.json({ signed_url: signed.signedUrl });
}
