import { NextResponse, type NextRequest } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { requireAgencyRole } from "@/lib/security/rbac";
import { createTeamCommentSchema, uuidSchema } from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ contentId: string }> };

async function authorize(
  request: NextRequest,
  context: RouteContext,
  schema?: typeof createTeamCommentSchema
) {
  const guard = await guardApiRequest(request, schema);
  if (!guard.ok) return guard;

  const { contentId } = await context.params;
  if (!uuidSchema.safeParse(contentId).success) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "Invalid contentId" }, { status: 400 }),
    };
  }

  const { data: content } = await guard.supabase
    .from("content")
    .select("agency_id")
    .eq("id", contentId)
    .maybeSingle();
  if (!content) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "Content not found" }, { status: 404 }),
    };
  }

  // Internal notes: clients can see the content but never these
  const rbac = await requireAgencyRole(guard.supabase, guard.user.id, content.agency_id);
  if (!rbac.ok) return rbac;

  return { ...guard, contentId };
}

export async function GET(request: NextRequest, context: RouteContext) {
  const auth = await authorize(request, context);
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("team_comments")
    .select("id, author_name, body, created_at")
    .eq("content_id", auth.contentId)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ comments: data ?? [] });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const auth = await authorize(request, context, createTeamCommentSchema);
  if (!auth.ok) return auth.response;

  const input = auth.data!;
  const { data, error } = await auth.supabase
    .from("team_comments")
    .insert({
      content_id: auth.contentId,
      user_id: auth.user.id,
      author_name: input.author_name,
      body: input.body,
    })
    .select("id, author_name, body, created_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ comment: data }, { status: 201 });
}
