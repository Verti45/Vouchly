import type { Metadata, Viewport } from "next";
import { QueryProvider } from "@/components/providers/QueryProvider";
import { CapacitorAuthListener } from "@/components/providers/CapacitorAuthListener";
import "./globals.css";

export const metadata: Metadata = {
  title: "Okapi — Upload. Review. Swipe. Approve.",
  description:
    "Mobile-first social media content approval platform for marketing agencies and their clients.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Okapi",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  // Shrink the app above the Android keyboard instead of sliding it up
  interactiveWidget: "resizes-content",
  themeColor: "#000000",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-dvh bg-zinc-950 text-zinc-50 antialiased selection:bg-amber-500/30 selection:text-amber-200">
        <QueryProvider>
          <CapacitorAuthListener />
          {children}
        </QueryProvider>
      </body>
    </html>
  );
}
