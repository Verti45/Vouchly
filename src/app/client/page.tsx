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

  const { count } = await supabase
    .from("content_items")
    .select("id", { count: "exact", head: true })
    .in("status", ["pending", "resubmitted"]);

  return <ClientFeedClient initialPendingCount={count ?? 0} />;
}
