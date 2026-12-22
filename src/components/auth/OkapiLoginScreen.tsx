"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import {
  AppleIcon,
  GoogleGIcon,
  OkapiMascotHeader,
  OkapiPeekingTeeth,
  OkapiStickerLogo,
} from "./OkapiLoginArtwork";

export interface OkapiLoginScreenProps {
  /** Sender name used in the default prompt copy */
  senderName?: string;
  /** Optional custom status/prompt message (overrides default sender copy) */
  promptMessage?: string;
  /** Helper caption below auth buttons */
  caption?: string;
  /** Loading provider indicator */
  loadingProvider?: "google" | "apple" | null;
  /** Optional error message to surface inside the card */
  error?: string | null;
  /** Click handler for "Continue with Google" */
  onGoogleClick?: () => void;
  /** Click handler for "Continue with Apple" */
  onAppleClick?: () => void;
  /** Optional subtle footer slot (e.g., portal switcher on desktop web) */
  footerSlot?: React.ReactNode;
}

export function OkapiLoginScreen({
  senderName = "Jenesia",
  promptMessage,
  caption = "Sign in to view the contents, leave feedbacks and approve posts.",
  loadingProvider = null,
  error = null,
  onGoogleClick,
  onAppleClick,
  footerSlot,
}: OkapiLoginScreenProps) {
  const isBusy = loadingProvider !== null;
  const resolvedPrompt =
    promptMessage ?? `${senderName} has sent you creatives pending for approval`;

  return (
    <main className="flex h-[100dvh] w-full items-stretch justify-center overflow-hidden bg-[#09090b]">
      {/* Mobile-first vibrant burnt orange canvas (matches /client max-w-md full-height framing) */}
      <div className="relative flex h-[100dvh] w-full max-w-md flex-col overflow-hidden bg-[#F36B13] pt-[env(safe-area-inset-top,0px)]">
        {/* Top Peeking Mascot Header */}
        <div className="relative z-0 shrink-0">
          <OkapiMascotHeader />
        </div>

        {/* Overlapping Deep Navy Card */}
        <section
          aria-label="Sign in to Okapi"
          className="relative z-10 mx-4 mt-[clamp(8px,2dvh,18px)] mb-[max(1rem,calc(env(safe-area-inset-bottom,0px)+0.75rem))] flex min-h-0 flex-1 flex-col items-center rounded-[36px] bg-[#193663] px-6 pb-[clamp(1rem,3.5dvh,2.25rem)] pt-0 shadow-[0_14px_36px_rgba(17,19,21,0.22)] sm:mx-5 sm:px-7"
        >
          {/* Peeking White Buck Teeth along top edge of card */}
          <div className="w-full shrink-0 -mt-[1px]">
            <OkapiPeekingTeeth />
          </div>

          {/* Centered Brand Logo, Prompt Copy, Buttons & Caption */}
          <div className="mt-[clamp(0.5rem,3dvh,1.5rem)] flex min-h-0 w-full flex-1 flex-col items-center justify-evenly">
            <div className="flex w-full flex-col items-center text-center">
              <OkapiStickerLogo className="h-[clamp(64px,15dvh,128px)] w-auto max-w-[94%] drop-shadow-[0_4px_12px_rgba(12,24,44,0.24)]" />

              <p className="mt-[clamp(0.5rem,2dvh,1.25rem)] max-w-[290px] text-balance text-[clamp(16px,2.9dvh,20px)] font-medium leading-[1.35] tracking-[-0.01em] text-white">
                {resolvedPrompt}
              </p>
            </div>

            {/* Error Banner (if any) */}
            {error && (
              <div
                role="alert"
                className="mt-4 w-full rounded-2xl border border-red-300/35 bg-red-500/15 px-4 py-2.5 text-center text-xs leading-relaxed text-red-100"
              >
                {error}
              </div>
            )}

            {/* Auth Buttons & Helper Caption */}
            <div className="mt-[clamp(0.75rem,4dvh,2.5rem)] w-full">
            <div className="flex w-full flex-col gap-[clamp(8px,1.5dvh,12px)]">
              {/* Primary: Continue with Google */}
              <button
                type="button"
                onClick={onGoogleClick}
                disabled={isBusy}
                className="flex h-[clamp(44px,6.5dvh,50px)] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full bg-white px-5 text-[15px] font-semibold text-[#14284B] shadow-[0_4px_14px_rgba(10,20,38,0.16)] transition hover:bg-white/95 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {loadingProvider === "google" ? (
                  <Loader2 className="h-[18px] w-[18px] animate-spin text-[#14284B]" />
                ) : (
                  <GoogleGIcon className="h-[17px] w-[17px] shrink-0 text-[#14284B]" />
                )}
                <span>
                  {loadingProvider === "google"
                    ? "Redirecting to Google..."
                    : "Continue with Google"}
                </span>
              </button>

              {/* Secondary: Continue with Apple */}
              <button
                type="button"
                onClick={onAppleClick}
                disabled={isBusy}
                className="flex h-[clamp(44px,6.5dvh,50px)] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full border-[1.5px] border-white/85 bg-transparent px-5 text-[15px] font-semibold text-white transition hover:bg-white/10 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {loadingProvider === "apple" ? (
                  <Loader2 className="h-[18px] w-[18px] animate-spin text-white" />
                ) : (
                  <AppleIcon className="h-[19px] w-[19px] shrink-0 -mt-[1px] text-white" />
                )}
                <span>
                  {loadingProvider === "apple"
                    ? "Redirecting to Apple..."
                    : "Continue with Apple"}
                </span>
              </button>
            </div>

            {/* Helper Caption */}
            <p className="mx-auto mt-[clamp(0.5rem,2dvh,1.25rem)] max-w-[255px] text-center text-[12px] font-normal leading-[1.45] text-white/80">
              {caption}
            </p>

            {footerSlot && <div className="mt-4 text-center">{footerSlot}</div>}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
