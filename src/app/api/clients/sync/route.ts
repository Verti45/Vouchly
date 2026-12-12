import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { guardApiRequest } from "@/lib/security/guard";

const sourceSchema = z.object({
  clients: z.array(
    z.object({
      id: z.union([z.string(), z.number()]).transform(String),
      name: z.string().nullable(),
      isActive: z.boolean().nullable(),
      created_at: z.string().nullable(),
      image_url: z.string().nullable(),
      timezone: z.string().nullable(),
    })
  ),
});

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

/** Copies the client list from vipscale into the signed-in agency member's workspace. */
export async function POST(request: NextRequest) {
  const guard = await guardApiRequest(request, undefined, { rateLimit: { limit: 10 } });
  if (!guard.ok) return guard.response;

  const { supabase, user } = guard;
  const { data: member } = await supabase
    .from("agency_members")
    .select("agency_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!member) return fail("Forbidden: insufficient agency permissions", 403);

  const apiKey = process.env.OKAPI_API_KEY;
  if (!apiKey) return fail("Client sync is not set up: OKAPI_API_KEY is missing.", 503);
  const baseUrl = process.env.VIPSCALE_URL || "https://tools.vipscaleph.com";

  let source: z.infer<typeof sourceSchema>;
  try {
    const res = await fetch(new URL("/api/okapi/clients", baseUrl), {
      headers: { "x-api-key": apiKey },
      cache: "no-store",
      redirect: "error", // never forward the key somewhere else
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return fail(`Client list request failed (${res.status}).`, 502);
    source = sourceSchema.parse(await res.json());
  } catch {
    return fail("Could not read the client list.", 502);
  }

  const rows = source.clients
    .filter((c) => c.name?.trim())
    .map((c) => ({
      agency_id: member.agency_id,
      external_id: c.id,
      name: c.name!.trim(),
      is_active: c.isActive === true,
      timezone: c.timezone,
      image_url: c.image_url,
      source_created_at: c.created_at,
    }));

  const { error } = await supabase
    .from("clients")
    .upsert(rows, { onConflict: "agency_id,external_id" });
  if (error) return fail(error.message, 500);

  return NextResponse.json({ synced: rows.length });
}
