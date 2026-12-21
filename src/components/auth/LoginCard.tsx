"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { OkapiLoginScreen } from "./OkapiLoginScreen";

interface LoginCardProps {
  role: "client" | "agency";
  senderName?: string;
  promptMessage?: string;
  /** Where to go after sign-in, when it isn't in the page address */
  nextPath?: string;
}

export function LoginCard({
  role,
  senderName: defaultSenderName = "Jenesia",
  promptMessage: customPromptMessage,
  nextPath,
}: LoginCardProps) {
  const searchParams = useSearchParams();
  const rawNext = nextPath ?? searchParams.get("next");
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
  const senderParam = searchParams.get("sender")?.trim();
  const messageParam = searchParams.get("message")?.trim();

  const [loadingProvider, setLoadingProvider] = useState<
    "google" | "apple" | null
  >(null);
  const [error, setError] = useState<string | null>(
    urlError === "auth_failed"
      ? "Sign-in could not be completed. Please try again."
      : urlError === "missing_code"
        ? "Sign-in session expired. Please try again."
        : null
  );

  // Reset loading state if the user navigates back from OAuth provider (bfcache)
  useEffect(() => {
    const handlePageShow = () => setLoadingProvider(null);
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

  async function handleOAuthLogin(provider: "google" | "apple") {
    const providerLabel = provider === "google" ? "Google" : "Apple";
    setLoadingProvider(provider);
    setError(null);

    const isNative = Capacitor.isNativePlatform();
    if (!isNative) {
      document.cookie = `vouchly_login_next=${encodeURIComponent(safeNext)}; path=/; max-age=600; SameSite=Lax`;
    }
    const redirectTo = isNative
      ? `com.vouchly.app://auth/callback?next=${encodeURIComponent(safeNext)}`
      : `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;

    const resetTimer = window.setTimeout(() => {
      setLoadingProvider(null);
      setError(
        `${providerLabel} sign-in is taking longer than expected. Please try again.`
      );
    }, 10000);

    try {
      const supabase = createClient();
      const { data, error: authError } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo,
          skipBrowserRedirect: isNative,
          ...(provider === "google"
            ? {
                queryParams: {
                  prompt: "select_account",
                },
              }
            : {}),
        },
      });

      if (authError) {
        window.clearTimeout(resetTimer);
        setError(
          authError.message ?? `Unable to start ${providerLabel} sign-in.`
        );
        setLoadingProvider(null);
        return;
      }

      if (isNative) {
        if (!data?.url) {
          window.clearTimeout(resetTimer);
          setError(`Unable to start ${providerLabel} sign-in.`);
          setLoadingProvider(null);
          return;
        }
        window.clearTimeout(resetTimer);
        const finishedHandle = await Browser.addListener(
          "browserFinished",
          () => {
            setLoadingProvider(null);
            void finishedHandle.remove();
          }
        );
        await Browser.open({ url: data.url });
        return;
      }
    } catch {
      window.clearTimeout(resetTimer);
      setError(`Unable to start ${providerLabel} sign-in. Please try again.`);
      setLoadingProvider(null);
    }
  }

  const isAgency = effectiveRole === "agency";
  const resolvedSender = senderParam || defaultSenderName;
  const resolvedPrompt =
    messageParam ||
    customPromptMessage ||
    (isAgency
      ? "Sign in to manage client workspaces, upload creatives, and track approvals"
      : `${resolvedSender} has sent you creatives pending for approval`);

  const resolvedCaption = isAgency
    ? "Sign in to manage campaigns, review feedback and publish approved posts."
    : "Sign in to view the contents, leave feedbacks and approve posts.";

  return (
    <OkapiLoginScreen
      senderName={resolvedSender}
      promptMessage={resolvedPrompt}
      caption={resolvedCaption}
      loadingProvider={loadingProvider}
      error={error}
      onGoogleClick={() => void handleOAuthLogin("google")}
      onAppleClick={() => void handleOAuthLogin("apple")}
    />
  );
}
