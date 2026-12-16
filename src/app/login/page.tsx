import { Suspense } from "react";
import { LoginCard } from "@/components/auth/LoginCard";

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-[100dvh] items-center justify-center bg-[#F36B13] px-5 text-xs text-white/80">
          Loading sign-in...
        </main>
      }
    >
      <LoginCard role="client" />
    </Suspense>
  );
}
