export interface NormalizedPoint {
  x: number; // 0.0 to 1.0 relative to overlay width
  y: number; // 0.0 to 1.0 relative to overlay height
}

export interface NormalizedStroke {
  id: string;
  points: NormalizedPoint[];
  color: string;
  strokeWidth: number; // px stroke width rendered with non-scaling-stroke
}

export interface VideoAnnotation {
  id: string;
  timestamp: number; // high-precision seconds (e.g. 181.42)
  formattedTime: string; // e.g. "3:01"
  strokes: NormalizedStroke[];
  comment?: string;
  createdAt: string;
}

export const DISPLAY_WINDOW_SEC = 1.0;

export function formatTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

/**
 * Pure deterministic visibility check for a saved video annotation.
 * - When jumped to a marker (`selectedAnnotationId === annotation.id`) while paused,
 *   keeps the doodle visible until the user resumes playback or selects another item.
 * - During normal playback (or scrubbing), displays the doodle iff
 *   `currentTime` is within `[annotation.timestamp, annotation.timestamp + 3.0]`.
 *   Using pure time-window evaluation prevents overlapping/stale timers when scrubbing rapidly.
 */
export function isAnnotationVisibleAtTime(
  annotation: VideoAnnotation,
  currentTime: number,
  selectedAnnotationId: string | null,
  isPaused: boolean
): boolean {
  if (isPaused && selectedAnnotationId === annotation.id) {
    return true;
  }
  return (
    currentTime >= annotation.timestamp &&
    currentTime <= annotation.timestamp + DISPLAY_WINDOW_SEC
  );
}

export function getAnnotationKind(
  annotation: VideoAnnotation
): "doodle" | "comment" | "both" {
  const hasDoodle = annotation.strokes.length > 0;
  const hasComment = Boolean(annotation.comment?.trim());
  if (hasDoodle && hasComment) return "both";
  if (hasComment) return "comment";
  return "doodle";
}
