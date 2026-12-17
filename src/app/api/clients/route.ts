import { NextResponse, type NextRequest } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { requireAgencyRole } from "@/lib/security/rbac";
import { createClientSchema } from "@/lib/validation/schemas";

export async function GET(request: NextRequest) {
  const guard = await guardApiRequest(request);
  if (!guard.ok) return guard.response;

  const { supabase } = guard;
  const includeInactive =
    request.nextUrl.searchParams.get("include_inactive") === "true";

  let query = supabase
    .from("clients")
    .select("*")
    .order("created_at", { ascending: false });

  if (!includeInactive) {
    query = query.eq("is_active", true);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ clients: data ?? [] });
}

export async function POST(request: NextRequest) {
  const guard = await guardApiRequest(request, createClientSchema);
  if (!guard.ok) return guard.response;

  const { supabase, user, data } = guard;

  const rbac = await requireAgencyRole(supabase, user.id, data.agency_id, [
    "owner",
    "admin",
    "member",
  ]);
  if (!rbac.ok) return rbac.response;

  const { data: client, error } = await supabase
    .from("clients")
    .insert({
      agency_id: data.agency_id,
      name: data.name,
      created_by: user.id,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ client }, { status: 201 });
}
