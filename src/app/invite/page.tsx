"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

function InviteAcceptContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";

  const [status, setStatus] = useState<
    "checking" | "needs_login" | "accepting" | "accepted" | "error"
  >("checking");
  const [message, setMessage] = useState<string>("");
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("This invitation link is missing a valid token.");
      return;
    }

    let active = true;

    async function checkAndAccept() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;

      if (!user) {
        setStatus("needs_login");
        return;
      }

      setStatus("accepting");
      try {
        const res = await fetch("/api/invitations/accept", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const data = (await res.json()) as { error?: string };

        if (!active) return;

        if (!res.ok) {
          setStatus("error");
          setMessage(
            data.error ?? "This invitation may have expired or already been used."
          );
          return;
        }

        setStatus("accepted");
        setTimeout(() => {
          router.push("/client");
        }, 1200);
      } catch {
        if (!active) return;
        setStatus("error");
        setMessage("Unable to accept invitation. Please try again.");
      }
    }

    void checkAndAccept();
    return () => {
      active = false;
    };
  }, [token, router]);

  async function handleGoogleSignIn() {
    setSigningIn(true);
    const supabase = createClient();
    const nextPath = `/invite?token=${encodeURIComponent(token)}`;
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/api/auth/callback?next=${encodeURIComponent(nextPath)}`,
        skipBrowserRedirect: true,
      },
    });
    if (error || !data?.url) {
      setSigningIn(false);
      setStatus("error");
      setMessage(error?.message ?? "Unable to start Google sign-in.");
      return;
    }
    window.location.assign(data.url);
  }

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-zinc-950 px-5 pt-[max(3rem,calc(env(safe-area-inset-top)+1.5rem))] pb-[max(3rem,calc(env(safe-area-inset-bottom)+1.5rem))] text-zinc-50">
      <div className="w-full max-w-sm space-y-6 rounded-2xl border border-zinc-800 bg-zinc-900/75 p-6 text-center shadow-2xl sm:p-8">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-950 px-3 py-1 text-xs font-medium text-amber-400">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Okapi Invite</span>
        </div>

        {(status === "checking" || status === "accepting") && (
          <div className="space-y-3 py-4">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-amber-400" />
            <p className="text-sm font-medium text-zinc-200">
              {status === "checking"
                ? "Checking your invitation..."
                : "Joining your client workspace..."}
            </p>
          </div>
        )}

        {status === "needs_login" && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <h1 className="text-xl font-bold text-zinc-50">
                You&apos;re invited!
              </h1>
              <p className="text-xs leading-relaxed text-zinc-400">
                Sign in with the Google account that received this invite to
                review and approve posts.
              </p>
            </div>
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleGoogleSignIn()}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-zinc-50 px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-60"
            >
              {signingIn ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              <span>
                {signingIn
                  ? "Redirecting to Google..."
                  : "Continue with Google to Accept"}
              </span>
            </button>
          </div>
        )}

        {status === "accepted" && (
          <div className="space-y-3 py-2">
            <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
            <h1 className="text-lg font-bold text-zinc-50">
              Workspace Connected!
            </h1>
            <p className="text-xs text-zinc-400">
              Taking you to your review feed...
            </p>
          </div>
        )}

        {status === "error" && (
          <div className="space-y-4 py-2">
            <AlertCircle className="mx-auto h-8 w-8 text-red-400" />
            <div className="space-y-1">
              <h1 className="text-base font-bold text-zinc-50">
                Could not accept invite
              </h1>
              <p className="text-xs leading-relaxed text-red-300">{message}</p>
            </div>
            <Link
              href="/login"
              className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
            >
              Back to Sign In
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}

export default function InvitePage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-[100dvh] items-center justify-center bg-zinc-950 text-zinc-400">
          <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
        </main>
      }
    >
      <InviteAcceptContent />
    </Suspense>
  );
}
