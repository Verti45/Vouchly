import type { ContentStatus } from "@/types/database";

const STATUS_STYLES: Record<
  ContentStatus,
  { label: string; className: string }
> = {
  pending: {
    label: "Pending",
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  approved: {
    label: "Approved",
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  changes_requested: {
    label: "Changes Requested",
    className:
      "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
  },
  resubmitted: {
    label: "Resubmitted",
    className:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
};

export function StatusBadge({ status }: { status: ContentStatus }) {
  const { label, className } = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${className}`}
    >
      {label}
    </span>
  );
}
