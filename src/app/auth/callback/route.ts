import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return NextResponse.redirect(`${origin}/login?error=auth_failed`);
  }

  // Respect safe relative ?next= redirect if explicitly provided
  if (next && next.startsWith("/") && !next.startsWith("//")) {
    return NextResponse.redirect(`${origin}${next}`);
  }

  // Single parallel membership lookup for fast role-based routing
  const [agencyRes, clientRes] = await Promise.all([
    supabase
    
      .from("agency_members")
      .select("id")
      .eq("user_id", data.user.id)
      .limit(1)
      .maybeSingle(),
    supabase
      .from("client_members")
      .select("id")
      .eq("user_id", data.user.id)
      .limit(1)
      .maybeSingle(),
  ]);

  if (agencyRes.data) {
    return NextResponse.redirect(`${origin}/agency`);
  }

  if (clientRes.data) {
    return NextResponse.redirect(`${origin}/client`);
  }

  return NextResponse.redirect(`${origin}/client`);
}
