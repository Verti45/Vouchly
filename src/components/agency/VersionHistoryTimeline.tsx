"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, AlertCircle, Clock, History } from "lucide-react";
import type { ContentStatus } from "@/types/database";

interface VersionApproval {
  id: string;
  decision: "approved" | "changes_requested";
  created_at: string;
}

interface VersionEntry {
  id: string;
  version_number: number;
  created_at: string;
  approvals?: VersionApproval[];
}

interface VersionHistoryTimelineProps {
  contentId: string;
  currentVersionNumber: number;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
  previousFeedback?: string;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function VersionHistoryTimeline({
  contentId,
  currentVersionNumber,
  status,
  createdAt,
  updatedAt,
  previousFeedback,
}: VersionHistoryTimelineProps) {
  const [versions, setVersions] = useState<VersionEntry[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadVersions() {
      if (UUID_RE.test(contentId)) {
        setLoading(true);
        try {
          const res = await fetch(`/api/content/${contentId}/versions`, {
            cache: "no-store",
          });
          if (res.ok) {
            const data = (await res.json()) as { versions?: VersionEntry[] };
            if (active && Array.isArray(data.versions) && data.versions.length > 0) {
              setVersions(data.versions);
              setLoading(false);
              return;
            }
          }
        } catch {
          // Fall back to synthesized local version list
        }
        if (active) setLoading(false);
      }

      // Synthesize version timeline for local demo items
      const total = Math.max(1, currentVersionNumber);
      const localList: VersionEntry[] = [];
      for (let v = total; v >= 1; v--) {
        const isCurrent = v === total;
        const approvals: VersionApproval[] = [];
        if (isCurrent && (status === "approved" || status === "changes_requested")) {
          approvals.push({
            id: `local-app-${v}`,
            decision: status,
            created_at: updatedAt,
          });
        } else if (!isCurrent) {
          approvals.push({
            id: `local-app-${v}`,
            decision: "changes_requested",
            created_at: createdAt,
          });
        }
        localList.push({
          id: `local-v-${v}`,
          version_number: v,
          created_at: isCurrent ? updatedAt : createdAt,
          approvals,
        });
      }
      if (active) setVersions(localList);
    }

    void loadVersions();
    return () => {
      active = false;
    };
  }, [contentId, currentVersionNumber, status, createdAt, updatedAt]);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-200">
          <History className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
          <span>Version &amp; Approval History ({versions.length})</span>
        </p>
        {loading && (
          <span className="text-[11px] text-zinc-500">Loading...</span>
        )}
      </div>

      <div className="space-y-2 border-l border-zinc-200 dark:border-zinc-800 pl-3.5">
        {versions.map((ver, idx) => {
          const latestApproval = ver.approvals?.[0];
          const isCurrent = idx === 0;
          return (
            <div
              key={ver.id}
              className="relative rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-zinc-50 dark:bg-zinc-950/70 p-3 text-xs"
            >
              <span
                className={`absolute top-4 -left-[19px] h-2.5 w-2.5 rounded-full border-2 border-white dark:border-zinc-900 ${
                  latestApproval?.decision === "approved"
                    ? "bg-emerald-500 dark:bg-emerald-400"
                    : latestApproval?.decision === "changes_requested"
                    ? "bg-red-500 dark:bg-red-400"
                    : "bg-amber-500 dark:bg-amber-400"
                }`}
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-zinc-200 dark:bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-800 dark:text-zinc-200">
                    v{ver.version_number}
                  </span>
                  {isCurrent && (
                    <span className="text-[10px] font-medium text-amber-600 dark:text-amber-300">
                      Current
                    </span>
                  )}
                </div>
                <span className="text-[10.5px] text-zinc-500">
                  {new Date(ver.created_at).toLocaleString([], {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>

              <div className="mt-1.5 flex items-center gap-1.5 text-[11px]">
                {latestApproval?.decision === "approved" ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-700 dark:text-emerald-300">
                      Approved by client
                    </span>
                  </>
                ) : latestApproval?.decision === "changes_requested" ? (
                  <>
                    <AlertCircle className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                    <span className="text-red-700 dark:text-red-300">
                      Changes requested
                      {!isCurrent && previousFeedback ? ` — ${previousFeedback}` : ""}
                    </span>
                  </>
                ) : (
                  <>
                    <Clock className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                    <span className="text-zinc-600 dark:text-zinc-400">
                      Awaiting client decision
                    </span>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
