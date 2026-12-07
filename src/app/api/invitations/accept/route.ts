import { NextResponse, type NextRequest } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { acceptInvitationSchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  const guard = await guardApiRequest(request, acceptInvitationSchema, {
    rateLimit: { limit: 15, windowMs: 60_000 },
  });
  if (!guard.ok) return guard.response;

  const { supabase, data } = guard;

  const { data: result, error } = await supabase.rpc("accept_client_invitation", {
    invite_token: data.token,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ membership: result?.[0] ?? null });
}
