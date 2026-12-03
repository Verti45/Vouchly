"use client";

import { useState } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  Upload,
  Users,
  Clock,
  CheckCircle2,
  AlertCircle,
  Plus,
  Calendar,
} from "lucide-react";
import type {
  ClientWorkspace,
  ContentItem,
  ContentStatus,
  SocialPlatform,
} from "@/types/database";
import { StatusBadge } from "@/components/StatusBadge";
import { UploadContentModal } from "@/components/agency/UploadContentModal";

type DashboardTab =
  | "overview"
  | "pending"
  | "approved"
  | "changes_requested"
  | "clients";

const INITIAL_CLIENTS: ClientWorkspace[] = [
  {
    id: "client-1",
    agency_id: "agency-1",
    name: "Lumina Skincare",
    slug: "lumina-skincare",
    created_at: new Date().toISOString(),
  },
];

export function AgencyDashboardClient() {
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
  const [clients, setClients] = useState<ClientWorkspace[]>(INITIAL_CLIENTS);
  const [content, setContent] = useState<ContentItem[]>([]);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [newClientName, setNewClientName] = useState("");

  const pendingCount = content.filter((c) => c.status === "pending").length;
  const approvedCount = content.filter((c) => c.status === "approved").length;
  const changesCount = content.filter(
    (c) => c.status === "changes_requested"
  ).length;

  const filteredContent =
    activeTab === "overview"
      ? content
      : activeTab === "clients"
        ? []
        : content.filter((c) => c.status === (activeTab as ContentStatus));

  function handleAddClient(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newClientName.trim();
    if (!trimmed) return;
    const slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    setClients((prev) => [
      {
        id: `client-${Date.now()}`,
        agency_id: "agency-1",
        name: trimmed,
        slug,
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
    setNewClientName("");
  }

  function handleUploadSubmit(payload: {
    clientId: string;
    title: string;
    caption: string;
    platform: SocialPlatform;
    plannedPostDate: string;
    file: File | null;
  }) {
    const now = new Date().toISOString();
    const newItem: ContentItem = {
      id: `content-${Date.now()}`,
      client_id: payload.clientId,
      title: payload.title,
      caption: payload.caption || null,
      platform: payload.platform,
      planned_post_date: payload.plannedPostDate || null,
      status: "pending",
      current_version_id: `ver-${Date.now()}`,
      created_by: "agency-user",
      created_at: now,
      updated_at: now,
    };
    setContent((prev) => [newItem, ...prev]);
  }

  const tabs: { id: DashboardTab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "pending", label: `Pending (${pendingCount})` },
    { id: "approved", label: `Approved (${approvedCount})` },
    { id: "changes_requested", label: `Changes (${changesCount})` },
    { id: "clients", label: `Clients (${clients.length})` },
  ];

  return (
    <main className="min-h-screen bg-zinc-950 px-6 py-8 text-zinc-50">
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <LayoutDashboard className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">
                Agency Dashboard
              </h1>
              <p className="text-xs text-zinc-400">
                Manage client workspaces, upload content, and track approvals.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/client"
              className="rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800"
            >
              Client View
            </Link>
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload Content</span>
            </button>
          </div>
        </header>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Pending Approvals</span>
              <Clock className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-3 text-2xl font-bold">{pendingCount}</p>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Approved</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-3 text-2xl font-bold">{approvedCount}</p>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Changes Requested</span>
              <AlertCircle className="h-4 w-4 text-red-400" />
            </div>
            <p className="mt-3 text-2xl font-bold">{changesCount}</p>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Client Workspaces</span>
              <Users className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-3 text-2xl font-bold">{clients.length}</p>
          </div>
        </section>

        <nav className="flex flex-wrap gap-2 border-b border-zinc-800 pb-3">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                activeTab === tab.id
                  ? "bg-zinc-800 text-zinc-50"
                  : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {activeTab === "clients" ? (
          <section className="space-y-4">
            <form
              onSubmit={handleAddClient}
              className="flex flex-wrap gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4"
            >
              <input
                type="text"
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                placeholder="New client workspace name..."
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Client</span>
              </button>
            </form>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {clients.map((client) => (
                <div
                  key={client.id}
                  className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5"
                >
                  <p className="font-semibold text-zinc-100">{client.name}</p>
                  <p className="mt-1 text-xs text-zinc-500">/{client.slug}</p>
                </div>
              ))}
            </div>
          </section>
        ) : filteredContent.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-12 text-center">
            <p className="text-sm font-medium text-zinc-300">
              No content items in this view yet
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Click &ldquo;Upload Content&rdquo; to submit a post for client
              approval.
            </p>
          </section>
        ) : (
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredContent.map((item) => {
              const client = clients.find((c) => c.id === item.client_id);
              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-lg bg-zinc-800 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider text-zinc-300">
                        {item.platform}
                      </span>
                      <StatusBadge status={item.status} />
                    </div>
                    <div>
                      <h3 className="font-semibold text-zinc-100">
                        {item.title}
                      </h3>
                      {item.caption && (
                        <p className="mt-1 line-clamp-2 text-xs text-zinc-400">
                          {item.caption}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-zinc-800/80 pt-3 text-xs text-zinc-500">
                    <span>{client?.name ?? "Unknown Client"}</span>
                    {item.planned_post_date && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {item.planned_post_date}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </div>

      <UploadContentModal
        open={uploadOpen}
        clients={clients}
        onClose={() => setUploadOpen(false)}
        onSubmit={handleUploadSubmit}
      />
    </main>
  );
}
