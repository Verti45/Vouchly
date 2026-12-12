"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { Sparkles, Loader2, ShieldCheck, Building2, UserCheck } from "lucide-react";

interface LoginCardProps {
  role: "client" | "agency";
}

export function LoginCard({ role }: LoginCardProps) {
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  const isNativeApp = Capacitor.isNativePlatform();

  const effectiveRole: "client" | "agency" = isNativeApp ? "client" : role;
  const defaultNext = effectiveRole === "agency" ? "/agency" : "/client";

  const isCustomNext =
    !isNativeApp &&
    rawNext &&
    rawNext.startsWith("/") &&
    !rawNext.startsWith("//") &&
    rawNext !== "/agency" &&
    rawNext !== "/client";

  const safeNext = isNativeApp
    ? "/client"
    : isCustomNext
      ? rawNext
      : defaultNext;

  const urlError = searchParams.get("error");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    urlError === "auth_failed"
      ? "Google sign-in could not be completed. Please try again."
      : urlError === "missing_code"
        ? "Sign-in session expired. Please try again."
        : null
  );

  // Reset loading state if the user navigates back from Google (bfcache)
  useEffect(() => {
    const handlePageShow = () => setLoading(false);
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  // If already signed in inside the native APK, redirect immediately
  useEffect(() => {
    if (!isNativeApp || urlError) return;
    let active = true;
    const supabase = createClient();
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active || !session) return;
      window.location.replace(safeNext);
    });
    return () => {
      active = false;
    };
  }, [isNativeApp, safeNext, urlError]);

  async function handleGoogleLogin() {
    setLoading(true);
    setError(null);

    const isNative = Capacitor.isNativePlatform();
    if (!isNative) {
      document.cookie = `vouchly_login_next=${encodeURIComponent(safeNext)}; path=/; max-age=600; SameSite=Lax`;
    }
    const redirectTo = isNative
      ? `com.vouchly.app://auth/callback?next=${encodeURIComponent(safeNext)}`
      : `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;

    const resetTimer = window.setTimeout(() => {
      setLoading(false);
      setError("Google sign-in is taking longer than expected. Please try again.");
    }, 10000);

    try {
      const supabase = createClient();
      const { data, error: authError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          skipBrowserRedirect: isNative,
          queryParams: {
            prompt: "select_account",
          },
        },
      });

      if (authError) {
        window.clearTimeout(resetTimer);
        setError(authError.message ?? "Unable to start Google sign-in.");
        setLoading(false);
        return;
      }

      if (isNative) {
        if (!data?.url) {
          window.clearTimeout(resetTimer);
          setError("Unable to start Google sign-in.");
          setLoading(false);
          return;
        }
        window.clearTimeout(resetTimer);
        const finishedHandle = await Browser.addListener("browserFinished", () => {
          setLoading(false);
          void finishedHandle.remove();
        });
        await Browser.open({ url: data.url });
        return;
      }
    } catch {
      window.clearTimeout(resetTimer);
      setError("Unable to start Google sign-in. Please try again.");
      setLoading(false);
    }
  }

  const isAgency = effectiveRole === "agency";

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-zinc-950 px-5 pt-[max(2.5rem,calc(env(safe-area-inset-top)+1rem))] pb-[max(2.5rem,calc(env(safe-area-inset-bottom)+1rem))]">
      <div className="w-full max-w-sm space-y-6 rounded-2xl border border-zinc-800 bg-zinc-900/75 p-6 sm:p-8 shadow-2xl">
        <div className="space-y-2.5 text-center">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-950 px-3 py-1 text-xs font-medium text-amber-400">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Okapi</span>
          </div>

          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-100">
            {isAgency ? (
              <Building2 className="h-5 w-5 text-amber-400" />
            ) : (
              <UserCheck className="h-5 w-5 text-emerald-400" />
            )}
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-zinc-50">
            {isAgency ? "Agency Sign In" : "Client Sign In"}
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
            {isAgency
              ? "Sign in with your Google account to manage client workspaces, upload content, and track approvals."
              : "Sign in with your Google account to review content, leave feedback, and approve posts."}
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={loading}
          className="flex w-full items-center justify-center gap-3 rounded-xl bg-zinc-50 px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-200 active:scale-[0.99] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
          )}
          <span>{loading ? "Redirecting to Google..." : "Continue with Google"}</span>
        </button>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400/80" />
          <span>
            {isAgency
              ? "Agency Workspace Sign-In via Google OAuth"
              : "Client Workspace Sign-In via Google OAuth"}
          </span>
        </div>

        {!isNativeApp && (
          <div className="border-t border-zinc-800/80 pt-4 text-center">
            <Link
              href={isAgency ? "/login/client" : "/login/agency"}
              className="inline-flex w-full items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-2.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800 hover:text-zinc-100"
            >
              {isAgency
                ? "Switch to Client Sign In"
                : "Switch to Agency Sign In"}
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
