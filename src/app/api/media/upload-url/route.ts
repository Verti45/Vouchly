import { NextResponse, type NextRequest } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { requireAgencyRole } from "@/lib/security/rbac";
import { createUploadUrlSchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  const guard = await guardApiRequest(request, createUploadUrlSchema, {
    rateLimit: { limit: 30, windowMs: 60_000 },
  });
  if (!guard.ok) return guard.response;

  const { supabase, user, data } = guard;

  const { data: client, error: clientError } = await supabase
    .from("clients")
    .select("id, agency_id")
    .eq("id", data.client_id)
    .maybeSingle();

  if (clientError || !client) {
    return NextResponse.json({ error: "Client not found" }, { status: 404 });
  }

  const rbac = await requireAgencyRole(supabase, user.id, client.agency_id);
  if (!rbac.ok) return rbac.response;

  const safeName = data.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const mediaPath = `${client.agency_id}/${client.id}/${crypto.randomUUID()}-${safeName}`;

  const { data: signed, error } = await supabase.storage
    .from("content-media")
    .createSignedUploadUrl(mediaPath);

  if (error || !signed) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create upload URL" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    media_path: mediaPath,
    signed_url: signed.signedUrl,
    token: signed.token,
  });
}
