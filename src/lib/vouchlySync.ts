import type { ContentItem } from "@/types/database";
import type {
  AnnotationLine,
  AnnotationText,
} from "@/components/client/PreviewAnnotationCanvas";

export interface SharedContentItem extends ContentItem {
  media_type?: "video" | "image" | "website";
  media_url?: string;
  poster_url?: string;
  version_number?: number;
  previous_feedback?: string;
  last_feedback?: string;
}

export interface SharedFeedbackEntry {
  id: string;
  content_id: string;
  comment: string;
  annotation_count?: number;
  lines?: AnnotationLine[];
  texts?: AnnotationText[];
  stage_width?: number;
  stage_height?: number;
  author_name?: string;
  created_at: string;
}

const CONTENT_KEY = "vouchly_shared_content_v6";
const FEEDBACK_KEY = "vouchly_shared_feedback_v1";
export const VOUCHLY_SYNC_EVENT = "vouchly:sync";

function emitSync() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(VOUCHLY_SYNC_EVENT));
}

export function readSharedContent<T extends SharedContentItem>(
  fallback: T[]
): T[] {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(CONTENT_KEY);
    if (!raw) {
      window.localStorage.setItem(CONTENT_KEY, JSON.stringify(fallback));
      return fallback;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback;
    const seen = new Set<string>();
    const deduped = (parsed as T[]).filter((item) => {
      if (!item?.id || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
    if (deduped.length !== parsed.length) {
      window.localStorage.setItem(CONTENT_KEY, JSON.stringify(deduped));
    }
    return deduped;
  } catch {
    return fallback;
  }
}

export function writeSharedContent(items: SharedContentItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CONTENT_KEY, JSON.stringify(items));
    emitSync();
  } catch {
    // Ignore storage quota errors
  }
}

export function readSharedFeedback(): Record<string, SharedFeedbackEntry[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(FEEDBACK_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, SharedFeedbackEntry[]>)
      : {};
  } catch {
    return {};
  }
}

export function appendSharedFeedback(
  contentId: string,
  entry: SharedFeedbackEntry
): Record<string, SharedFeedbackEntry[]> {
  const current = readSharedFeedback();
  const next: Record<string, SharedFeedbackEntry[]> = {
    ...current,
    [contentId]: [entry, ...(current[contentId] ?? [])],
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(FEEDBACK_KEY, JSON.stringify(next));
      emitSync();
    } catch {}
  }
  return next;
}

export function subscribeSharedSync(onSync: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (e: StorageEvent) => {
    if (e.key === CONTENT_KEY || e.key === FEEDBACK_KEY || e.key === null) {
      onSync();
    }
  };
  window.addEventListener(VOUCHLY_SYNC_EVENT, onSync);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(VOUCHLY_SYNC_EVENT, onSync);
    window.removeEventListener("storage", handleStorage);
  };
}
