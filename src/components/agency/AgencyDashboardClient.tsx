"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "motion/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Sparkle,
  ClockCountdown,
  CheckCircle,
  WarningCircle,
  UsersThree,
  Monitor,
} from "@phosphor-icons/react";
import {
  Upload,
  Plus,
  Calendar,
  Loader2,
  Mail,
  Copy,
  Check,
  RefreshCw,
  ChevronDown,
  UserCheck,
  LogOut,
  X,
  MessageSquare,
  Film,
  Image as ImageIcon,
  Pencil,
  Sun,
  Moon,
} from "lucide-react";
import type {
  ClientWorkspace,
  ContentItem,
  SocialPlatform,
} from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import { StatusBadge } from "@/components/StatusBadge";
import { UploadContentModal } from "@/components/agency/UploadContentModal";
import {
  AgencyProfilePicker,
  type AgencyAccountProfile,
} from "@/components/agency/AgencyProfilePicker";
import { EditAgencyProfileModal } from "@/components/agency/EditAgencyProfileModal";
import { AgencyOverviewCalendar } from "@/components/agency/AgencyOverviewCalendar";
import { ApprovedCalendar } from "@/components/client/ApprovedCalendar";
import { VersionHistoryTimeline } from "@/components/agency/VersionHistoryTimeline";
import {
  readSharedContent,
  writeSharedContent,
  readSharedFeedback,
  subscribeSharedSync,
  type SharedContentItem,
} from "@/lib/vouchlySync";
import { DEFAULT_DEMO_CONTENT } from "@/lib/demoContent";
import type {
  AnnotationLine,
  AnnotationText,
} from "@/components/client/PreviewAnnotationCanvas";

const PreviewAnnotationCanvas = dynamic(
  () =>
    import("@/components/client/PreviewAnnotationCanvas").then(
      (mod) => mod.PreviewAnnotationCanvas
    ),
  { ssr: false }
);

type DashboardTab =
  | "overview"
  | "pending"
  | "approved"
  | "changes_requested"
  | "clients";

interface FeedbackNote {
  id: string;
  comment: string;
  annotation_count?: number;
  lines?: AnnotationLine[];
  texts?: AnnotationText[];
  stage_width?: number;
  stage_height?: number;
  author_name?: string;
  created_at: string;
}

const PROFILE_STORAGE_KEY = "vouchly_active_agency_profile_id";
const LOCAL_PROFILES_KEY = "vouchly_local_agency_profiles";
const DEFAULT_AGENCY_PROFILES: AgencyAccountProfile[] = [
  {
    user_id: "agency-owner",
    role: "owner",
    full_name: "Agency Owner",
    email: "owner@vouchly.local",
    avatar_url: null,
  },
  {
    user_id: "agency-producer",
    role: "admin",
    full_name: "Content Producer",
    email: "producer@vouchly.local",
    avatar_url: null,
  },
];
const DEFAULT_CLIENTS: ClientWorkspace[] = [
  {
    id: "client-1",
    agency_id: "agency-1",
    name: "Lumina Skincare",
    slug: "lumina-skincare",
    created_at: new Date().toISOString(),
  },
];

export function AgencyDashboardClient() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
  const [agencyId, setAgencyId] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | undefined>(
    undefined
  );
  const [profiles, setProfiles] = useState<AgencyAccountProfile[]>([]);
  const [activeProfile, setActiveProfile] =
    useState<AgencyAccountProfile | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);

  const [clients, setClients] = useState<ClientWorkspace[]>([]);
  const [selectedClientFilter, setSelectedClientFilter] = useState<string>("all");
  const [content, setContent] = useState<SharedContentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadInitialDate, setUploadInitialDate] = useState<string | null>(
    null
  );
  const [uploadInitialFile, setUploadInitialFile] = useState<File | null>(null);
  const [newClientName, setNewClientName] = useState("");
  const [creatingClient, setCreatingClient] = useState(false);

  const [inviteEmails, setInviteEmails] = useState<Record<string, string>>({});
  const [invitingClientId, setInvitingClientId] = useState<string | null>(null);
  const [inviteLinks, setInviteLinks] = useState<Record<string, string>>({});
  const [copiedClientId, setCopiedClientId] = useState<string | null>(null);

  const [feedbackByContentId, setFeedbackByContentId] = useState<
    Record<string, FeedbackNote[]>
  >({});
  const [reuploadingId, setReuploadingId] = useState<string | null>(null);
  const [selectedContentDetail, setSelectedContentDetail] =
    useState<SharedContentItem | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [editingProfile, setEditingProfile] =
    useState<AgencyAccountProfile | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem("vouchly_theme");
    const nextTheme = saved === "light" ? "light" : "dark";
    setTheme(nextTheme);
    document.documentElement.classList.remove("dark", "light");
    document.documentElement.classList.add(nextTheme);
  }, []);

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("vouchly_theme", nextTheme);
      } catch {}
      document.documentElement.classList.remove("dark", "light");
      document.documentElement.classList.add(nextTheme);
    }
  }

  function handleSaveEditedProfile(updated: AgencyAccountProfile) {
    const next = profiles.map((p) =>
      p.user_id === updated.user_id ? updated : p
    );
    setProfiles(next);
    if (activeProfile?.user_id === updated.user_id) {
      setActiveProfile(updated);
    }
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(LOCAL_PROFILES_KEY, JSON.stringify(next));
      } catch {}
    }
  }

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      let localProfiles: AgencyAccountProfile[] = DEFAULT_AGENCY_PROFILES;
      if (typeof window !== "undefined") {
        try {
          const raw = window.localStorage.getItem(LOCAL_PROFILES_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
              localProfiles = parsed;
            }
          }
        } catch {}
      }

      // Check client-side Supabase session first so unauthenticated agency mode doesn't trigger 401 console errors
      let hasSession = false;
      try {
        const supabase = createClient();
        const { data: sessionData } = await supabase.auth.getSession();
        hasSession = Boolean(sessionData?.session);
      } catch {}

      const meRes = hasSession ? await fetch("/api/me") : null;
      if (!meRes || !meRes.ok) {
        // Agency works seamlessly without Google OAuth using local profiles & shared sync
        setProfiles(localProfiles);
        setClients((prev) => (prev.length > 0 ? prev : DEFAULT_CLIENTS));
        setContent(readSharedContent<SharedContentItem>(DEFAULT_DEMO_CONTENT));
        setFeedbackByContentId(readSharedFeedback() as Record<string, FeedbackNote[]>);
        if (typeof window !== "undefined") {
          const savedId = window.sessionStorage.getItem(PROFILE_STORAGE_KEY);
          if (savedId) {
            const matched = localProfiles.find((p) => p.user_id === savedId);
            if (matched) setActiveProfile(matched);
          }
        }
        setLoading(false);
        return;
      }

      const [clientsRes, contentRes] = await Promise.all([
        fetch("/api/clients"),
        fetch("/api/content"),
      ]);

      const meJson = await meRes.json();
      const uid = meJson.profile?.id as string | undefined;
      setCurrentUserId(uid);
      const firstAgency = meJson.agency_memberships?.[0]?.agency_id ?? null;
      setAgencyId(firstAgency);

      const loadedProfiles: AgencyAccountProfile[] =
        Array.isArray(meJson.agency_profiles) &&
        meJson.agency_profiles.length > 0
          ? meJson.agency_profiles
          : meJson.profile
            ? [
                {
                  user_id: meJson.profile.id,
                  role: meJson.agency_memberships?.[0]?.role ?? "owner",
                  full_name: meJson.profile.full_name ?? null,
                  email: meJson.profile.email ?? "",
                  avatar_url: meJson.profile.avatar_url ?? null,
                },
              ]
            : localProfiles;

      setProfiles(loadedProfiles);

      if (typeof window !== "undefined" && loadedProfiles.length > 0) {
        const savedId = window.sessionStorage.getItem(PROFILE_STORAGE_KEY);
        if (savedId) {
          const matched = loadedProfiles.find((p) => p.user_id === savedId);
          if (matched) setActiveProfile(matched);
        }
      }

      if (clientsRes.ok) {
        const clientsJson = await clientsRes.json();
        const loadedClients = (clientsJson.clients ?? []).map((c: ClientWorkspace) => ({
          ...c,
          slug: c.slug ?? c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        }));
        setClients(loadedClients.length > 0 ? loadedClients : DEFAULT_CLIENTS);
      }

      if (contentRes.ok) {
        const contentJson = await contentRes.json();
        const serverContent = contentJson.content ?? [];
        if (firstAgency && serverContent.length > 0) {
          setContent(serverContent);
        } else {
          setContent(readSharedContent<SharedContentItem>(DEFAULT_DEMO_CONTENT));
          setFeedbackByContentId(
            readSharedFeedback() as Record<string, FeedbackNote[]>
          );
        }
      }
    } catch {
      setProfiles(DEFAULT_AGENCY_PROFILES);
      setClients((prev) => (prev.length > 0 ? prev : DEFAULT_CLIENTS));
    } finally {
      setLoading(false);
    }
  }, []);

  const { refetch: refetchDashboard } = useQuery({
    queryKey: ["agency-dashboard"],
    queryFn: async () => {
      await loadDashboard();
      return true;
    },
    staleTime: 30_000,
  });

  useEffect(() => {
    return subscribeSharedSync(() => {
      if (!agencyId) {
        setContent(readSharedContent<SharedContentItem>(DEFAULT_DEMO_CONTENT));
        setFeedbackByContentId(readSharedFeedback() as Record<string, FeedbackNote[]>);
      } else {
        void queryClient.invalidateQueries({ queryKey: ["agency-dashboard"] });
      }
    });
  }, [agencyId, queryClient]);

  async function confirmSignOutAction() {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(PROFILE_STORAGE_KEY);
    }
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {}
    setConfirmSignOut(false);
    setActiveProfile(null);
    setProfileMenuOpen(false);
  }

  const scopedContent = useMemo(() => {
    if (selectedClientFilter === "all") return content;
    return content.filter((c) => c.client_id === selectedClientFilter);
  }, [content, selectedClientFilter]);

  const pendingItems = scopedContent.filter(
    (c) => c.status === "pending" || c.status === "resubmitted"
  );
  const approvedItems = scopedContent.filter((c) => c.status === "approved");
  const changesItems = scopedContent.filter(
    (c) => c.status === "changes_requested"
  );

  const pendingCount = pendingItems.length;
  const approvedCount = approvedItems.length;
  const changesCount = changesItems.length;

  const filteredContent =
    activeTab === "overview"
      ? scopedContent
      : activeTab === "pending"
        ? pendingItems
        : activeTab === "approved"
          ? approvedItems
          : activeTab === "changes_requested"
            ? changesItems
            : [];

  async function uploadFileToStorage(clientId: string, file: File) {
    const urlRes = await fetch("/api/media/upload-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        filename: file.name,
        content_type: file.type || "image/png",
      }),
    });
    const urlJson = await urlRes.json();
    if (!urlRes.ok) {
      throw new Error(urlJson.error || "Failed to get upload URL");
    }

    const putRes = await fetch(urlJson.signed_url, {
      method: "PUT",
      headers: { "Content-Type": file.type || "application/octet-stream" },
      body: file,
    });
    if (!putRes.ok) {
      throw new Error("Failed to upload media file to storage");
    }

    return {
      media_path: urlJson.media_path as string,
      media_type: file.type || "image/png",
    };
  }

  async function createClientWorkspace(name: string): Promise<ClientWorkspace | null> {
    if (!agencyId) {
      const localClient: ClientWorkspace = {
        id: `client-${Date.now()}`,
        agency_id: "agency-1",
        name,
        slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        created_at: new Date().toISOString(),
      };
      setClients((prev) => [localClient, ...prev]);
      return localClient;
    }
    const res = await fetch("/api/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agency_id: agencyId, name }),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || "Failed to create client workspace");
    }
    const created: ClientWorkspace = {
      ...json.client,
      slug:
        json.client.slug ??
        json.client.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    };
    setClients((prev) => [created, ...prev]);
    return created;
  }

  async function handleAddClient(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newClientName.trim();
    if (!trimmed) return;
    setCreatingClient(true);
    setErrorMsg(null);
    try {
      await createClientWorkspace(trimmed);
      setNewClientName("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to create client."
      );
    } finally {
      setCreatingClient(false);
    }
  }

  async function handleUploadSubmit(payload: {
    clientId: string;
    title: string;
    caption: string;
    platform: SocialPlatform;
    plannedPostDate: string;
    file: File | null;
  }) {
    if (!payload.file) {
      throw new Error("Please select an image or video file.");
    }
    if (!agencyId) {
      const now = new Date().toISOString();
      const mediaType: "video" | "image" = payload.file.type.startsWith("video/")
        ? "video"
        : "image";
      let mediaUrl: string | undefined;
      if (payload.file.size <= 2 * 1024 * 1024) {
        mediaUrl = await new Promise<string | undefined>((resolve) => {
          const reader = new FileReader();
          reader.onload = () =>
            resolve(typeof reader.result === "string" ? reader.result : undefined);
          reader.onerror = () => resolve(undefined);
          reader.readAsDataURL(payload.file!);
        });
      }
      const objectUrl =
        !mediaUrl && typeof URL !== "undefined"
          ? URL.createObjectURL(payload.file)
          : undefined;

      const uniqueId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? `content-${crypto.randomUUID()}`
          : `content-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      const localItem: SharedContentItem = {
        id: uniqueId,
        client_id: payload.clientId,
        title: payload.title,
        caption: payload.caption || null,
        platform: payload.platform,
        planned_post_date: payload.plannedPostDate || null,
        status: "pending",
        current_version_id: `ver-${Date.now()}`,
        created_by: activeProfile?.user_id ?? "agency-owner",
        created_at: now,
        updated_at: now,
        media_type: mediaType,
        media_url: mediaUrl ?? objectUrl,
        version_number: 1,
      };
      const next = [localItem, ...content];
      setContent(next);
      writeSharedContent(next);
      return;
    }
    const { media_path, media_type } = await uploadFileToStorage(
      payload.clientId,
      payload.file
    );

    const plannedIso = payload.plannedPostDate
      ? `${payload.plannedPostDate}T12:00:00.000Z`
      : null;

    const res = await fetch("/api/content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: payload.clientId,
        title: payload.title,
        caption: payload.caption || null,
        platform: payload.platform,
        planned_post_date: plannedIso,
        media_path,
        media_type,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || "Failed to save content item");
    }
    setContent((prev) => [json.content, ...prev]);
  }

  async function handleInviteClient(clientId: string) {
    const email = (inviteEmails[clientId] ?? "").trim();
    if (!email) return;
    setInvitingClientId(clientId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/clients/${clientId}/invitations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role: "approver" }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to create invitation");
      }
      const token = json.invitation?.token;
      if (token && typeof window !== "undefined") {
        setInviteLinks((prev) => ({
          ...prev,
          [clientId]: `${window.location.origin}/invite?token=${token}`,
        }));
      }
      setInviteEmails((prev) => ({ ...prev, [clientId]: "" }));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to invite client."
      );
    } finally {
      setInvitingClientId(null);
    }
  }

  async function handleLoadFeedback(contentId: string) {
    try {
      const res = await fetch(`/api/content/${contentId}/feedback`);
      if (!res.ok) return;
      const json = await res.json();
      setFeedbackByContentId((prev) => ({
        ...prev,
        [contentId]: json.feedback ?? [],
      }));
    } catch {}
  }

  async function handleReuploadRevision(item: SharedContentItem, file: File) {
    setReuploadingId(item.id);
    setErrorMsg(null);
    try {
      if (!agencyId) {
        const mediaType: "video" | "image" = file.type.startsWith("video/")
          ? "video"
          : "image";
        let mediaUrl: string | undefined;
        if (file.size <= 2 * 1024 * 1024) {
          mediaUrl = await new Promise<string | undefined>((resolve) => {
            const reader = new FileReader();
            reader.onload = () =>
              resolve(typeof reader.result === "string" ? reader.result : undefined);
            reader.onerror = () => resolve(undefined);
            reader.readAsDataURL(file);
          });
        } else if (typeof URL !== "undefined") {
          mediaUrl = URL.createObjectURL(file);
        }
        const next = content.map((c) =>
          c.id === item.id
            ? {
                ...c,
                status: "resubmitted" as const,
                media_type: mediaType,
                media_url: mediaUrl ?? c.media_url,
                version_number: (c.version_number ?? 1) + 1,
                previous_feedback: c.last_feedback || c.previous_feedback,
                updated_at: new Date().toISOString(),
              }
            : c
        );
        setContent(next);
        writeSharedContent(next);
        return;
      }
      const { media_path, media_type } = await uploadFileToStorage(
        item.client_id,
        file
      );
      const res = await fetch(`/api/content/${item.id}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ media_path, media_type }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to upload revision");
      }
      setContent((prev) =>
        prev.map((c) =>
          c.id === item.id
            ? {
                ...c,
                status: "resubmitted",
                current_version_id: json.version?.id ?? c.current_version_id,
              }
            : c
        )
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to upload revision."
      );
    } finally {
      setReuploadingId(null);
    }
  }

  // 1. Loading state
  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-zinc-400">
        <div className="flex items-center gap-2.5 text-xs">
          <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
          <span>Loading agency workspace...</span>
        </div>
      </main>
    );
  }

  // 2. Netflix-Style Agency Profile Picker (no Google OAuth required)
  if (!activeProfile && profiles.length > 0) {
    return (
      <>
        <AgencyProfilePicker
          profiles={profiles}
          currentUserId={currentUserId}
          onSelectProfile={(prof) => {
            setActiveProfile(prof);
            if (typeof window !== "undefined") {
              window.sessionStorage.setItem(PROFILE_STORAGE_KEY, prof.user_id);
            }
          }}
          onAddProfile={(name, role) => {
            const created: AgencyAccountProfile = {
              user_id: `agency-${Date.now()}`,
              role,
              full_name: name,
              email: `${name.toLowerCase().replace(/[^a-z0-9]+/g, ".")}@vouchly.local`,
              avatar_url: null,
            };
            const next = [...profiles, created];
            setProfiles(next);
            setActiveProfile(created);
            if (typeof window !== "undefined") {
              window.localStorage.setItem(LOCAL_PROFILES_KEY, JSON.stringify(next));
              window.sessionStorage.setItem(PROFILE_STORAGE_KEY, created.user_id);
            }
          }}
          onEditProfile={(prof) => setEditingProfile(prof)}
        />
        <EditAgencyProfileModal
          open={Boolean(editingProfile)}
          profile={editingProfile}
          onClose={() => setEditingProfile(null)}
          onSave={handleSaveEditedProfile}
        />
      </>
    );
  }

  const activeDisplayName =
    activeProfile?.full_name ||
    activeProfile?.email?.split("@")[0] ||
    "Agency";

  const tabs: { id: DashboardTab; label: string; count?: number }[] = [
    { id: "overview", label: "Overview" },
    { id: "pending", label: "Pending", count: pendingCount },
    { id: "approved", label: "Approved", count: approvedCount },
    { id: "changes_requested", label: "Changes", count: changesCount },
    { id: "clients", label: "Clients", count: clients.length },
  ];

  return (
    <>
      {/* ── Web-Only Guard for Mobile Screens ── */}
      <main className="flex md:hidden min-h-screen flex-col items-center justify-center bg-zinc-950 px-6 py-12 text-center text-zinc-50">
        <div className="max-w-xs space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-950 text-zinc-200">
            <Monitor weight="duotone" className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-base font-semibold text-zinc-50">
              Agency Dashboard is Web-Only
            </h1>
            <p className="text-xs leading-relaxed text-zinc-400">
              Please open the Agency Dashboard on a desktop or laptop browser
              for the full content calendar and drag-and-drop uploads.
            </p>
          </div>
          <Link
            href="/client"
            className="inline-flex w-full items-center justify-center rounded-full bg-zinc-50 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 transition"
          >
            Go to Mobile Client Feed
          </Link>
        </div>
      </main>

      <div className="hidden md:flex min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50 flex-col transition-colors">
      {/* ── Sticky Responsive Top Navbar ── */}
      <header className="sticky top-0 z-40 border-b border-zinc-200 dark:border-zinc-800/90 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex h-14 items-center justify-between gap-3">
            {/* Left: Brand + Client Filter */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex items-center gap-2 shrink-0">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800">
                  <Sparkle weight="duotone" className="h-4 w-4" />
                </div>
                <span className="text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                  Vouchly
                </span>
              </div>

              {clients.length > 0 && (
                <select
                  value={selectedClientFilter}
                  onChange={(e) => setSelectedClientFilter(e.target.value)}
                  aria-label="Filter by client workspace"
                  className="hidden sm:block max-w-[180px] truncate rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-1 text-xs text-zinc-800 dark:text-zinc-200 focus:border-amber-500 focus:outline-none"
                >
                  <option value="all">All Clients ({clients.length})</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Center: Desktop Nav Tabs */}
            <nav className="hidden md:flex items-center gap-1">
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium border transition cursor-pointer ${
                      isActive
                        ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-50 dark:bg-zinc-50 dark:text-zinc-950 font-semibold"
                        : "border-zinc-200 bg-zinc-100/70 text-zinc-600 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-300 dark:hover:text-zinc-100"
                    }`}
                  >
                    <span>{tab.label}</span>
                    {typeof tab.count === "number" && (
                      <span
                        className={`text-[10px] ${
                          isActive
                            ? "text-zinc-300 dark:text-zinc-700"
                            : "text-zinc-500 dark:text-zinc-400"
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Right: Theme Toggle + Upload CTA + Profile Switcher */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleTheme}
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
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                {theme === "dark" ? (
                  <Sun className="h-3.5 w-3.5" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setUploadInitialDate(null);
                  setUploadInitialFile(null);
                  setUploadOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 dark:bg-zinc-50 px-3.5 py-1.5 text-xs font-semibold text-zinc-50 dark:text-zinc-950 transition hover:bg-zinc-700 dark:hover:bg-zinc-200 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload</span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  <span className="flex h-5 w-5 items-center justify-center overflow-hidden rounded-md bg-amber-500/20 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                    {activeProfile?.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={activeProfile.avatar_url}
                        alt={activeDisplayName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      activeDisplayName.slice(0, 2).toUpperCase()
                    )}
                  </span>
                  <span className="hidden sm:inline max-w-[96px] truncate">
                    {activeDisplayName}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1.5 shadow-2xl text-xs z-50">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setEditingProfile(activeProfile);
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
                        setActiveProfile(null);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <UserCheck className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                      <span>Switch Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void refetchDashboard();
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
                        setConfirmSignOut(true);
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

          {/* Mobile Horizontal Scrollable Nav Row (scrollbar hidden) */}
          <nav className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-2.5 pt-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-medium border transition cursor-pointer ${
                    isActive
                      ? "border-zinc-50 bg-zinc-50 text-zinc-950 font-semibold"
                      : "border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:text-zinc-100"
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.count === "number" && (
                    <span className={`text-[10px] ${isActive ? "text-zinc-700" : "text-zinc-400"}`}>
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* ── Main Content ── */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-4 pb-20 sm:py-6 sm:pb-10 space-y-4 sm:space-y-6">
        {errorMsg && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {errorMsg}
          </div>
        )}

        {/* Mobile Client Workspace Filter */}
        {clients.length > 0 && (
          <div className="sm:hidden">
            <select
              value={selectedClientFilter}
              onChange={(e) => setSelectedClientFilter(e.target.value)}
              aria-label="Filter by client workspace"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/80 px-3 py-2 text-xs text-zinc-200 focus:border-amber-500 focus:outline-none"
            >
              <option value="all">All Clients ({clients.length})</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Compact 2x2 Mobile / 4-col Desktop KPI Grid */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setActiveTab("pending")}
            className="text-left rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 hover:border-zinc-300 dark:hover:border-zinc-700 p-4 sm:p-5 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Pending</span>
              <ClockCountdown weight="duotone" className="h-4 w-4 text-zinc-400" />
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-50">{pendingCount}</p>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("approved")}
            className="text-left rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 hover:border-zinc-300 dark:hover:border-zinc-700 p-4 sm:p-5 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Approved</span>
              <CheckCircle weight="duotone" className="h-4 w-4 text-zinc-400" />
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-50">{approvedCount}</p>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("changes_requested")}
            className="text-left rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 hover:border-zinc-300 dark:hover:border-zinc-700 p-4 sm:p-5 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Changes</span>
              <WarningCircle weight="duotone" className="h-4 w-4 text-zinc-400" />
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-50">{changesCount}</p>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("clients")}
            className="text-left rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 hover:border-zinc-300 dark:hover:border-zinc-700 p-4 sm:p-5 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Clients</span>
              <UsersThree weight="duotone" className="h-4 w-4 text-zinc-400" />
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-50">{clients.length}</p>
          </button>
        </section>

        {activeTab === "overview" ? (
          <motion.div
            key="tab-overview"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
          >
            <AgencyOverviewCalendar
              items={scopedContent}
              clients={clients}
              onSelectPost={(post) => {
                setSelectedContentDetail(post);
                if (agencyId) void handleLoadFeedback(post.id);
              }}
              onClickDate={(dateKey) => {
                setUploadInitialDate(dateKey);
                setUploadInitialFile(null);
                setUploadOpen(true);
              }}
              onDropFileOnDate={(dateKey, file) => {
                setUploadInitialDate(dateKey);
                setUploadInitialFile(file);
                setUploadOpen(true);
              }}
            />
          </motion.div>
        ) : activeTab === "approved" ? (
          <motion.div
            key="tab-approved"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
          >
            <ApprovedCalendar items={approvedItems} />
          </motion.div>
        ) : activeTab === "clients" ? (
          <motion.section
            key="tab-clients"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="space-y-4"
          >
            <form
              onSubmit={handleAddClient}
              className="flex flex-wrap gap-3 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-4 shadow-xs transition-colors"
            >
              <input
                type="text"
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                placeholder="New client workspace name..."
                className="flex-1 min-w-[200px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none transition-colors"
              />
              <button
                type="submit"
                disabled={creatingClient}
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-50 px-4 py-2 text-xs font-semibold text-zinc-50 dark:text-zinc-950 transition hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer disabled:opacity-50"
              >
                {creatingClient ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>Add Client</span>
              </button>
            </form>

            <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {clients.map((client) => {
                const inviteLink = inviteLinks[client.id];
                return (
                  <div
                    key={client.id}
                    className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4 sm:p-5 space-y-3 shadow-xs hover:border-zinc-300 dark:hover:border-zinc-700 transition-all"
                  >
                    <div>
                      <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {client.name}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        /{client.slug}
                      </p>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="email"
                        value={inviteEmails[client.id] ?? ""}
                        onChange={(e) =>
                          setInviteEmails((prev) => ({
                            ...prev,
                            [client.id]: e.target.value,
                          }))
                        }
                        placeholder="Invite client email..."
                        className="flex-1 min-w-0 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => void handleInviteClient(client.id)}
                        disabled={invitingClientId === client.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1.5 text-[11px] font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition cursor-pointer disabled:opacity-50"
                      >
                        <Mail className="h-3 w-3" />
                        <span>Invite</span>
                      </button>
                    </div>

                    {inviteLink && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-700 dark:text-emerald-200">
                        <span className="truncate">{inviteLink}</span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(inviteLink);
                            setCopiedClientId(client.id);
                            setTimeout(() => setCopiedClientId(null), 1500);
                          }}
                          className="shrink-0 text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 dark:hover:text-white cursor-pointer"
                        >
                          {copiedClientId === client.id ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </motion.section>
        ) : filteredContent.length === 0 ? (
          <motion.section
            key={`tab-empty-${activeTab}`}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/30 p-10 sm:p-12 text-center space-y-3"
          >
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              No content items in this view yet
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Upload your first post to send it for client approval.
            </p>
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 dark:bg-zinc-50 px-4 py-2 text-xs font-semibold text-zinc-50 dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload Content</span>
            </button>
          </motion.section>
        ) : (
          <motion.section
            key={`tab-list-${activeTab}`}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {filteredContent.map((item) => {
              const client = clients.find((c) => c.id === item.client_id);
              const feedbackList = feedbackByContentId[item.id];
              const isVideo =
                item.media_type === "video" ||
                item.platform.toLowerCase() === "tiktok" ||
                item.platform.toLowerCase() === "youtube";
              return (
                <article
                  key={item.id}
                  onClick={() => {
                    setSelectedContentDetail(item);
                    if (agencyId) void handleLoadFeedback(item.id);
                  }}
                  className="flex flex-col justify-between rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 hover:border-zinc-300 dark:hover:border-zinc-700 p-4 sm:p-5 shadow-xs transition-all cursor-pointer"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-lg bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                          {item.platform}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 px-2 py-0.5 text-[10px] text-zinc-600 dark:text-zinc-400">
                          {isVideo ? (
                            <Film className="h-3 w-3 text-amber-500 dark:text-amber-400/80" />
                          ) : (
                            <ImageIcon className="h-3 w-3 text-sky-500 dark:text-sky-400/80" />
                          )}
                          <span>{isVideo ? "Video" : "Photo"}</span>
                        </span>
                      </div>
                      <StatusBadge status={item.status} />
                    </div>
                    <div>
                      <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                        {item.title}
                      </h3>
                      {item.caption && (
                        <p className="mt-1 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                          {item.caption}
                        </p>
                      )}
                    </div>

                    {item.status === "changes_requested" && (
                      <div
                        className="space-y-2.5 pt-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {((feedbackList && feedbackList.length > 0) || item.last_feedback) && (
                          <div className="space-y-1.5 rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-[11px] text-zinc-700 dark:text-zinc-200">
                            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-red-600 dark:text-red-300">
                              <span>Client Feedback</span>
                              {feedbackList?.[0]?.annotation_count ? (
                                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] text-amber-700 dark:text-amber-300">
                                  {feedbackList[0].annotation_count} annotation(s)
                                </span>
                              ) : null}
                            </div>
                            {feedbackList && feedbackList.length > 0 ? (
                              feedbackList.slice(0, 3).map((fb) => (
                                <p key={fb.id} className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                                  • {fb.comment}
                                </p>
                              ))
                            ) : (
                              <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">• {item.last_feedback}</p>
                            )}
                          </div>
                        )}

                        <div className="flex items-center flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedContentDetail(item);
                              if (agencyId) void handleLoadFeedback(item.id);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/80 px-3 py-1.5 text-[11px] font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition cursor-pointer"
                          >
                            <MessageSquare className="h-3 w-3" />
                            <span>View Details</span>
                          </button>
                          <label className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-900 dark:bg-zinc-800 px-3 py-1.5 text-[11px] font-medium text-zinc-50 dark:text-zinc-200 hover:bg-zinc-800 dark:hover:bg-zinc-700 transition cursor-pointer">
                            {reuploadingId === item.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Upload className="h-3 w-3" />
                            )}
                            <span>Upload Revision</span>
                            <input
                              type="file"
                              accept="image/*,video/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleReuploadRevision(item, f);
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-zinc-200/80 dark:border-zinc-800/80 pt-3 text-xs text-zinc-500 dark:text-zinc-400">
                    <span>{client?.name ?? "Unknown Client"}</span>
                    {item.planned_post_date && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {item.planned_post_date.slice(0, 10)}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </motion.section>
        )}
      </main>

      <UploadContentModal
        open={uploadOpen}
        clients={clients}
        initialDate={uploadInitialDate}
        initialFile={uploadInitialFile}
        onClose={() => {
          setUploadOpen(false);
          setUploadInitialDate(null);
          setUploadInitialFile(null);
        }}
        onCreateClient={createClientWorkspace}
        onSubmit={handleUploadSubmit}
      />

      {/* ── Client Feedback & Details Modal ── */}
      {selectedContentDetail && (() => {
        const detail = selectedContentDetail;
        const notes = feedbackByContentId[detail.id] ?? [];
        const latestWithMarks = notes.find(
          (n) => (n.lines?.length ?? 0) > 0 || (n.texts?.length ?? 0) > 0
        );
        const detailLines = latestWithMarks?.lines ?? [];
        const detailTexts = latestWithMarks?.texts ?? [];
        const clientName =
          clients.find((c) => c.id === detail.client_id)?.name ?? "Client";

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/75 p-4 backdrop-blur-sm"
            onClick={() => setSelectedContentDetail(null)}
          >
            <div
              className="w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-700 dark:text-zinc-300">
                      {detail.platform}
                    </span>
                    <StatusBadge status={detail.status} />
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">· {clientName}</span>
                  </div>
                  <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                    {detail.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedContentDetail(null)}
                  className="rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Media Preview + Client Annotations Overlay */}
              {detail.media_url && (
                <div className="flex justify-center rounded-xl border border-zinc-800 bg-black overflow-hidden">
                  <div className="relative inline-block max-h-80">
                    {detail.media_type === "video" ? (
                      <video
                        src={detail.media_url}
                        poster={detail.poster_url}
                        controls
                        className="max-h-80 w-auto object-contain block"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={detail.media_url}
                        alt={detail.title}
                        className="max-h-80 w-auto object-contain block"
                      />
                    )}

                    {(detailLines.length > 0 || detailTexts.length > 0) && (
                      <div className="pointer-events-none absolute inset-0 z-20">
                        <PreviewAnnotationCanvas
                          activeTool={null}
                          color="#f59e0b"
                          lines={detailLines}
                          texts={detailTexts}
                          sourceWidth={latestWithMarks?.stage_width}
                          sourceHeight={latestWithMarks?.stage_height}
                          onLinesChange={() => {}}
                          onTextsChange={() => {}}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {detail.caption && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-3 text-xs text-zinc-700 dark:text-zinc-300">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                    Post Caption
                  </p>
                  <p className="leading-relaxed whitespace-pre-wrap">{detail.caption}</p>
                </div>
              )}

              {/* Client Feedback History */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-red-600 dark:text-red-300">
                  What the Client Wants ({notes.length || (detail.last_feedback ? 1 : 0)})
                </p>
                {notes.length > 0 ? (
                  <div className="space-y-2">
                    {notes.map((fb) => (
                      <div
                        key={fb.id}
                        className="rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                          <span className="font-medium text-zinc-900 dark:text-zinc-200">
                            {fb.author_name || "Client Approver"}
                          </span>
                          <span>
                            {new Date(fb.created_at).toLocaleString([], {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        <p className="text-zinc-800 dark:text-zinc-200">{fb.comment}</p>
                        {(fb.annotation_count ?? 0) > 0 && (
                          <p className="text-[10.5px] text-amber-700 dark:text-amber-300">
                            Includes {fb.annotation_count} visual annotation(s) shown on preview above.
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : detail.last_feedback ? (
                  <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-xs text-zinc-800 dark:text-zinc-200">
                    {detail.last_feedback}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500">
                    No detailed feedback notes recorded yet.
                  </p>
                )}
              </div>

              {/* Version & Approval History Timeline */}
              <VersionHistoryTimeline
                contentId={detail.id}
                currentVersionNumber={detail.version_number ?? 1}
                status={detail.status}
                createdAt={detail.created_at}
                updatedAt={detail.updated_at}
                previousFeedback={detail.previous_feedback}
              />

              <div className="flex items-center justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  {detail.planned_post_date
                    ? `Planned: ${detail.planned_post_date.slice(0, 10)}`
                    : "No planned date set"}
                </span>
                <label className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 dark:bg-zinc-50 px-4 py-2 text-xs font-semibold text-zinc-50 dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition cursor-pointer">
                  {reuploadingId === detail.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  <span>Upload Revision</span>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        void handleReuploadRevision(detail, f);
                        setSelectedContentDetail(null);
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          </div>
        );
      })()}
      <EditAgencyProfileModal
        open={Boolean(editingProfile)}
        profile={editingProfile}
        onClose={() => setEditingProfile(null)}
        onSave={handleSaveEditedProfile}
      />

      {/* ── Sign Out Confirmation Modal (Matches Client UI/UX) ── */}
      {confirmSignOut && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setConfirmSignOut(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 text-red-400">
              <LogOut className="h-5 w-5" />
              <h3 className="text-base font-semibold text-zinc-50">
                Sign Out?
              </h3>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Are you sure you want to sign out of{" "}
              <span className="font-semibold text-zinc-200">
                {activeProfile?.email || activeDisplayName}
              </span>
              ? You&apos;ll return to the agency profile picker.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmSignOut(false)}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmSignOutAction()}
                className="rounded-xl bg-red-500 px-4 py-2 text-xs font-semibold text-white hover:bg-red-400 cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
}
