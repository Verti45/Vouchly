"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { Sparkles, Building2, UserCheck, ArrowRight } from "lucide-react";

function LoginPortalChooser() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isNativeApp = Capacitor.isNativePlatform();
  const nextParam = searchParams.get("next");
  const errorParam = searchParams.get("error");

  useEffect(() => {
    const qs = new URLSearchParams();
    if (errorParam) qs.set("error", errorParam);
    if (nextParam && nextParam !== "/agency" && nextParam !== "/client") {
      qs.set("next", nextParam);
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : "";

    if (isNativeApp || nextParam === "/client") {
      router.replace(`/login/client${suffix}`);
      return;
    }

    if (nextParam === "/agency") {
      router.replace(`/login/agency${suffix}`);
    }
  }, [isNativeApp, nextParam, errorParam, router]);

  if (isNativeApp || nextParam === "/client" || nextParam === "/agency") {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-zinc-950 px-5 text-zinc-400 text-xs">
        Redirecting to sign-in...
      </main>
    );
  }

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-zinc-950 px-5 pt-[max(2.5rem,calc(env(safe-area-inset-top)+1rem))] pb-[max(2.5rem,calc(env(safe-area-inset-bottom)+1rem))]">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-zinc-800 bg-zinc-900/75 p-6 sm:p-8 shadow-2xl">
        <div className="space-y-2.5 text-center">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-950 px-3 py-1 text-xs font-medium text-amber-400">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Okapi</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-50">
            Choose your portal
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
            Select whether you are signing in as a client reviewer or an agency team member.
          </p>
        </div>

        <div className="space-y-3">
          <Link
            href="/login/client"
            className="group flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/80 p-4 transition hover:border-emerald-500/40 hover:bg-zinc-900"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-emerald-400">
                <UserCheck className="h-5 w-5" />
              </div>
              <div className="text-left">
                <div className="text-sm font-semibold text-zinc-100">
                  Client Login
                </div>
                <div className="text-xs text-zinc-400">
                  Review content, leave feedback, and approve posts
                </div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-zinc-200" />
          </Link>

          <Link
            href="/login/agency"
            className="group flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/80 p-4 transition hover:border-amber-500/40 hover:bg-zinc-900"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-amber-400">
                <Building2 className="h-5 w-5" />
              </div>
              <div className="text-left">
                <div className="text-sm font-semibold text-zinc-100">
                  Agency Login
                </div>
                <div className="text-xs text-zinc-400">
                  Manage clients, upload content, and track approvals
                </div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-zinc-200" />
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-[100dvh] items-center justify-center bg-zinc-950 px-5 text-zinc-400 text-xs">
          Loading sign-in...
        </main>
      }
    >
      <LoginPortalChooser />
    </Suspense>
  );
}
