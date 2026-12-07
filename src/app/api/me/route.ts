import { NextResponse, type NextRequest } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";

export async function GET(request: NextRequest) {
  const guard = await guardApiRequest(request);
  if (!guard.ok) return guard.response;

  const { supabase, user } = guard;

  const [profileRes, agencyRes, clientRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("agency_members").select("*").eq("user_id", user.id),
    supabase
      .from("client_members")
      .select("*, clients(id, name, agency_id)")
      .eq("user_id", user.id),
  ]);

  if (profileRes.error || agencyRes.error || clientRes.error) {
    return NextResponse.json(
      { error: "Failed to load user context" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    profile: profileRes.data,
    agency_memberships: agencyRes.data ?? [],
    client_memberships: clientRes.data ?? [],
  });
}
