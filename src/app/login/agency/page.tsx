import { Suspense } from "react";
import { LoginCard } from "@/components/auth/LoginCard";

export default function AgencyLoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-zinc-400 text-xs">
          Loading agency sign-in...
        </main>
      }
    >
      <LoginCard role="agency" />
    </Suspense>
  );
}
