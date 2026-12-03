import Link from "next/link";
import { CheckCircle2, Sparkles, ArrowRight } from "lucide-react";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 py-16">
      <div className="w-full max-w-md space-y-8 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/80 px-3.5 py-1.5 text-xs font-medium text-amber-400">
          <Sparkles className="h-3.5 w-3.5" />
          <span>SwipeApprove</span>
        </div>

        <div className="space-y-3">
          <h1 className="text-4xl font-bold tracking-tight text-zinc-50 sm:text-5xl">
            Upload. Review. Swipe. Approve.
          </h1>
          <p className="text-sm leading-relaxed text-zinc-400 sm:text-base">
            Fast, organized social media content approvals for marketing
            agencies and their clients.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/login"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
          >
            <span>Sign in with Google</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/agency"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-6 py-3 text-sm font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span>Agency Dashboard</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
