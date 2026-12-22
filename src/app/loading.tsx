"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Route loading screen. It follows the portal's saved theme: the agency
 * dashboard defaults to dark ("vouchly_theme"), everything else (client portal,
 * login, invite) defaults to light ("okapi_theme").
 */
export default function Loading() {
  const isAgency = usePathname()?.startsWith("/agency") ?? false;
  const [isLight, setIsLight] = useState(!isAgency);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(
        isAgency ? "vouchly_theme" : "okapi_theme"
      );
      setIsLight(saved === "light" || saved === "dark" ? saved === "light" : !isAgency);
    } catch {
      setIsLight(!isAgency);
    }
  }, [isAgency]);

  return (
    <main
      className={`flex min-h-dvh flex-col items-center justify-center ${
        isLight ? "bg-white text-zinc-900" : "bg-zinc-950 text-zinc-200"
      }`}
    >
      <div className="relative flex h-20 w-20 items-center justify-center">
        <div
          className={`absolute inset-0 animate-spin rounded-full border-2 border-t-amber-400 ${
            isLight ? "border-amber-500/25" : "border-amber-500/20"
          }`}
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/okapi-mascot-clean.png"
          alt="Okapi"
          className="h-12 w-12 object-contain animate-[spin_2.4s_linear_infinite]"
        />
      </div>
    </main>
  );
}
