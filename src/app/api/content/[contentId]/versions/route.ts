import { NextResponse, type NextRequest } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { requireAgencyRole } from "@/lib/security/rbac";
import {
  createVersionSchema,
  isValidWorkspaceMediaPath,
  uuidSchema,
} from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ contentId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const guard = await guardApiRequest(request);
  if (!guard.ok) return guard.response;

  const { contentId } = await context.params;
  if (!uuidSchema.safeParse(contentId).success) {
    return NextResponse.json({ error: "Invalid contentId" }, { status: 400 });
  }

  const { supabase } = guard;
  const { data, error } = await supabase
    .from("content_versions")
    .select("*, approvals(*), feedback(*)")
    .eq("content_id", contentId)
    .order("version_number", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ versions: data ?? [] });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const guard = await guardApiRequest(request, createVersionSchema);
  if (!guard.ok) return guard.response;

  const { contentId } = await context.params;
  if (!uuidSchema.safeParse(contentId).success) {
    return NextResponse.json({ error: "Invalid contentId" }, { status: 400 });
  }

  const { supabase, user, data } = guard;

  const { data: contentRow, error: contentError } = await supabase
    .from("content")
    .select("id, agency_id, client_id")
    .eq("id", contentId)
    .maybeSingle();

  if (contentError || !contentRow) {
    return NextResponse.json({ error: "Content not found" }, { status: 404 });
  }

  const rbac = await requireAgencyRole(supabase, user.id, contentRow.agency_id);
  if (!rbac.ok) return rbac.response;

  if (
    !isValidWorkspaceMediaPath(
      data.media_path,
      contentRow.agency_id,
      contentRow.client_id
    )
  ) {
    return NextResponse.json(
      { error: "Invalid media_path for this workspace" },
      { status: 400 }
    );
  }

  const { data: latestVersion } = await supabase
    .from("content_versions")
    .select(
      "version_number, media_path, media_paths, media_type, music_path, music_title, music_start_time"
    )
    .eq("content_id", contentId)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextVersionNumber = (latestVersion?.version_number ?? 0) + 1;

  let nextMediaPath = data.media_path;
  let nextMediaPaths: string[] | null = data.media_paths ?? null;
  let nextMediaType = data.media_type;

  if (
    typeof data.replace_slide_index === "number" &&
    Array.isArray(latestVersion?.media_paths) &&
    latestVersion.media_paths.length > 0
  ) {
    const updatedPaths = [...latestVersion.media_paths];
    if (data.replace_slide_index < updatedPaths.length) {
      updatedPaths[data.replace_slide_index] = data.media_path;
    }
    nextMediaPaths = updatedPaths;
    nextMediaPath = updatedPaths[0] ?? data.media_path;
    nextMediaType = "carousel";
  }

  const { data: version, error: versionError } = await supabase
    .from("content_versions")
    .insert({
      content_id: contentId,
      version_number: nextVersionNumber,
      media_path: nextMediaPath,
      media_paths: nextMediaPaths,
      media_type: nextMediaType,
      music_path: latestVersion?.music_path ?? null,
      music_title: latestVersion?.music_title ?? null,
      music_start_time: latestVersion?.music_start_time ?? 0,
      created_by: user.id,
    })
    .select("*")
    .single();

  if (versionError || !version) {
    return NextResponse.json(
      { error: versionError?.message ?? "Failed to create version" },
      { status: 500 }
    );
  }

  const { data: updatedContent, error: updateError } = await supabase
    .from("content")
    .update({
      current_version_id: version.id,
      status: "resubmitted",
    })
    .eq("id", contentId)
    .select("*")
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  return NextResponse.json(
    { version, content: updatedContent },
    { status: 201 }
  );
}
