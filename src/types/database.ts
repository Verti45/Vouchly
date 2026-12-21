export type ContentStatus =
  | "pending"
  | "approved"
  | "changes_requested"
  | "resubmitted";

export type ApprovalDecision = "approved" | "changes_requested";
export type AgencyRole = "owner" | "admin" | "member";
export type ClientRole = "approver" | "viewer";

export type SocialPlatform =
  | "instagram"
  | "tiktok"
  | "linkedin"
  | "facebook"
  | "x"
  | "youtube"
  | "blog"
  | "website";

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface AgencyMember {
  id: string;
  agency_id: string;
  user_id: string;
  role: AgencyRole;
  created_at: string;
}

export interface ClientWorkspace {
  id: string;
  agency_id: string;
  name: string;
  slug: string;
  created_at: string;
  is_active?: boolean;
  timezone?: string | null;
  image_url?: string | null;
}

export interface Client {
  id: string;
  agency_id: string;
  name: string;
  slug?: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClientMember {
  id: string;
  client_id: string;
  user_id: string;
  role: ClientRole;
  invited_by?: string | null;
  created_at: string;
}

export interface ClientInvitation {
  id: string;
  client_id: string;
  agency_id: string;
  email: string;
  role: ClientRole;
  token: string;
  invited_by: string | null;
  accepted_at: string | null;
  expires_at: string;
  created_at: string;
}

export interface ContentItem {
  id: string;
  client_id: string;
  title: string;
  caption: string | null;
  platform: SocialPlatform;
  planned_post_date: string | null;
  audio_label?: string | null;
  status: ContentStatus;
  current_version_id: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface Content {
  id: string;
  client_id: string;
  agency_id: string;
  title: string;
  caption: string | null;
  platform: string;
  planned_post_date: string | null;
  audio_label?: string | null;
  status: ContentStatus;
  current_version_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ContentVersion {
  id: string;
  content_id: string;
  version_number: number;
  media_path: string;
  media_type: string;
  created_by: string | null;
  created_at: string;
}

export interface Approval {
  id: string;
  content_id: string;
  version_id: string;
  user_id: string;
  decision: ApprovalDecision;
  created_at: string;
}

export type ApprovalRecord = Approval;

export interface AnnotationShape {
  id?: string;
  type: "freehand" | "rect" | "circle" | "arrow" | "pin";
  points?: number[];
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  radius?: number;
  stroke?: string;
  strokeWidth?: number;
  label?: string;
}

export interface AnnotationData {
  stageWidth: number;
  stageHeight: number;
  shapes: AnnotationShape[];
}

export interface Feedback {
  id: string;
  content_id: string;
  version_id: string;
  user_id: string;
  comment: string;
  annotation_data: AnnotationData | Record<string, unknown> | null;
  created_at: string;
}

export type FeedbackItem = Feedback;
