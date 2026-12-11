import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const cookieNext = request.cookies.get("vouchly_login_next")?.value;
  const next = searchParams.get("next") || (cookieNext ? decodeURIComponent(cookieNext) : null);

  const clearCookie = (res: NextResponse) => {
    res.cookies.set("vouchly_login_next", "", { path: "/", maxAge: 0 });
    return res;
  };

  if (!code) {
    return clearCookie(NextResponse.redirect(`${origin}/login?error=missing_code`));
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return clearCookie(NextResponse.redirect(`${origin}/login?error=auth_failed`));
  }

  // Respect safe relative ?next= redirect (from query param or login cookie)
  if (next && next.startsWith("/") && !next.startsWith("//")) {
    return clearCookie(NextResponse.redirect(`${origin}${next}`));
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
    return clearCookie(NextResponse.redirect(`${origin}/agency`));
  }

  if (clientRes.data) {
    return clearCookie(NextResponse.redirect(`${origin}/client`));
  }

  return clearCookie(NextResponse.redirect(`${origin}/client`));
}
