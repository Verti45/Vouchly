"use client";

import { useState, useRef, useEffect } from "react";
import { Sparkle } from "@phosphor-icons/react";
import {
  ArrowLeftRight,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  LogOut,
  Moon,
  Pencil,
  RefreshCw,
  Share2,
  Sun,
  Upload,
} from "lucide-react";

export interface HeaderProps {
  brandName?: string;
  onBrandClick?: () => void;
  activeClientName?: string;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  copyToast: boolean;
  onCopyClientLink: () => void;
  onShareClientLink: () => void;
  onUploadClick: () => void;
  displayName: string;
  avatarUrl?: string | null;
  onEditProfile: () => void;
  onSwitchClient: () => void;
  onRefreshData: () => void;
  onSignOut: () => void;
}

export function Header({
  brandName = "Okapi",
  onBrandClick,
  activeClientName,
  theme,
  onToggleTheme,
  copyToast,
  onCopyClientLink,
  onShareClientLink,
  onUploadClick,
  displayName,
  avatarUrl,
  onEditProfile,
  onSwitchClient,
  onRefreshData,
  onSignOut,
}: HeaderProps) {
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [profileMenuOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200/80 dark:border-purple-500/15 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex h-14 items-center justify-between gap-3">
          {/* Left: Brand + Active Client Pill */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBrandClick}
              title="Back to Overview"
              className="flex items-center gap-2.5 shrink-0 rounded-xl pr-1.5 py-0.5 hover:opacity-85 transition cursor-pointer"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-100 dark:bg-[#1a0b2e] text-purple-600 dark:text-[#b583ff] border border-purple-300/40 dark:border-purple-500/20 shadow-sm shadow-purple-500/10">
                <Sparkle weight="duotone" className="h-4 w-4" />
              </div>
              <span className="text-sm font-bold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-purple-600 to-pink-600 dark:from-purple-400 dark:to-pink-500">
                {brandName}
              </span>
            </button>

            {activeClientName && (
              <div className="hidden sm:flex items-center gap-1.5 min-w-0">
                <span className="text-zinc-300 dark:text-zinc-700">/</span>
                <div
                  title={`Active client calendar: ${activeClientName}`}
                  className="inline-flex items-center gap-1.5 max-w-[200px] rounded-xl border border-purple-300/30 dark:border-purple-500/20 bg-purple-50/60 dark:bg-purple-500/10 px-2.5 py-1 text-xs font-medium text-zinc-900 dark:text-zinc-100"
                >
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-purple-600 dark:text-purple-400" />
                  <span className="truncate">{activeClientName}</span>
                </div>
              </div>
            )}
          </div>

          {/* Right: Theme Toggle + Share Link + Upload CTA + Profile Switcher */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                theme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
              title={
                theme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onCopyClientLink}
              title="Copy client link"
              aria-label="Copy client link"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
            >
              {copyToast ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onShareClientLink}
              title="Share client link"
              aria-label="Share client link"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onUploadClick}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-md shadow-purple-500/20 transition hover:opacity-90 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload</span>
            </button>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                <span className="flex h-5 w-5 items-center justify-center overflow-hidden rounded-md bg-purple-500/15 text-[10px] font-bold text-purple-700 dark:text-purple-300">
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    displayName.slice(0, 2).toUpperCase()
                  )}
                </span>
                <span className="hidden sm:inline max-w-[96px] truncate">
                  {displayName}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1.5 shadow-2xl text-xs z-50">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onEditProfile();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />
                    <span>Edit Profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onSwitchClient();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                    <span>Switch Client</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onRefreshData();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Refresh Data</span>
                  </button>
                  <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onSignOut();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-red-600 dark:text-red-300 hover:bg-red-500/10 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
