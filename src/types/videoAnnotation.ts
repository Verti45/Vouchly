export interface NormalizedPoint {
  x: number; // 0.0 to 1.0 relative to video width
  y: number; // 0.0 to 1.0 relative to video height
}

export interface NormalizedStroke {
  id: string;
  points: NormalizedPoint[];
  color: string;
  width?: number;
  strokeWidth?: number;
}

export interface TimestampedVideoAnnotation {
  id: string;
  timestamp: number; // high-precision seconds, e.g. 181.42
  formattedTime?: string;
  strokes: NormalizedStroke[];
  comment?: string;
  createdAt: string;
  authorName?: string;
}

export type VideoAnnotation = TimestampedVideoAnnotation;

export function formatVideoTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00.0";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${mins}:${String(secs).padStart(2, "0")}.${tenths}`;
}

export const formatTimestamp = formatVideoTimestamp;

export const VIDEO_ANNOTATION_WINDOW_SECONDS = 3.0;
export const VIDEO_ANNOTATION_SEEK_TOLERANCE = 0.08;

export function isAnnotationVisibleAtTime(
  annotation: { id: string; timestamp: number },
  currentTime: number,
  windowOrDrawing?: number | boolean,
  selectedId?: string | null
): boolean {
  if (typeof windowOrDrawing === "boolean") {
    if (windowOrDrawing && selectedId === annotation.id) return true;
    return (
      currentTime >= annotation.timestamp - VIDEO_ANNOTATION_SEEK_TOLERANCE &&
      currentTime <= annotation.timestamp + VIDEO_ANNOTATION_WINDOW_SECONDS
    );
  }
  const windowSeconds =
    typeof windowOrDrawing === "number"
      ? windowOrDrawing
      : VIDEO_ANNOTATION_WINDOW_SECONDS;
  return (
    currentTime >= annotation.timestamp - VIDEO_ANNOTATION_SEEK_TOLERANCE &&
    currentTime <= annotation.timestamp + windowSeconds
  );
}
