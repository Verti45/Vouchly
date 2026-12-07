import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AgencyDashboardClient } from "@/components/agency/AgencyDashboardClient";

export default async function AgencyDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/agency");
  }

  const [agencyRes, clientRes] = await Promise.all([
    supabase
      .from("agency_members")
      .select("id")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle(),
    supabase
      .from("client_members")
      .select("id")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle(),
  ]);

  // Block client-only users from accessing the agency dashboard
  if (!agencyRes.data && clientRes.data) {
    redirect("/client");
  }

  return <AgencyDashboardClient />;
}
