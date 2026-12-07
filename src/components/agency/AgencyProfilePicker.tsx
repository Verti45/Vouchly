"use client";

import { useState } from "react";
import Link from "next/link";
import { Sparkles, Plus, X, ArrowLeft, Pencil } from "lucide-react";

export interface AgencyAccountProfile {
  user_id: string;
  role: string;
  full_name: string | null;
  email: string;
  avatar_url: string | null;
  bio?: string;
}

interface AgencyProfilePickerProps {
  profiles: AgencyAccountProfile[];
  currentUserId?: string;
  onSelectProfile: (profile: AgencyAccountProfile) => void;
  onAddProfile?: (name: string, role: string) => void;
  onEditProfile?: (profile: AgencyAccountProfile) => void;
}

const AVATAR_GRADIENTS = [
  "from-amber-400 to-orange-500 text-zinc-950",
  "from-emerald-400 to-teal-500 text-zinc-950",
  "from-sky-400 to-indigo-500 text-zinc-950",
  "from-pink-400 to-rose-500 text-zinc-950",
  "from-violet-400 to-purple-500 text-zinc-950",
];

function getInitials(name: string | null, email: string): string {
  const src = (name || email || "A").trim();
  const parts = src.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

export function AgencyProfilePicker({
  profiles,
  currentUserId,
  onSelectProfile,
  onAddProfile,
  onEditProfile,
}: AgencyProfilePickerProps) {
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState("member");

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || !onAddProfile) return;
    onAddProfile(trimmed, newRole);
    setNewName("");
    setNewRole("member");
    setAdding(false);
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-4 py-12 text-zinc-50">
      <Link
        href="/"
        className="absolute left-4 top-4 sm:left-6 sm:top-6 inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back</span>
      </Link>

      <div className="w-full max-w-3xl space-y-8 text-center">
        <div className="space-y-2">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs font-medium text-amber-400">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Vouchly Agency</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-50">
            Who&apos;s managing today?
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            Choose an agency profile to enter your workspace.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 sm:gap-5 justify-items-center">
          {profiles.map((prof, idx) => {
            const displayName =
              prof.full_name || prof.email.split("@")[0] || "Agency Member";
            const initials = getInitials(prof.full_name, prof.email);
            const gradient = AVATAR_GRADIENTS[idx % AVATAR_GRADIENTS.length];
            const isCurrent = prof.user_id === currentUserId;

            return (
              <div
                key={prof.user_id}
                className="group relative flex w-full max-w-[160px] flex-col items-center gap-3 rounded-2xl p-3 transition hover:bg-zinc-900/80"
              >
                {onEditProfile && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditProfile(prof);
                    }}
                    aria-label={`Edit ${displayName}`}
                    title="Edit profile"
                    className="absolute right-2 top-2 z-10 rounded-lg border border-zinc-700 bg-zinc-900/90 p-1.5 text-zinc-300 opacity-85 hover:opacity-100 hover:border-amber-400 hover:text-amber-300 transition cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onSelectProfile(prof)}
                  className="flex w-full flex-col items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-2xl cursor-pointer"
                >
                  <div
                    className={`relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center overflow-hidden rounded-2xl border-2 transition-all duration-150 group-hover:scale-105 group-hover:border-zinc-100 ${
                      isCurrent
                        ? "border-amber-400/80 shadow-lg shadow-amber-500/10"
                        : "border-zinc-800"
                    }`}
                  >
                    {prof.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={prof.avatar_url}
                        alt={displayName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div
                        className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${gradient} text-2xl font-bold tracking-tight`}
                      >
                        {initials}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1 text-center min-w-0 w-full">
                    <p className="truncate text-sm font-medium text-zinc-200 group-hover:text-white">
                      {displayName}
                    </p>
                    <span className="inline-block rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                      {prof.role}
                    </span>
                  </div>
                </button>
              </div>
            );
          })}

          {onAddProfile && (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="group flex w-full max-w-[160px] flex-col items-center gap-3 rounded-2xl p-3 transition hover:bg-zinc-900/80 cursor-pointer"
            >
              <div className="flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-2xl border-2 border-dashed border-zinc-700 bg-zinc-900/40 text-zinc-400 transition-all duration-150 group-hover:scale-105 group-hover:border-zinc-400 group-hover:text-zinc-100">
                <Plus className="h-8 w-8" />
              </div>
              <p className="text-sm font-medium text-zinc-400 group-hover:text-zinc-200">
                Add Profile
              </p>
            </button>
          )}
        </div>

        {adding && (
          <form
            onSubmit={handleCreate}
            className="mx-auto max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4 space-y-3 text-left"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200">
                New Agency Profile
              </span>
              <button
                type="button"
                onClick={() => setAdding(false)}
                className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Name (e.g. Alex)"
                required
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
              >
                <option value="owner">Owner</option>
                <option value="admin">Admin</option>
                <option value="member">Member</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-amber-500 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 cursor-pointer"
            >
              Create &amp; Enter
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
