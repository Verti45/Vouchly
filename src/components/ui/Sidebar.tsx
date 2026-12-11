"use client";

import { useState, useEffect } from "react";
import {
  Bot,
  ChevronRight,
  Clock,
  FileText,
  FolderArchive,
  LogOut,
  Megaphone,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Rocket,
  ScrollText,
  Sparkles,
  Sun,
  Target,
  UserCircle,
  Users,
  Video,
  Wand2,
  PanelsTopLeft,
} from "lucide-react";

const VIPSCALE_BASE = "https://tools.vipscaleph.com";
const NEXUS_URL = "https://nexus.vipscaleph.com";
const DM_AGENT_URL = "https://dm-agent.vipscaleph.com";
const COLLAPSE_STORAGE_KEY = "okapi-sidebar-collapsed";

export interface SidebarProps {
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onSignOut: () => void;
  onOkapiClick?: () => void;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  colorClass: string;
  hasChevron?: boolean;
}

const MANAGEMENT_ITEMS: NavItem[] = [
  {
    label: "Management",
    href: `${VIPSCALE_BASE}/protected/dashboard`,
    icon: Rocket,
    colorClass: "text-sky-400",
    hasChevron: true,
  },
  {
    label: "Tracker",
    href: `${VIPSCALE_BASE}/protected/time-tracking`,
    icon: Clock,
    colorClass: "text-pink-500",
    hasChevron: true,
  },
  {
    label: "Client",
    href: `${VIPSCALE_BASE}/protected/client-onboarding`,
    icon: Users,
    colorClass: "text-purple-400",
    hasChevron: true,
  },
  {
    label: "Contracts",
    href: `${VIPSCALE_BASE}/protected/contracts`,
    icon: ScrollText,
    colorClass: "text-amber-400",
    hasChevron: true,
  },
];

const TOOLS_SUB_ITEMS: NavItem[] = [
  {
    label: "VPS Generator",
    href: `${VIPSCALE_BASE}/protected/vps-generator`,
    icon: Target,
    colorClass: "text-orange-400",
  },
  {
    label: "Prompt Generator",
    href: `${VIPSCALE_BASE}/protected/prompt-generator`,
    icon: Sparkles,
    colorClass: "text-pink-500",
  },
  {
    label: "Landing Page Copy",
    href: `${VIPSCALE_BASE}/protected/landing-page-copy`,
    icon: PanelsTopLeft,
    colorClass: "text-purple-400",
  },
  {
    label: "Video Transcriber",
    href: `${VIPSCALE_BASE}/protected/video-transcriber`,
    icon: FileText,
    colorClass: "text-cyan-400",
  },
];

const MARKETING_ITEMS: NavItem[] = [
  {
    label: "Ads",
    href: `${VIPSCALE_BASE}/protected/video-ads-script-generator`,
    icon: Megaphone,
    colorClass: "text-orange-400",
    hasChevron: true,
  },
  {
    label: "Content Creation",
    href: `${VIPSCALE_BASE}/protected/content-creation`,
    icon: Video,
    colorClass: "text-orange-500",
    hasChevron: true,
  },
];

const AI_PRODUCTION_ITEMS: NavItem[] = [
  {
    label: "AI Avatar",
    href: `${VIPSCALE_BASE}/protected/kling`,
    icon: UserCircle,
    colorClass: "text-indigo-400",
    hasChevron: true,
  },
  {
    label: "Generation",
    href: `${VIPSCALE_BASE}/protected/image-generation`,
    icon: Wand2,
    colorClass: "text-purple-400",
    hasChevron: true,
  },
];

const OTHER_ITEMS: NavItem[] = [
  {
    label: "OLD",
    href: `${VIPSCALE_BASE}/protected/reel-script-generator`,
    icon: FolderArchive,
    colorClass: "text-purple-400",
    hasChevron: true,
  },
];

export function Sidebar({
  theme,
  onToggleTheme,
  onSignOut,
  onOkapiClick,
}: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(true);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(COLLAPSE_STORAGE_KEY);
      if (saved === "true") setCollapsed(true);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COLLAPSE_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const renderExternalLink = (item: NavItem) => {
    const Icon = item.icon;
    return (
      <a
        key={item.label}
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
        title={collapsed ? item.label : undefined}
        className={`flex items-center rounded-lg text-sm transition-colors text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 ${
          collapsed ? "justify-center h-9 w-9 mx-auto" : "gap-2.5 px-2.5 py-1.5"
        }`}
      >
        <Icon className={`size-4 shrink-0 ${item.colorClass}`} />
        {!collapsed && (
          <>
            <span className="flex-1 truncate text-[13px]">{item.label}</span>
            {item.hasChevron && (
              <ChevronRight className="size-3.5 text-zinc-400 dark:text-zinc-500 shrink-0" />
            )}
          </>
        )}
      </a>
    );
  };

  return (
    <aside
      className={`sticky top-0 h-screen shrink-0 border-r border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#0c0c0e] flex flex-col justify-between transition-all duration-200 select-none ${
        collapsed ? "w-[56px]" : "w-[220px]"
      }`}
    >
      {/* Top Brand */}
      <div className="flex flex-col min-h-0 flex-1">
        <div
          className={`flex items-center h-14 px-3 border-b border-zinc-200/70 dark:border-zinc-800/70 shrink-0 ${
            collapsed ? "justify-center" : "gap-2.5"
          }`}
        >
          <a
            href={VIPSCALE_BASE}
            target="_blank"
            rel="noopener noreferrer"
            title="VIP Scale"
            className="flex items-center gap-2.5 min-w-0"
          >
            <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 text-white shadow-md shadow-purple-500/20">
              <Sparkles className="size-4" />
            </div>
            {!collapsed && (
              <span className="text-sm font-bold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-purple-500 to-pink-500 truncate">
                VIP Scale
              </span>
            )}
          </a>
        </div>

        {/* Scrollable Nav */}
        <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
          {/* Management */}
          <div>
            {!collapsed && (
              <div className="px-2.5 pb-1 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                Management
              </div>
            )}
            <div className="space-y-0.5">
              {MANAGEMENT_ITEMS.map(renderExternalLink)}
            </div>
          </div>

          {/* Marketing */}
          <div>
            {!collapsed && (
              <div className="px-2.5 pb-1 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                Marketing
              </div>
            )}
            <div className="space-y-0.5">
              {/* Tools collapsible with Okapi inside */}
              <button
                type="button"
                onClick={() => {
                  if (collapsed) {
                    setCollapsed(false);
                    setToolsOpen(true);
                  } else {
                    setToolsOpen((v) => !v);
                  }
                }}
                title={collapsed ? "Tools" : undefined}
                className={`flex items-center w-full rounded-lg text-sm transition-colors text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 cursor-pointer ${
                  collapsed
                    ? "justify-center h-9 w-9 mx-auto"
                    : "gap-2.5 px-2.5 py-1.5"
                }`}
              >
                <Sparkles className="size-4 shrink-0 text-pink-500" />
                {!collapsed && (
                  <>
                    <span className="flex-1 text-left truncate text-[13px]">
                      Tools
                    </span>
                    <ChevronRight
                      className={`size-3.5 text-zinc-400 dark:text-zinc-500 shrink-0 transition-transform ${
                        toolsOpen ? "rotate-90" : ""
                      }`}
                    />
                  </>
                )}
              </button>

              {!collapsed && toolsOpen && (
                <div className="ml-3.5 pl-2.5 border-l border-zinc-200 dark:border-zinc-800 space-y-0.5 my-1">
                  {TOOLS_SUB_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <a
                        key={item.label}
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors"
                      >
                        <Icon className={`size-3.5 shrink-0 ${item.colorClass}`} />
                        <span className="truncate">{item.label}</span>
                      </a>
                    );
                  })}
                  <button
                    type="button"
                    onClick={onOkapiClick}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] font-medium bg-zinc-100 dark:bg-zinc-800/90 text-zinc-900 dark:text-zinc-50 cursor-pointer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/okapi-logo.jpg"
                      alt="Okapi"
                      className="size-3.5 shrink-0 rounded object-cover"
                    />
                    <span className="truncate">Okapi</span>
                  </button>
                </div>
              )}

              {MARKETING_ITEMS.map(renderExternalLink)}
            </div>
          </div>

          {/* AI Production */}
          <div>
            {!collapsed && (
              <div className="px-2.5 pb-1 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                AI Production
              </div>
            )}
            <div className="space-y-0.5">
              {AI_PRODUCTION_ITEMS.map(renderExternalLink)}
            </div>
          </div>

          {/* Others */}
          <div>
            {!collapsed && (
              <div className="px-2.5 pb-1 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                Others
              </div>
            )}
            <div className="space-y-0.5">
              {OTHER_ITEMS.map(renderExternalLink)}
            </div>
          </div>
        </div>
      </div>

      {/* Footer — matches VIPScale & Nexus */}
      <div className="px-2 py-2 border-t border-zinc-200/70 dark:border-zinc-800/70 space-y-0.5 shrink-0">
        <a
          href={DM_AGENT_URL}
          target="_blank"
          rel="noopener noreferrer"
          title={collapsed ? "DM Agent" : undefined}
          className={`flex items-center rounded-lg text-sm transition-colors text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 ${
            collapsed
              ? "justify-center h-9 w-9 mx-auto"
              : "w-full gap-2.5 px-2.5 py-1.5"
          }`}
        >
          <Bot className="size-4 shrink-0 text-fuchsia-500" />
          {!collapsed && <span className="text-[13px]">DM Agent</span>}
        </a>

        <a
          href={NEXUS_URL}
          target="_blank"
          rel="noopener noreferrer"
          title={collapsed ? "Nexus" : undefined}
          className={`flex items-center rounded-lg text-sm transition-colors text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 ${
            collapsed
              ? "justify-center h-9 w-9 mx-auto"
              : "w-full gap-2.5 px-2.5 py-1.5"
          }`}
        >
          <div className="size-4 shrink-0 rounded bg-indigo-500 flex items-center justify-center">
            <span className="text-[10px] font-bold text-white leading-none">
              N
            </span>
          </div>
          {!collapsed && <span className="text-[13px]">Nexus</span>}
        </a>

        <button
          type="button"
          onClick={onOkapiClick}
          title={collapsed ? "Okapi" : undefined}
          className={`flex items-center rounded-lg text-sm font-medium bg-zinc-100 dark:bg-zinc-800/80 text-zinc-900 dark:text-zinc-50 cursor-pointer ${
            collapsed
              ? "justify-center h-9 w-9 mx-auto"
              : "w-full gap-2.5 px-2.5 py-1.5 text-left"
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/okapi-logo.jpg"
            alt="Okapi"
            className="size-4 shrink-0 rounded object-cover"
          />
          {!collapsed && <span className="text-[13px] truncate">Okapi</span>}
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={collapsed ? "Toggle Theme" : undefined}
          className={`flex items-center rounded-lg text-sm transition-colors text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 cursor-pointer ${
            collapsed
              ? "justify-center h-9 w-9 mx-auto"
              : "w-full gap-2.5 px-2.5 py-1.5 text-left"
          }`}
        >
          {theme === "dark" ? (
            <Moon className="size-4 shrink-0 text-purple-400" />
          ) : (
            <Sun className="size-4 shrink-0 text-amber-500" />
          )}
          {!collapsed && <span className="text-[13px]">Toggle Theme</span>}
        </button>

        <button
          type="button"
          onClick={onSignOut}
          title={collapsed ? "Sign Out" : undefined}
          className={`flex items-center rounded-lg text-sm transition-colors text-zinc-800 dark:text-zinc-100 hover:bg-red-500/10 hover:text-red-500 cursor-pointer ${
            collapsed
              ? "justify-center h-9 w-9 mx-auto"
              : "w-full gap-2.5 px-2.5 py-1.5 text-left"
          }`}
        >
          <LogOut className="size-4 shrink-0 text-red-500" />
          {!collapsed && <span className="text-[13px]">Sign Out</span>}
        </button>

        <button
          type="button"
          onClick={toggleCollapsed}
          title={collapsed ? "Expand menu" : "Collapse menu"}
          className={`flex items-center rounded-lg text-xs transition-colors text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 cursor-pointer pt-1 ${
            collapsed
              ? "justify-center h-8 w-9 mx-auto"
              : "w-full gap-2.5 px-2.5 py-1.5 text-left"
          }`}
        >
          {collapsed ? (
            <PanelLeftOpen className="size-4 shrink-0" />
          ) : (
            <>
              <PanelLeftClose className="size-4 shrink-0" />
              <span>Collapse menu</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
