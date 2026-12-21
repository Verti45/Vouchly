import { z } from "zod";

export const uuidSchema = z.string().uuid();

export const createClientSchema = z.object({
  agency_id: uuidSchema,
  name: z.string().trim().min(1).max(120),
});

export const updateClientSchema = z.object({
  name: z.string().trim().min(1).max(120),
});

export const createInvitationSchema = z.object({
  email: z.string().trim().email().max(255),
  role: z.enum(["approver", "viewer"]).default("approver"),
});

export const acceptInvitationSchema = z.object({
  token: z.string().trim().min(16).max(128),
});

export const createContentSchema = z.object({
  client_id: uuidSchema,
  title: z.string().trim().min(1).max(200),
  caption: z.string().trim().max(5000).nullable().optional(),
  platform: z.string().trim().min(1).max(60),
  planned_post_date: z.string().datetime().nullable().optional(),
  media_path: z.string().trim().min(1).max(500),
  media_paths: z.array(z.string().trim().min(1).max(500)).max(20).optional(),
  media_type: z.string().trim().min(1).max(100),
  music_path: z.string().trim().min(1).max(500).nullable().optional(),
  music_title: z.string().trim().min(1).max(200).nullable().optional(),
  music_start_time: z.number().int().min(0).max(36000).optional(),
});

export const updateContentSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    caption: z.string().trim().max(5000).nullable().optional(),
    platform: z.string().trim().min(1).max(60).optional(),
    planned_post_date: z.string().datetime().nullable().optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.caption !== undefined ||
      data.platform !== undefined ||
      data.planned_post_date !== undefined,
    { message: "At least one field must be provided" }
  );

export const createVersionSchema = z.object({
  media_path: z.string().trim().min(1).max(500),
  media_paths: z.array(z.string().trim().min(1).max(500)).max(20).optional(),
  replace_slide_index: z.number().int().min(0).max(19).optional(),
  media_type: z.string().trim().min(1).max(100),
  music_path: z.string().trim().min(1).max(500).nullable().optional(),
  music_title: z.string().trim().min(1).max(200).nullable().optional(),
  music_start_time: z.number().int().min(0).max(36000).optional(),
});

export const annotationShapeSchema = z.object({
  id: z.string().max(64).optional(),
  type: z.enum(["freehand", "rect", "circle", "arrow", "pin"]),
  points: z.array(z.number().finite()).max(5000).optional(),
  x: z.number().finite().optional(),
  y: z.number().finite().optional(),
  width: z.number().finite().optional(),
  height: z.number().finite().optional(),
  radius: z.number().finite().optional(),
  stroke: z.string().max(32).optional(),
  strokeWidth: z.number().positive().max(64).optional(),
  label: z.string().max(200).optional(),
  timestamp: z.number().min(0).max(86400).optional(),
  slide_index: z.number().int().min(0).max(100).optional(),
});

export const videoAnnotationStrokeSchema = z.object({
  id: z.string().max(120),
  points: z.array(z.object({ x: z.number().finite(), y: z.number().finite() })).max(5000),
  color: z.string().max(32),
  strokeWidth: z.number().positive().max(64),
});

export const videoAnnotationSessionSchema = z.object({
  id: z.string().max(120),
  timestamp: z.number().min(0).max(86400),
  formattedTime: z.string().max(32),
  strokes: z.array(videoAnnotationStrokeSchema).max(200),
  comment: z.string().max(2000).optional(),
  createdAt: z.string().max(64),
});

export const annotationDataSchema = z.object({
  stageWidth: z.number().positive().max(10000),
  stageHeight: z.number().positive().max(10000),
  slide_index: z.number().int().min(0).max(100).optional(),
  timestamp_seconds: z.number().min(0).max(86400).nullable().optional(),
  shapes: z.array(annotationShapeSchema).max(1000),
  video_annotations: z.array(videoAnnotationSessionSchema).max(100).optional(),
});

export const submitApprovalSchema = z.object({
  version_id: uuidSchema,
  decision: z.enum(["approved", "changes_requested"]),
  comment: z.string().trim().min(1).max(2000).optional(),
  annotation_data: annotationDataSchema.nullable().optional(),
  voice_note_path: z.string().trim().min(1).max(500).nullable().optional(),
  voice_note_duration_sec: z.number().int().min(0).max(600).nullable().optional(),
});

export const undoApprovalSchema = z.object({
  previous_status: z.enum(["pending", "resubmitted"]).default("pending"),
});

export const createFeedbackSchema = z.object({
  version_id: uuidSchema,
  comment: z.string().trim().max(2000).default(""),
  annotation_data: annotationDataSchema.nullable().optional(),
  voice_note_path: z.string().trim().min(1).max(500).nullable().optional(),
  voice_note_duration_sec: z.number().int().min(0).max(600).nullable().optional(),
});

export const createTeamCommentSchema = z.object({
  body: z.string().trim().min(1).max(2000),
  author_name: z.string().trim().min(1).max(120),
});

export const updateProfileSchema = z.object({
  full_name: z.string().trim().min(1).max(120),
  avatar_url: z
    .string()
    .max(200_000)
    .regex(/^(https:\/\/|data:image\/(jpeg|png|webp);base64,)/)
    .nullable(),
});

export const createUploadUrlSchema = z.object({
  client_id: uuidSchema,
  filename: z.string().trim().min(1).max(255),
  content_type: z
    .string()
    .trim()
    .regex(/^(image|video|audio)\/[a-zA-Z0-9.+-]+$/, "Only image, video, and audio uploads are allowed"),
});

export const createSignedReadUrlSchema = z.object({
  // Interpolated into a PostgREST filter: allow only what upload paths contain
  media_path: z.string().trim().min(1).max(500).regex(/^(r2:)?[A-Za-z0-9._\/-]+$/),
  expires_in: z.number().int().min(60).max(3600).default(900),
});

export function isSafeWebsiteUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isValidWorkspaceMediaPath(
  mediaPath: string,
  agencyId: string,
  clientId: string
): boolean {
  if (mediaPath.includes("..") || mediaPath.includes("\\")) {
    return false;
  }
  const normalized = mediaPath.replace(/^(?:r2:\/\/|r2:|https?:\/\/[^/]+\/)/i, "");
  const expectedPrefix = `${agencyId}/${clientId}/`;
  return normalized.startsWith(expectedPrefix) && normalized.length > expectedPrefix.length;
}
