import { NextResponse, type NextRequest } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { requireClientApprover } from "@/lib/security/rbac";
import { submitApprovalSchema, uuidSchema } from "@/lib/validation/schemas";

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
    .from("approvals")
    .select("*, profiles(id, email, full_name, avatar_url)")
    .eq("content_id", contentId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ approvals: data ?? [] });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const guard = await guardApiRequest(request, submitApprovalSchema);
  if (!guard.ok) return guard.response;

  const { contentId } = await context.params;
  if (!uuidSchema.safeParse(contentId).success) {
    return NextResponse.json({ error: "Invalid contentId" }, { status: 400 });
  }

  const { supabase, user, data } = guard;

  const { data: contentRow, error: contentError } = await supabase
    .from("content")
    .select("id, client_id, agency_id, current_version_id")
    .eq("id", contentId)
    .maybeSingle();

  if (contentError || !contentRow) {
    return NextResponse.json({ error: "Content not found" }, { status: 404 });
  }

  const rbac = await requireClientApprover(
    supabase,
    user.id,
    contentRow.client_id
  );
  if (!rbac.ok) return rbac.response;

  if (
    contentRow.current_version_id &&
    data.version_id !== contentRow.current_version_id
  ) {
    return NextResponse.json(
      { error: "Cannot submit approval for a superseded version" },
      { status: 409 }
    );
  }

  // Verify the version belongs to this content item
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

  const { data: approval, error: approvalError } = await supabase
    .from("approvals")
    .insert({
      content_id: contentId,
      version_id: data.version_id,
      user_id: user.id,
      decision: data.decision,
    })
    .select("*")
    .single();

  if (approvalError) {
    const status = approvalError.code === "23505" ? 409 : 403;
    return NextResponse.json({ error: approvalError.message }, { status });
  }

  let feedback = null;
  if (data.comment) {
    const { data: feedbackRow } = await supabase
      .from("feedback")
      .insert({
        content_id: contentId,
        version_id: data.version_id,
        user_id: user.id,
        comment: data.comment,
        annotation_data: data.annotation_data ?? null,
      })
      .select("*")
      .single();
    feedback = feedbackRow ?? null;
  }

  return NextResponse.json({ approval, feedback }, { status: 201 });
}
