import { NextResponse, type NextRequest } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { createFeedbackSchema, uuidSchema } from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ contentId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const guard = await guardApiRequest(request);
  if (!guard.ok) return guard.response;

  const { contentId } = await context.params;
  if (!uuidSchema.safeParse(contentId).success) {
    return NextResponse.json({ error: "Invalid contentId" }, { status: 400 });
  }

  const { supabase } = guard;
  const { searchParams } = new URL(request.url);
  const versionId = searchParams.get("version_id");

  let query = supabase
    .from("feedback")
    .select("*, profiles(id, email, full_name, avatar_url)")
    .eq("content_id", contentId)
    .order("created_at", { ascending: true });

  if (versionId) {
    if (!uuidSchema.safeParse(versionId).success) {
      return NextResponse.json({ error: "Invalid version_id" }, { status: 400 });
    }
    query = query.eq("version_id", versionId);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Attach short-lived signed URLs for any voice note recordings
  const enriched = await Promise.all(
    (data ?? []).map(async (row) => {
      if (!row.voice_note_path) {
        return { ...row, voice_note_url: null };
      }
      const { data: signed } = await supabase.storage
        .from("feedback-audio")
        .createSignedUrl(row.voice_note_path, 3600);
      return { ...row, voice_note_url: signed?.signedUrl ?? null };
    })
  );

  return NextResponse.json({ feedback: enriched });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const guard = await guardApiRequest(request, createFeedbackSchema);
  if (!guard.ok) return guard.response;

  const { contentId } = await context.params;
  if (!uuidSchema.safeParse(contentId).success) {
    return NextResponse.json({ error: "Invalid contentId" }, { status: 400 });
  }

  const { supabase, user, data } = guard;

  const { data: versionRow, error: versionError } = await supabase
    .from("content_versions")
    .select("id")
    .eq("id", data.version_id)
    .eq("content_id", contentId)
    .maybeSingle();

  if (versionError || !versionRow) {
    return NextResponse.json(
      { error: "Version not found for this content" },
      { status: 404 }
    );
  }

  const { data: feedback, error } = await supabase
    .from("feedback")
    .insert({
      content_id: contentId,
      version_id: data.version_id,
      user_id: user.id,
      comment: data.comment,
      annotation_data: data.annotation_data ?? null,
      voice_note_path: data.voice_note_path ?? null,
      voice_note_duration_sec: data.voice_note_duration_sec ?? null,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }

  return NextResponse.json({ feedback }, { status: 201 });
}
