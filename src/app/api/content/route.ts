import { NextResponse, type NextRequest, after } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { requireAgencyRole } from "@/lib/security/rbac";
import {
  createContentSchema,
  isSafeWebsiteUrl,
  isValidWorkspaceMediaPath,
  uuidSchema,
} from "@/lib/validation/schemas";
import {
  isBlockedHostname,
  saveWebsiteCapture,
} from "@/lib/websiteCaptureServer";

const VALID_STATUSES = new Set([
  "pending",
  "approved",
  "changes_requested",
  "resubmitted",
]);

export async function GET(request: NextRequest) {
  const guard = await guardApiRequest(request);
  if (!guard.ok) return guard.response;

  const { supabase, user } = guard;
  const { searchParams } = new URL(request.url);
  const clientId = searchParams.get("client_id");
  const status = searchParams.get("status");
  const scope = searchParams.get("scope");

  let query = supabase
    .from("content")
    .select(
      "*, current_version:content_versions!content_current_version_fkey(*)"
    )
    .order("created_at", { ascending: false });

  if (scope === "client") {
    const { data: memberships, error: membershipError } = await supabase
      .from("client_members")
      .select("client_id")
      .eq("user_id", user.id);

    if (membershipError) {
      return NextResponse.json(
        { error: membershipError.message },
        { status: 500 }
      );
    }

    const clientIds = (memberships ?? []).map((m) => m.client_id);
    if (clientIds.length === 0) {
      return NextResponse.json({ content: [] });
    }
    query = query.in("client_id", clientIds);
  }

  if (clientId) {
    if (!uuidSchema.safeParse(clientId).success) {
      return NextResponse.json({ error: "Invalid client_id" }, { status: 400 });
    }
    query = query.eq("client_id", clientId);
  }

  if (status) {
    const statuses = status.split(",").filter((s) => VALID_STATUSES.has(s));
    if (statuses.length === 0) {
      return NextResponse.json({ error: "Invalid status filter" }, { status: 400 });
    }
    query = query.in("status", statuses);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ content: data ?? [] });
}

export async function POST(request: NextRequest) {
  const guard = await guardApiRequest(request, createContentSchema);
  if (!guard.ok) return guard.response;

  const { supabase, user, data } = guard;

  const { data: client, error: clientError } = await supabase
    .from("clients")
    .select("id, agency_id")
    .eq("id", data.client_id)
    .maybeSingle();

  if (clientError || !client) {
    return NextResponse.json({ error: "Client not found" }, { status: 404 });
  }

  const rbac = await requireAgencyRole(supabase, user.id, client.agency_id);
  if (!rbac.ok) return rbac.response;

  if (data.media_type === "website") {
    if (!isSafeWebsiteUrl(data.media_path)) {
      return NextResponse.json(
        { error: "Invalid website URL. Use http:// or https://." },
        { status: 400 }
      );
    }
  } else if (
    !isValidWorkspaceMediaPath(data.media_path, client.agency_id, client.id)
  ) {
    return NextResponse.json(
      { error: "Invalid media_path for this workspace" },
      { status: 400 }
    );
  }
  if (
    data.media_paths?.some(
      (p) => !isValidWorkspaceMediaPath(p, client.agency_id, client.id)
    )
  ) {
    return NextResponse.json(
      { error: "Invalid media_paths for this workspace" },
      { status: 400 }
    );
  }
  if (
    data.music_path &&
    !isValidWorkspaceMediaPath(data.music_path, client.agency_id, client.id)
  ) {
    return NextResponse.json(
      { error: "Invalid music_path for this workspace" },
      { status: 400 }
    );
  }

  const { data: contentRow, error: contentError } = await supabase
    .from("content")
    .insert({
      client_id: client.id,
      agency_id: client.agency_id,
      title: data.title,
      caption: data.caption ?? null,
      platform: data.platform,
      planned_post_date: data.planned_post_date ?? null,
      status: "pending",
      created_by: user.id,
    })
    .select("*")
    .single();

  if (contentError || !contentRow) {
    return NextResponse.json(
      { error: contentError?.message ?? "Failed to create content" },
      { status: 500 }
    );
  }

  const { data: versionRow, error: versionError } = await supabase
    .from("content_versions")
    .insert({
      content_id: contentRow.id,
      version_number: 1,
      media_path: data.media_path,
      media_paths: data.media_paths?.length ? data.media_paths : null,
      media_type: data.media_type,
      music_path: data.music_path ?? null,
      music_title: data.music_title ?? null,
      music_start_time: data.music_start_time ?? 0,
      created_by: user.id,
    })
    .select("*")
    .single();

  if (versionError || !versionRow) {
    await supabase.from("content").delete().eq("id", contentRow.id);
    return NextResponse.json(
      { error: versionError?.message ?? "Failed to create initial version" },
      { status: 500 }
    );
  }

  const { data: updatedContent, error: updateError } = await supabase
    .from("content")
    .update({ current_version_id: versionRow.id })
    .eq("id", contentRow.id)
    .select("*")
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  // Runs after the response, so it finishes even if the agency closes the tab
  if (data.media_type === "website") {
    const url = new URL(data.media_path);
    if (!isBlockedHostname(url.hostname)) {
      after(() => saveWebsiteCapture(supabase, contentRow.id, url.toString()));
    }
  }

  return NextResponse.json(
    { content: updatedContent, version: versionRow },
    { status: 201 }
  );
}
