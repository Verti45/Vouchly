"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";

/**
 * Listens for OAuth deep-link callbacks (com.vouchly.app://auth/callback?code=...)
 * when running inside the Capacitor native shell, closes the Chrome Custom Tab,
 * and hands the callback query params to the WebView's /auth/callback route.
 */
export function CapacitorAuthListener() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let cancelled = false;
    let removeListener: (() => void) | null = null;

    App.addListener("appUrlOpen", async ({ url }) => {
      try {
        const parsed = new URL(url);
        if (parsed.protocol === "com.vouchly.app:" && parsed.host === "auth") {
          await Browser.close().catch(() => {});
          const params = new URLSearchParams(parsed.search);
          params.set("next", "/client");
          const callbackPath = `/auth${parsed.pathname}?${params.toString()}`;
          window.location.assign(`${window.location.origin}${callbackPath}`);
        }
      } catch {
        // Ignore malformed URLs
      }
    }).then((handle) => {
      if (cancelled) {
        void handle.remove();
      } else {
        removeListener = () => {
          void handle.remove();
        };
      }
    });

    return () => {
      cancelled = true;
      removeListener?.();
    };
  }, []);

  return null;
}
