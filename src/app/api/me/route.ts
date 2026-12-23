import { NextResponse, type NextRequest } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { updateProfileSchema } from "@/lib/validation/schemas";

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
    console.error("[api/me] failed to load user context", {
      profile: profileRes.error,
      agency: agencyRes.error,
      client: clientRes.error,
    });
    return NextResponse.json(
      { error: "Failed to load user context" },
      { status: 500 }
    );
  }

  const primaryAgencyId = agencyRes.data?.[0]?.agency_id ?? null;
  let agencyProfiles: Array<{
    user_id: string;
    role: string;
    full_name: string | null;
    email: string;
    avatar_url: string | null;
  }> = [];

  if (primaryAgencyId) {
    const { data: teamRows } = await supabase
      .from("agency_members")
      .select("user_id, role, profiles(id, full_name, email, avatar_url)")
      .eq("agency_id", primaryAgencyId);

    if (Array.isArray(teamRows)) {
      agencyProfiles = teamRows.map((row: Record<string, unknown>) => {
        const prof = (row.profiles ?? {}) as Record<string, unknown>;
        return {
          user_id: String(row.user_id ?? ""),
          role: String(row.role ?? "member"),
          full_name: typeof prof.full_name === "string" ? prof.full_name : null,
          email: typeof prof.email === "string" ? prof.email : "",
          avatar_url: typeof prof.avatar_url === "string" ? prof.avatar_url : null,
        };
      });
    }
  }

  return NextResponse.json({
    profile: profileRes.data,
    agency_memberships: agencyRes.data ?? [],
    client_memberships: clientRes.data ?? [],
    agency_profiles: agencyProfiles,
  });
}

export async function PATCH(request: NextRequest) {
  const guard = await guardApiRequest(request, updateProfileSchema);
  if (!guard.ok) return guard.response;

  const { supabase, user, data } = guard;
  const { data: rows, error } = await supabase
    .from("profiles")
    .update({ full_name: data.full_name, avatar_url: data.avatar_url })
    .eq("id", user.id)
    .select("id");

  if (error || !rows?.length) {
    return NextResponse.json(
      { error: error?.message ?? "Profile not found" },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
