"use client";

import { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { Sparkles, Loader2, ShieldCheck } from "lucide-react";

function LoginForm() {
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  const isNativeApp = Capacitor.isNativePlatform();
  const initialMode: "client" | "agency" =
    !isNativeApp && rawNext === "/agency" ? "agency" : "client";
  const [loginAs, setLoginAs] = useState<"client" | "agency">(initialMode);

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
      : loginAs === "agency"
        ? "/agency"
        : "/client";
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

  // If already signed in inside the native APK, redirect immediately without blocking initial render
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
          skipBrowserRedirect: true,
          queryParams: {
            prompt: "select_account",
          },
        },
      });

      if (authError || !data?.url) {
        window.clearTimeout(resetTimer);
        setError(authError?.message ?? "Unable to start Google sign-in.");
        setLoading(false);
        return;
      }

      if (isNative) {
        window.clearTimeout(resetTimer);
        const finishedHandle = await Browser.addListener("browserFinished", () => {
          setLoading(false);
          void finishedHandle.remove();
        });
        await Browser.open({ url: data.url });
        return;
      }

      window.location.assign(data.url);
    } catch {
      window.clearTimeout(resetTimer);
      setError("Unable to start Google sign-in. Please try again.");
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-4 py-12">
      <div className="w-full max-w-sm space-y-6 rounded-2xl border border-zinc-800 bg-zinc-900/75 p-7 sm:p-8 shadow-2xl">
        <div className="space-y-2.5 text-center">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-950 px-3 py-1 text-xs font-medium text-amber-400">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Okapi</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-50">
            Welcome back
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
            {isNativeApp
              ? "Sign in with your Google account to review content, leave feedback, and approve posts."
              : "Sign in with your Google account to manage client workspaces, upload content, or review approvals."}
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {/* Client / Agency workspace selector (web only; APK is client-only) */}
        {!isNativeApp && (
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-950 p-1 ring-1 ring-zinc-800">
            <button
              type="button"
              onClick={() => setLoginAs("client")}
              className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                loginAs === "client"
                  ? "bg-white text-black shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Client Review
            </button>
            <button
              type="button"
              onClick={() => setLoginAs("agency")}
              className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                loginAs === "agency"
                  ? "bg-white text-black shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Agency Team
            </button>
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
          <span>Client Workspace Sign-In via Google OAuth</span>
        </div>

        {!isNativeApp && (
          <div className="border-t border-zinc-800/80 pt-4 flex flex-col gap-2.5 text-center">
            <Link
              href="/agency"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-2.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800"
            >
              Open Agency Workspace
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-zinc-400 text-xs">
          Loading sign-in...
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
