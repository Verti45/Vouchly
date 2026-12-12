"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Plus,
  X,
  ArrowLeft,
  Search,
  Loader2,
  RefreshCw,
} from "lucide-react";
import type { ClientWorkspace } from "@/types/database";
import type { SharedContentItem } from "@/lib/vouchlySync";

interface AgencyClientPickerProps {
  clients: ClientWorkspace[];
  content: SharedContentItem[];
  onSelectClient: (client: ClientWorkspace) => void;
  onCreateClient?: (name: string) => Promise<ClientWorkspace | null>;
  /** Resolves to an error message, or null on success. */
  onSync?: () => Promise<string | null>;
}

const AVATAR_TONES = [
  "bg-zinc-900 dark:bg-zinc-900 text-zinc-100",
  "bg-zinc-800 dark:bg-zinc-800 text-zinc-100",
];

function getInitials(name: string): string {
  const src = (name || "C").trim();
  const parts = src.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

export function AgencyClientPicker({
  clients,
  content,
  onSelectClient,
  onCreateClient,
  onSync,
}: AgencyClientPickerProps) {
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.slug && c.slug.toLowerCase().includes(q))
    );
  }, [clients, searchQuery]);

  const countsByClientId = useMemo(() => {
    const map: Record<string, { pending: number; changes: number }> = {};
    for (const item of content) {
      if (!map[item.client_id]) {
        map[item.client_id] = { pending: 0, changes: 0 };
      }
      if (item.status === "pending" || item.status === "resubmitted") {
        map[item.client_id].pending += 1;
      } else if (item.status === "changes_requested") {
        map[item.client_id].changes += 1;
      }
    }
    return map;
  }, [content]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || !onCreateClient) return;
    setCreating(true);
    setCreateError(null);
    try {
      const created = await onCreateClient(trimmed);
      if (created) {
        setNewName("");
        setAdding(false);
        onSelectClient(created);
      }
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : "Failed to create client."
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-zinc-50 dark:bg-zinc-950 px-4 py-12 text-zinc-900 dark:text-zinc-50 transition-colors">
      <Link
        href="/login"
        className="absolute left-4 top-4 sm:left-6 sm:top-6 inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back</span>
      </Link>

      <div className="w-full max-w-3xl space-y-8 text-center">
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Which client are you working on?
          </h1>
        </div>

        {onSync && (
          <div className="space-y-2">
            <button
              type="button"
              disabled={syncing}
              onClick={async () => {
                setSyncing(true);
                setSyncError(await onSync());
                setSyncing(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span>Sync clients</span>
            </button>
            {syncError && (
              <p role="alert" className="text-xs text-red-700 dark:text-red-300">
                {syncError}
              </p>
            )}
          </div>
        )}

        {/* Search Bar */}
        <div className="mx-auto w-full max-w-md">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && filteredClients.length === 1) {
                  e.preventDefault();
                  onSelectClient(filteredClients[0]);
                }
              }}
              placeholder="Search clients..."
              aria-label="Search clients"
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 py-2.5 pl-10 pr-9 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200 transition cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Client Tiles Grid */}
        {filteredClients.length === 0 && searchQuery.trim() ? (
          <div className="mx-auto max-w-md rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 bg-white/60 dark:bg-zinc-900/40 p-8 text-center space-y-3">
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              No clients matching &ldquo;{searchQuery.trim()}&rdquo;
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                Clear search
              </button>
              {onCreateClient && (
                <button
                  type="button"
                  onClick={() => {
                    setNewName(searchQuery.trim());
                    setAdding(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-50 dark:text-zinc-950 hover:bg-zinc-700 dark:hover:bg-zinc-200 transition cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add &ldquo;{searchQuery.trim()}&rdquo;</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 sm:gap-5 justify-items-center">
            {filteredClients.map((client, idx) => {
              const initials = getInitials(client.name);
              const tone = AVATAR_TONES[idx % AVATAR_TONES.length];
              const counts = countsByClientId[client.id] ?? {
                pending: 0,
                changes: 0,
              };

              return (
                <div
                  key={client.id}
                  className="group relative flex w-full max-w-[160px] flex-col items-center gap-3 rounded-2xl p-3 transition hover:bg-zinc-200/60 dark:hover:bg-zinc-900/80"
                >
                  <button
                    type="button"
                    onClick={() => onSelectClient(client)}
                    className="flex w-full flex-col items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 rounded-2xl cursor-pointer"
                  >
                    <div className="relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 transition-all duration-150 group-hover:scale-[1.03] group-hover:border-zinc-400 dark:group-hover:border-zinc-500">
                      <div
                        className={`flex h-full w-full items-center justify-center ${tone} text-2xl font-semibold tracking-tight`}
                      >
                        {initials}
                      </div>
                      {client.image_url?.startsWith("https://") && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={client.image_url}
                          alt=""
                          className="absolute inset-0 h-full w-full object-cover"
                          onError={(e) => (e.currentTarget.style.display = "none")}
                        />
                      )}
                    </div>

                    <div className="space-y-1 text-center min-w-0 w-full">
                      <p className="truncate text-sm font-medium text-zinc-800 dark:text-zinc-200 group-hover:text-zinc-950 dark:group-hover:text-white">
                        {client.name}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        {counts.pending > 0 && (
                          <span className="inline-block rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                            {counts.pending} pending
                          </span>
                        )}
                        {counts.changes > 0 && (
                          <span className="inline-block rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10px] font-medium text-red-700 dark:text-red-300">
                            {counts.changes} changes
                          </span>
                        )}
                        {counts.pending === 0 && counts.changes === 0 && (
                          <span className="inline-block rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Client
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </div>
              );
            })}

            {onCreateClient && (
              <button
                type="button"
                onClick={() => {
                  setCreateError(null);
                  setAdding(true);
                }}
                className="group flex w-full max-w-[160px] flex-col items-center gap-3 rounded-2xl p-3 transition hover:bg-zinc-200/60 dark:hover:bg-zinc-900/80 cursor-pointer"
              >
                <div className="flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-2xl border-2 border-dashed border-zinc-300 dark:border-zinc-700 bg-white/60 dark:bg-zinc-900/40 text-zinc-500 dark:text-zinc-400 transition-all duration-150 group-hover:scale-105 group-hover:border-zinc-500 dark:group-hover:border-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-zinc-100">
                  <Plus className="h-8 w-8" />
                </div>
                <div className="space-y-1 text-center">
                  <p className="text-sm font-medium text-zinc-600 dark:text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-zinc-200">
                    Add Client
                  </p>
                </div>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Add Client Modal */}
      {adding && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => !creating && setAdding(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                New Client Workspace
              </h2>
              <button
                type="button"
                onClick={() => !creating && setAdding(false)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Client Name
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Lumina Skincare"
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
                />
              </div>

              {createError && (
                <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                  {createError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => setAdding(false)}
                  className="rounded-xl px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !newName.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-1.5 text-xs font-semibold text-zinc-50 dark:text-zinc-950 hover:bg-zinc-700 dark:hover:bg-zinc-200 disabled:opacity-50 cursor-pointer"
                >
                  {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Create &amp; Open</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
