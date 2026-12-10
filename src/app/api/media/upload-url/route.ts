import { NextResponse, type NextRequest } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { requireAgencyRole } from "@/lib/security/rbac";
import { createUploadUrlSchema } from "@/lib/validation/schemas";
import { createR2PresignedUploadUrl, isR2Configured } from "@/lib/r2";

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
  const objectKey = `${client.agency_id}/${client.id}/${crypto.randomUUID()}-${safeName}`;

  if (isR2Configured()) {
    try {
      const r2 = await createR2PresignedUploadUrl(
        objectKey,
        data.content_type || "application/octet-stream"
      );
      return NextResponse.json({
        media_path: r2.mediaPath,
        signed_url: r2.signedUrl,
        public_url: r2.publicUrl,
        provider: "r2",
      });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error ? err.message : "Failed to create R2 upload URL",
        },
        { status: 500 }
      );
    }
  }

  const { data: signed, error } = await supabase.storage
    .from("content-media")
    .createSignedUploadUrl(objectKey);

  if (error || !signed) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create upload URL" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    media_path: objectKey,
    signed_url: signed.signedUrl,
    token: signed.token,
    provider: "supabase",
  });
}
