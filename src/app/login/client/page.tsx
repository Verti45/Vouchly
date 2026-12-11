import { Suspense } from "react";
import { LoginCard } from "@/components/auth/LoginCard";

export default function ClientLoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-[100dvh] items-center justify-center bg-zinc-950 px-5 text-zinc-400 text-xs">
          Loading client sign-in...
        </main>
      }
    >
      <LoginCard role="client" />
    </Suspense>
  );
}
