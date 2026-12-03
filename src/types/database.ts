export type ContentStatus =
  | "pending"
  | "approved"
  | "changes_requested"
  | "resubmitted";

export type SocialPlatform =
  | "instagram"
  | "tiktok"
  | "linkedin"
  | "facebook"
  | "x"
  | "youtube";

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
}

export interface AgencyMember {
  id: string;
  agency_id: string;
  user_id: string;
  role: "owner" | "admin" | "member";
  created_at: string;
}

export interface ClientWorkspace {
  id: string;
  agency_id: string;
  name: string;
  slug: string;
  created_at: string;
}

export interface ClientMember {
  id: string;
  client_id: string;
  user_id: string;
  role: "approver" | "viewer";
  created_at: string;
}

export interface ContentItem {
  id: string;
  client_id: string;
  title: string;
  caption: string | null;
  platform: SocialPlatform;
  planned_post_date: string | null;
  status: ContentStatus;
  current_version_id: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ContentVersion {
  id: string;
  content_id: string;
  version_number: number;
  media_path: string;
  media_type: "image" | "video";
  caption: string | null;
  created_by: string;
  created_at: string;
}

export interface ApprovalRecord {
  id: string;
  content_id: string;
  version_id: string;
  user_id: string;
  decision: "approved" | "changes_requested";
  created_at: string;
}

export interface FeedbackItem {
  id: string;
  content_id: string;
  version_id: string;
  user_id: string;
  comment: string;
  annotation_data: Record<string, unknown> | null;
  created_at: string;
}
