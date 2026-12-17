import { NextResponse, type NextRequest } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { requireAgencyRole } from "@/lib/security/rbac";
import { updateContentSchema, uuidSchema } from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ contentId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const guard = await guardApiRequest(request, updateContentSchema);
  if (!guard.ok) return guard.response;

  const { contentId } = await context.params;
  if (!uuidSchema.safeParse(contentId).success) {
    return NextResponse.json({ error: "Invalid contentId" }, { status: 400 });
  }

  const { supabase, user, data } = guard;

  const { data: item, error: fetchError } = await supabase
    .from("content")
    .select("id, agency_id")
    .eq("id", contentId)
    .maybeSingle();

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 });
  }

  if (!item) {
    return NextResponse.json({ error: "Content not found" }, { status: 404 });
  }

  const rbac = await requireAgencyRole(supabase, user.id, item.agency_id);
  if (!rbac.ok) return rbac.response;

  const updates: Record<string, string | null> = {};
  if (data.title !== undefined) updates.title = data.title;
  if (data.caption !== undefined) updates.caption = data.caption;
  if (data.platform !== undefined) updates.platform = data.platform;
  if (data.planned_post_date !== undefined) {
    updates.planned_post_date = data.planned_post_date;
  }

  const { data: updated, error: updateError } = await supabase
    .from("content")
    .update(updates)
    .eq("id", contentId)
    .select("*")
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  return NextResponse.json({ content: updated });
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const guard = await guardApiRequest(request);
  if (!guard.ok) return guard.response;

  const { contentId } = await context.params;
  if (!uuidSchema.safeParse(contentId).success) {
    return NextResponse.json({ error: "Invalid contentId" }, { status: 400 });
  }

  const { supabase, user } = guard;

  const { data: item, error: fetchError } = await supabase
    .from("content")
    .select("id, agency_id")
    .eq("id", contentId)
    .maybeSingle();

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 });
  }

  if (!item) {
    return NextResponse.json({ error: "Content not found" }, { status: 404 });
  }

  const rbac = await requireAgencyRole(supabase, user.id, item.agency_id);
  if (!rbac.ok) return rbac.response;

  const { data: deletedRows, error: deleteError } = await supabase
    .from("content")
    .delete()
    .eq("id", contentId)
    .select("id");

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  if (!deletedRows || deletedRows.length === 0) {
    return NextResponse.json(
      {
        error:
          "Delete blocked by database policy (RLS). Add a DELETE policy on content for agency_members.",
      },
      { status: 403 }
    );
  }

  return NextResponse.json({ deleted: true, id: contentId });
}
