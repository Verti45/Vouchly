import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Calendar day of a planned post in the viewer's own time zone. */
export function toLocalDateKey(value: string) {
  if (!value.includes("T")) return value;
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** One format for both client and agency, e.g. "Dec, 10 / 8:00 PM". */
export function formatPostDateTime(value: string) {
  const d = new Date(value.includes("T") ? value : `${value}T12:00`);
  const month = d.toLocaleString("en-US", { month: "short" });
  const time = d.toLocaleString("en-US", { hour: "numeric", minute: "2-digit" });
  return `${month}, ${d.getDate()} / ${time}`;
}

// The agency works in Philippine time (no daylight saving)
export const AGENCY_UTC_OFFSET = "+08:00";
