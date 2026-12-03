import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

export type AgencyRole = "owner" | "admin" | "member";
export type ClientRole = "approver" | "viewer";

type RbacSuccess<R> = { ok: true; role: R };
type RbacFailure = { ok: false; response: NextResponse };

/**
 * Verifies the authenticated user belongs to the target agency with an allowed role.
 */
export async function requireAgencyRole(
  supabase: SupabaseClient,
  userId: string,
  agencyId: string,
  allowedRoles: AgencyRole[] = ["owner", "admin", "member"]
): Promise<RbacSuccess<AgencyRole> | RbacFailure> {
  const { data, error } = await supabase
    .from("agency_members")
    .select("role")
    .eq("agency_id", agencyId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data || !allowedRoles.includes(data.role as AgencyRole)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden: insufficient agency permissions" },
        { status: 403 }
      ),
    };
  }

  return { ok: true, role: data.role as AgencyRole };
}

/**
 * Verifies the authenticated user belongs to the target client workspace with an allowed role.
 */
export async function requireClientRole(
  supabase: SupabaseClient,
  userId: string,
  clientId: string,
  allowedRoles: ClientRole[] = ["approver", "viewer"]
): Promise<RbacSuccess<ClientRole> | RbacFailure> {
  const { data, error } = await supabase
    .from("client_members")
    .select("role")
    .eq("client_id", clientId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data || !allowedRoles.includes(data.role as ClientRole)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden: insufficient client permissions" },
        { status: 403 }
      ),
    };
  }

  return { ok: true, role: data.role as ClientRole };
}

/**
 * Verifies the user is an authorized client approver for the given client workspace.
 */
export async function requireClientApprover(
  supabase: SupabaseClient,
  userId: string,
  clientId: string
): Promise<RbacSuccess<"approver"> | RbacFailure> {
  const result = await requireClientRole(supabase, userId, clientId, ["approver"]);
  if (!result.ok) return result;
  return { ok: true, role: "approver" };
}
