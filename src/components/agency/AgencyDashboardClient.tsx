"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Capacitor } from "@capacitor/core";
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
  ArrowLeft,
  ArrowLeftRight,
  Link2,
  Share2,
  Eye,
} from "lucide-react";
import type {
  ClientWorkspace,
  ContentItem,
  SocialPlatform,
} from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import { StatusBadge } from "@/components/StatusBadge";
import { UploadContentModal } from "@/components/agency/UploadContentModal";
import { compressImageToWebp } from "@/lib/imageCompression";
import {
  type AgencyAccountProfile,
} from "@/components/agency/AgencyProfilePicker";
import { AgencyClientPicker } from "@/components/agency/AgencyClientPicker";
import { ContentReviewModal } from "@/components/agency/ContentReviewModal";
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

import type { TimestampedVideoAnnotation } from "@/types/videoAnnotation";

interface FeedbackNote {
  id: string;
  comment: string;
  annotation_count?: number;
  lines?: AnnotationLine[];
  texts?: AnnotationText[];
  stage_width?: number;
  stage_height?: number;
  voice_note_url?: string | null;
  voice_note_duration_sec?: number | null;
  timestamp_seconds?: number | null;
  annotation_data?: {
    timestamp_seconds?: number | null;
    slide_index?: number;
    shapes?: Array<{ timestamp?: number | null }>;
    video_annotations?: TimestampedVideoAnnotation[];
  } | null;
  author_name?: string;
  created_at: string;
}

const PROFILE_STORAGE_KEY = "vouchly_active_agency_profile_id";
const ACTIVE_CLIENT_STORAGE_KEY = "vouchly_active_client_id";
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

  // Native APK is client-only; never allow landing on /agency inside the APK
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      window.location.replace("/client");
    }
  }, []);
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
  const [activeClient, setActiveClient] = useState<ClientWorkspace | null>(null);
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
  const [shareLinkOpen, setShareLinkOpen] = useState(false);
  const [shareEmail, setShareEmail] = useState("");
  const [shareSending, setShareSending] = useState(false);
  const [shareGeneratedUrl, setShareGeneratedUrl] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [copyToast, setCopyToast] = useState(false);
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
        setProfiles(localProfiles);
        setClients([]);
        setContent([]);
        setFeedbackByContentId({});
        setErrorMsg("Sign in with an agency account to load Supabase data.");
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
        const matched = savedId
          ? loadedProfiles.find((p) => p.user_id === savedId)
          : null;
        setActiveProfile(matched ?? loadedProfiles[0]);
      }

      if (clientsRes.ok) {
        const clientsJson = await clientsRes.json();
        const loadedClients = (clientsJson.clients ?? []).map((c: ClientWorkspace) => ({
          ...c,
          slug: c.slug ?? c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        }));
        setClients(loadedClients);
      }

      if (contentRes.ok) {
        const contentJson = await contentRes.json();
        const serverContent: Array<
          SharedContentItem & {
            current_version?: {
              id: string;
              version_number: number;
              media_path: string;
              media_type: string;
            } | null;
          }
        > = contentJson.content ?? [];
        const hydrated = await Promise.all(
          serverContent.map(async (row) => {
            const version = row.current_version as
              | (typeof row.current_version & { media_paths?: string[] | null })
              | null
              | undefined;
            let localPaths: string[] = [];
            if (typeof window !== "undefined") {
              try {
                const raw = window.localStorage.getItem("vouchly_carousel_paths_v1");
                if (raw) {
                  const map = JSON.parse(raw) as Record<string, string[]>;
                  if (Array.isArray(map[row.id])) localPaths = map[row.id];
                }
              } catch {}
            }
            const allPaths =
              (version?.media_paths?.length ?? 0) > 1
                ? version!.media_paths!
                : localPaths.length > 1
                  ? localPaths
                  : version?.media_path
                    ? [version.media_path]
                    : [];

            const signedUrls = await Promise.all(
              allPaths.map(async (p, idx) => {
                try {
                  if (idx === 0) {
                    const urlRes = await fetch("/api/media/signed-url", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ media_path: p }),
                    });
                    if (urlRes.ok) {
                      const urlJson = (await urlRes.json()) as {
                        signed_url?: string;
                      };
                      if (urlJson.signed_url) return urlJson.signed_url;
                    }
                  }
                  const { data: signedData } = await createClient().storage
                    .from("content-media")
                    .createSignedUrl(p, 3600);
                  if (signedData?.signedUrl) return signedData.signedUrl;
                } catch {}
                return "";
              })
            );
            const validUrls = signedUrls.filter(Boolean);
            const signedUrl = row.media_url || validUrls[0] || "";
            return {
              ...row,
              media_type: version?.media_type?.startsWith("video")
                ? ("video" as const)
                : ("image" as const),
              media_url: signedUrl || undefined,
              media_urls: validUrls.length > 1 ? validUrls : undefined,
              version_number: version?.version_number ?? row.version_number ?? 1,
            } as SharedContentItem;
          })
        );
        setContent(hydrated);
      }
      if (!firstAgency) {
        setErrorMsg(
          "Your account has no agency_members row in Supabase yet. Add your user to public.agency_members to create clients and upload content."
        );
      }
    } catch {
      setClients([]);
      setContent([]);
      setErrorMsg("Failed to load agency data from Supabase.");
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
      if (agencyId) {
        void queryClient.invalidateQueries({ queryKey: ["agency-dashboard"] });
      }
    });
  }, [agencyId, queryClient]);

  useEffect(() => {
    if (!agencyId) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`agency-content-${agencyId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "content",
          filter: `agency_id=eq.${agencyId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ["agency-dashboard"] });
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [agencyId, queryClient]);

  async function confirmSignOutAction() {
    setConfirmSignOut(false);
    setProfileMenuOpen(false);
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(PROFILE_STORAGE_KEY);
      window.sessionStorage.removeItem(ACTIVE_CLIENT_STORAGE_KEY);
    }
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {}
    if (typeof window !== "undefined") {
      window.location.replace("/login/agency");
    }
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

  async function uploadFileToStorage(clientId: string, rawFile: File) {
    const file = await compressImageToWebp(rawFile);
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
      throw new Error(
        "No agency membership found in Supabase (public.agency_members). Add your user as an agency owner first."
      );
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
    files?: File[];
    musicFile?: File | null;
  }) {
    const uploadFiles =
      payload.files && payload.files.length > 0
        ? payload.files
        : payload.file
          ? [payload.file]
          : [];
    if (uploadFiles.length === 0) {
      throw new Error("Please select an image, video, or audio file.");
    }
    if (!agencyId) {
      throw new Error(
        "No agency membership found in Supabase (public.agency_members). Add your user as an agency owner before uploading."
      );
    }
    const uploaded = await Promise.all(
      uploadFiles.map((f) => uploadFileToStorage(payload.clientId, f))
    );
    if (payload.musicFile) {
      await uploadFileToStorage(payload.clientId, payload.musicFile);
    }
    const { media_path, media_type } = uploaded[0];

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
    const previewUrls =
      typeof URL !== "undefined"
        ? uploadFiles.map((f) => URL.createObjectURL(f))
        : [];
    if (uploaded.length > 1 && json.content?.id && typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem("vouchly_carousel_paths_v1");
        const map = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
        map[json.content.id] = uploaded.map((u) => u.media_path);
        window.localStorage.setItem("vouchly_carousel_paths_v1", JSON.stringify(map));
      } catch {}
    }
    const createdItem = {
      ...json.content,
      media_type: media_type.startsWith("video") ? "video" : "image",
      media_url: previewUrls[0],
      media_urls: previewUrls.length > 1 ? previewUrls : undefined,
      version_number: 1,
    } as SharedContentItem;
    setContent((prev) => [createdItem, ...prev]);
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
      const rawList = (json.feedback ?? []) as Array<{
        id: string;
        comment: string;
        created_at: string;
        voice_note_url?: string | null;
        voice_note_duration_sec?: number | null;
        profiles?: { full_name?: string | null; email?: string | null } | null;
        annotation_data?: {
          stageWidth?: number;
          stageHeight?: number;
          slide_index?: number;
          timestamp_seconds?: number | null;
          video_annotations?: TimestampedVideoAnnotation[];
          shapes?: Array<{
            id?: string;
            type?: string;
            points?: number[];
            x?: number;
            y?: number;
            stroke?: string;
            strokeWidth?: number;
            label?: string;
            timestamp?: number;
          }>;
        } | null;
      }>;
      const normalized = rawList.map((row) => {
        const shapes = row.annotation_data?.shapes ?? [];
        const lines = shapes
          .filter((s) => s.type === "freehand" && Array.isArray(s.points))
          .map((s) => ({
            tool: "draw" as const,
            points: s.points ?? [],
            color: s.stroke ?? "#f59e0b",
            strokeWidth: s.strokeWidth ?? 3.5,
            timestamp: s.timestamp,
          }));
        const texts = shapes
          .filter((s) => s.type === "pin" && typeof s.label === "string")
          .map((s, idx) => ({
            id: s.id ?? `txt-${idx}`,
            x: s.x ?? 0,
            y: s.y ?? 0,
            text: s.label ?? "",
            color: s.stroke ?? "#f59e0b",
            timestamp: s.timestamp,
          }));
        return {
          id: row.id,
          comment: row.comment,
          created_at: row.created_at,
          voice_note_url: row.voice_note_url ?? null,
          voice_note_duration_sec: row.voice_note_duration_sec ?? null,
          author_name:
            row.profiles?.full_name || row.profiles?.email || undefined,
          lines,
          texts,
          stage_width: row.annotation_data?.stageWidth,
          stage_height: row.annotation_data?.stageHeight,
          timestamp_seconds: row.annotation_data?.timestamp_seconds ?? null,
          annotation_data: row.annotation_data ?? null,
          annotation_count:
            lines.length +
            texts.length +
            (row.annotation_data?.video_annotations?.length ?? 0),
        };
      });
      setFeedbackByContentId((prev) => ({
        ...prev,
        [contentId]: normalized,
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

  if (Capacitor.isNativePlatform()) {
    return null;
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

  // 2. Netflix-Style Client Workspace Picker (prevents uploading to wrong client)
  if (!activeClient) {
    return (
      <>
        <AgencyClientPicker
          clients={clients}
          content={content}
          onSelectClient={(client) => {
            setActiveClient(client);
            setSelectedClientFilter(client.id);
            setActiveTab("overview");
            if (typeof window !== "undefined") {
              window.sessionStorage.setItem(ACTIVE_CLIENT_STORAGE_KEY, client.id);
            }
          }}
          onCreateClient={createClientWorkspace}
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
            {/* Left: Brand (click to return to Overview) + Client Filter */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setActiveTab("overview")}
                title="Back to Overview"
                className="flex items-center gap-2 shrink-0 rounded-xl pr-1.5 py-0.5 hover:opacity-80 transition cursor-pointer"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800">
                  <Sparkle weight="duotone" className="h-4 w-4" />
                </div>
                <span className="text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                  Okapi
                </span>
              </button>

              <div className="hidden sm:flex items-center gap-1.5 min-w-0">
                <span className="text-zinc-300 dark:text-zinc-700">/</span>
                <div
                  title={`Active client calendar: ${activeClient.name}`}
                  className="inline-flex items-center gap-1.5 max-w-[200px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-900 dark:text-zinc-100"
                >
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
                  <span className="truncate">{activeClient.name}</span>
                </div>
              </div>
            </div>

            {/* Right: Theme Toggle + Share Link + Upload CTA + Profile Switcher */}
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

              <a
                href={`/client?client=${activeClient.id}`}
                target="_blank"
                rel="noopener noreferrer"
                title="Preview as Client"
                aria-label="Preview as Client"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
              </a>

              <button
                type="button"
                onClick={() => {
                  const url =
                    typeof window !== "undefined"
                      ? `${window.location.origin}/client?client=${activeClient.id}`
                      : `/client?client=${activeClient.id}`;
                  void navigator.clipboard.writeText(url);
                  setCopyToast(true);
                  window.setTimeout(() => setCopyToast(false), 2200);
                }}
                title="Copy client link"
                aria-label="Copy client link"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                {copyToast ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShareError(null);
                  setShareGeneratedUrl(
                    typeof window !== "undefined"
                      ? `${window.location.origin}/client?client=${activeClient.id}`
                      : `/client?client=${activeClient.id}`
                  );
                  setShareLinkOpen(true);
                }}
                title="Share client link"
                aria-label="Share client link"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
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
                        setActiveClient(null);
                        if (typeof window !== "undefined") {
                          window.sessionStorage.removeItem(ACTIVE_CLIENT_STORAGE_KEY);
                        }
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

        {/* Slim 3-Card KPI Navigation Grid (click active card to return to Overview) */}
        <section className="grid grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() =>
              setActiveTab((prev) => (prev === "pending" ? "overview" : "pending"))
            }
            className={`text-left rounded-2xl border bg-white dark:bg-zinc-900/60 p-3.5 sm:p-4 shadow-xs transition-all cursor-pointer ${
              activeTab === "pending"
                ? "border-zinc-900 ring-1 ring-zinc-900 dark:border-zinc-100 dark:ring-zinc-100"
                : "border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
            }`}
          >
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Pending</span>
              <ClockCountdown weight="duotone" className="h-4 w-4 text-zinc-400" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-zinc-900 dark:text-zinc-50">{pendingCount}</p>
          </button>
          <button
            type="button"
            onClick={() =>
              setActiveTab((prev) => (prev === "approved" ? "overview" : "approved"))
            }
            className={`text-left rounded-2xl border bg-white dark:bg-zinc-900/60 p-3.5 sm:p-4 shadow-xs transition-all cursor-pointer ${
              activeTab === "approved"
                ? "border-zinc-900 ring-1 ring-zinc-900 dark:border-zinc-100 dark:ring-zinc-100"
                : "border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
            }`}
          >
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Approved</span>
              <CheckCircle weight="duotone" className="h-4 w-4 text-zinc-400" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-zinc-900 dark:text-zinc-50">{approvedCount}</p>
          </button>
          <button
            type="button"
            onClick={() =>
              setActiveTab((prev) =>
                prev === "changes_requested" ? "overview" : "changes_requested"
              )
            }
            className={`text-left rounded-2xl border bg-white dark:bg-zinc-900/60 p-3.5 sm:p-4 shadow-xs transition-all cursor-pointer ${
              activeTab === "changes_requested"
                ? "border-zinc-900 ring-1 ring-zinc-900 dark:border-zinc-100 dark:ring-zinc-100"
                : "border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
            }`}
          >
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Changes</span>
              <WarningCircle weight="duotone" className="h-4 w-4 text-zinc-400" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-zinc-900 dark:text-zinc-50">{changesCount}</p>
          </button>
        </section>

        {activeTab !== "overview" && (
          <div>
            <button
              type="button"
              onClick={() => setActiveTab("overview")}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 shadow-xs transition cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Overview</span>
            </button>
          </div>
        )}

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
            <AgencyOverviewCalendar
              items={approvedItems}
              clients={clients}
              onSelectPost={(item) => {
                setSelectedContentDetail(item);
                if (agencyId) void handleLoadFeedback(item.id);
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
        lockedClient={activeClient}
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
      <ContentReviewModal
        detail={selectedContentDetail}
        clientName={
          selectedContentDetail
            ? clients.find((c) => c.id === selectedContentDetail.client_id)?.name ??
              "Client"
            : "Client"
        }
        agencyAuthorName={activeDisplayName}
        notes={
          selectedContentDetail
            ? feedbackByContentId[selectedContentDetail.id] ?? []
            : []
        }
        reuploadingId={reuploadingId}
        onClose={() => setSelectedContentDetail(null)}
        onReuploadRevision={async (item, f, replaceSlideIndex) => {
          await handleReuploadRevision(item, f);
          if (
            typeof replaceSlideIndex === "number" &&
            typeof window !== "undefined"
          ) {
            try {
              const newUrl = URL.createObjectURL(f);
              setContent((prev) =>
                prev.map((c) => {
                  if (c.id !== item.id) return c;
                  const existing =
                    (c as SharedContentItem & { media_urls?: string[] }).media_urls ??
                    (c.media_url ? [c.media_url] : []);
                  const nextUrls = [...existing];
                  nextUrls[replaceSlideIndex] = newUrl;
                  return {
                    ...c,
                    media_url: nextUrls[0] ?? newUrl,
                    media_urls: nextUrls,
                  } as SharedContentItem;
                })
              );
            } catch {}
          }
          setFeedbackByContentId((prev) => ({ ...prev, [item.id]: [] }));
          if (typeof window !== "undefined") {
            try {
              const rawV = window.localStorage.getItem("vouchly_video_annotations_v1");
              if (rawV) {
                const mapV = JSON.parse(rawV) as Record<string, unknown>;
                delete mapV[item.id];
                window.localStorage.setItem("vouchly_video_annotations_v1", JSON.stringify(mapV));
              }
              const rawC = window.localStorage.getItem("vouchly_revision_cleared_at_v1");
              const mapC = rawC ? (JSON.parse(rawC) as Record<string, string>) : {};
              mapC[item.id] = new Date().toISOString();
              window.localStorage.setItem("vouchly_revision_cleared_at_v1", JSON.stringify(mapC));
            } catch {}
          }
          setSelectedContentDetail(null);
        }}
      />
      <EditAgencyProfileModal
        open={Boolean(editingProfile)}
        profile={editingProfile}
        onClose={() => setEditingProfile(null)}
        onSave={handleSaveEditedProfile}
      />

      {/* ── Share / Generate Client Link Modal ── */}
      {shareLinkOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => !shareSending && setShareLinkOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-200">
                  <Link2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Share Client Link
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {activeClient.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !shareSending && setShareLinkOpen(false)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const email = shareEmail.trim();
                const fallbackUrl =
                  shareGeneratedUrl ||
                  (typeof window !== "undefined"
                    ? `${window.location.origin}/client?client=${activeClient.id}`
                    : `/client?client=${activeClient.id}`);

                if (!email) {
                  if (typeof navigator !== "undefined" && navigator.share) {
                    try {
                      await navigator.share({
                        title: `${activeClient.name} — Okapi`,
                        text: `Review and approve content for ${activeClient.name}`,
                        url: fallbackUrl,
                      });
                      return;
                    } catch {}
                  }
                  const subject = encodeURIComponent(
                    `Your ${activeClient.name} content review link`
                  );
                  const body = encodeURIComponent(
                    `Hi,\n\nHere is your link to review and approve content for ${activeClient.name}:\n${fallbackUrl}\n`
                  );
                  window.location.href = `mailto:?subject=${subject}&body=${body}`;
                  return;
                }

                setShareSending(true);
                setShareError(null);
                try {
                  let finalUrl = fallbackUrl;
                  const res = await fetch(
                    `/api/clients/${activeClient.id}/invitations`,
                    {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ email, role: "approver" }),
                    }
                  );
                  if (res.ok) {
                    const json = await res.json();
                    const token = json.invitation?.token;
                    if (token && typeof window !== "undefined") {
                      finalUrl = `${window.location.origin}/invite?token=${token}`;
                      setShareGeneratedUrl(finalUrl);
                    }
                  }
                  const subject = encodeURIComponent(
                    `Your ${activeClient.name} content review link`
                  );
                  const body = encodeURIComponent(
                    `Hi,\n\nHere is your link to review and approve content for ${activeClient.name}:\n${finalUrl}\n`
                  );
                  window.location.href = `mailto:${encodeURIComponent(email)}?subject=${subject}&body=${body}`;
                } catch (err) {
                  setShareError(
                    err instanceof Error ? err.message : "Failed to share link."
                  );
                } finally {
                  setShareSending(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Generated Client Link
                </label>
                <input
                  type="text"
                  readOnly
                  value={shareGeneratedUrl ?? ""}
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                  className="w-full truncate rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Client Email
                </label>
                <input
                  type="email"
                  required
                  value={shareEmail}
                  onChange={(e) => setShareEmail(e.target.value)}
                  placeholder="client@company.com"
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
                />
              </div>

              {shareError && (
                <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                  {shareError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="submit"
                  disabled={shareSending}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 dark:bg-zinc-50 px-4 py-1.5 text-xs font-semibold text-zinc-50 dark:text-zinc-950 hover:bg-zinc-700 dark:hover:bg-zinc-200 disabled:opacity-50 cursor-pointer"
                >
                  {shareSending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Share2 className="h-3.5 w-3.5" />
                  )}
                  <span>Share</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Copied Link Toast ── */}
      {copyToast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 inline-flex items-center gap-2 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-medium text-zinc-50 dark:text-zinc-950 shadow-lg">
          <Check className="h-3.5 w-3.5 text-emerald-400 dark:text-emerald-600" />
          <span>Copied the link</span>
        </div>
      )}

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
