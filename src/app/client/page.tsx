import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ClientFeedClient } from "@/components/client/ClientFeedClient";

export default async function ClientFeedPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login/client");
  }

  let initialPendingCount: number | null = null;
  const { data: memberships } = await supabase
    .from("client_members")
    .select("client_id")
    .eq("user_id", user.id);

  const clientIds = (memberships ?? []).map((m) => m.client_id);
  if (clientIds.length > 0) {
    const { count, error } = await supabase
      .from("content")
      .select("id", { count: "exact", head: true })
      .in("client_id", clientIds)
      .in("status", ["pending", "resubmitted"]);
    if (!error && typeof count === "number") {
      initialPendingCount = count;
    }
  }

  return <ClientFeedClient initialPendingCount={initialPendingCount} />;
}
