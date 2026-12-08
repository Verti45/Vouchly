import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ contentId: string }> }
) {
  const { contentId } = await context.params;
  if (!contentId) {
    return NextResponse.json({ error: "Missing content id" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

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

  const { data: membership } = await supabase
    .from("agency_members")
    .select("id")
    .eq("agency_id", item.agency_id)
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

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
