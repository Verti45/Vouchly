import { NextResponse, type NextRequest } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { requireAgencyRole } from "@/lib/security/rbac";
import { createInvitationSchema, uuidSchema } from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ clientId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const guard = await guardApiRequest(request);
  if (!guard.ok) return guard.response;

  const { clientId } = await context.params;
  if (!uuidSchema.safeParse(clientId).success) {
    return NextResponse.json({ error: "Invalid clientId" }, { status: 400 });
  }

  const { supabase } = guard;
  const { data, error } = await supabase
    .from("client_invitations")
    .select("*")
    .eq("client_id", clientId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ invitations: data ?? [] });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const guard = await guardApiRequest(request, createInvitationSchema);
  if (!guard.ok) return guard.response;

  const { clientId } = await context.params;
  if (!uuidSchema.safeParse(clientId).success) {
    return NextResponse.json({ error: "Invalid clientId" }, { status: 400 });
  }

  const { supabase, user, data } = guard;

  const { data: client, error: clientError } = await supabase
    .from("clients")
    .select("id, agency_id")
    .eq("id", clientId)
    .maybeSingle();

  if (clientError || !client) {
    return NextResponse.json({ error: "Client not found" }, { status: 404 });
  }

  const rbac = await requireAgencyRole(supabase, user.id, client.agency_id, [
    "owner",
    "admin",
    "member",
  ]);
  if (!rbac.ok) return rbac.response;

  const { data: invitation, error } = await supabase
    .from("client_invitations")
    .insert({
      client_id: client.id,
      agency_id: client.agency_id,
      email: data.email.toLowerCase(),
      role: data.role,
      invited_by: user.id,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ invitation }, { status: 201 });
}
