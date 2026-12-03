import { NextResponse, type NextRequest } from "next/server";
import type { User } from "@supabase/supabase-js";
import type { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit } from "./rate-limit";

export interface GuardOptions {
  rateLimit?: {
    limit?: number;
    windowMs?: number;
  };
}

export type GuardSuccess<T> = {
  ok: true;
  user: User;
  supabase: Awaited<ReturnType<typeof createClient>>;
  data: T;
};

export type GuardFailure = {
  ok: false;
  response: NextResponse;
};

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return request.headers.get("x-real-ip") ?? "unknown";
}

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // Non-browser or same-origin requests without Origin header
  const host = request.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * Authenticates the request via Supabase Auth, enforces same-origin on mutations,
 * applies per-user/IP rate limiting, and validates the JSON body with Zod.
 */
export async function guardApiRequest<T>(
  request: NextRequest,
  schema?: z.ZodType<T>,
  options?: GuardOptions
): Promise<GuardSuccess<T> | GuardFailure> {
  if (request.method !== "GET" && request.method !== "HEAD" && !isSameOrigin(request)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden origin" }, { status: 403 }),
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const ip = getClientIp(request);
  const rl = checkRateLimit(
    `${user.id}:${ip}:${request.nextUrl.pathname}`,
    options?.rateLimit?.limit ?? 60,
    options?.rateLimit?.windowMs ?? 60_000
  );

  if (!rl.allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Too many requests" },
        {
          status: 429,
          headers: {
            "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
          },
        }
      ),
    };
  }

  if (!schema) {
    return { ok: true, user, supabase, data: undefined as T };
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Invalid JSON body" }, { status: 400 }),
    };
  }

  const parsed = schema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      ),
    };
  }

  return { ok: true, user, supabase, data: parsed.data };
}
