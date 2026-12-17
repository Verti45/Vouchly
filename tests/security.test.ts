import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  createContentSchema,
  updateContentSchema,
  createUploadUrlSchema,
  createSignedReadUrlSchema,
  submitApprovalSchema,
  isValidWorkspaceMediaPath,
} from "../src/lib/validation/schemas.ts";
import { checkRateLimit } from "../src/lib/security/rate-limit.ts";

const AGENCY_ID = "11111111-1111-4111-8111-111111111111";
const CLIENT_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_CLIENT_ID = "33333333-3333-4333-8333-333333333333";
const VERSION_ID = "44444444-4444-4444-8444-444444444444";

describe("Workspace Media Path Isolation", () => {
  it("allows valid workspace-scoped media paths", () => {
    assert.equal(
      isValidWorkspaceMediaPath(
        `${AGENCY_ID}/${CLIENT_ID}/reel-1.mp4`,
        AGENCY_ID,
        CLIENT_ID
      ),
      true
    );
  });

  it("blocks cross-client media paths", () => {
    assert.equal(
      isValidWorkspaceMediaPath(
        `${AGENCY_ID}/${OTHER_CLIENT_ID}/secret.png`,
        AGENCY_ID,
        CLIENT_ID
      ),
      false
    );
  });

  it("blocks path traversal and backslash sequences", () => {
    assert.equal(
      isValidWorkspaceMediaPath(
        `${AGENCY_ID}/${CLIENT_ID}/../${OTHER_CLIENT_ID}/secret.png`,
        AGENCY_ID,
        CLIENT_ID
      ),
      false
    );
    assert.equal(
      isValidWorkspaceMediaPath(
        `${AGENCY_ID}/${CLIENT_ID}\\evil.png`,
        AGENCY_ID,
        CLIENT_ID
      ),
      false
    );
  });
});

describe("API Zod Validation Schemas", () => {
  it("accepts valid approval with Konva annotation_data", () => {
    const parsed = submitApprovalSchema.safeParse({
      version_id: VERSION_ID,
      decision: "changes_requested",
      comment: "Brighten the headline",
      annotation_data: {
        stageWidth: 360,
        stageHeight: 450,
        shapes: [
          { type: "freehand", points: [10, 20, 30, 40], stroke: "#f59e0b" },
          { type: "pin", x: 100, y: 120, label: "Fix font" },
        ],
      },
    });
    assert.equal(parsed.success, true);
  });

  it("rejects invalid approval decision values", () => {
    const parsed = submitApprovalSchema.safeParse({
      version_id: VERSION_ID,
      decision: "force_publish",
    });
    assert.equal(parsed.success, false);
  });

  it("rejects non-image/video MIME types on upload URL requests", () => {
    const htmlUpload = createUploadUrlSchema.safeParse({
      client_id: CLIENT_ID,
      filename: "payload.html",
      content_type: "text/html",
    });
    const jsUpload = createUploadUrlSchema.safeParse({
      client_id: CLIENT_ID,
      filename: "script.js",
      content_type: "application/javascript",
    });
    const validVideo = createUploadUrlSchema.safeParse({
      client_id: CLIENT_ID,
      filename: "launch.mp4",
      content_type: "video/mp4",
    });

    assert.equal(htmlUpload.success, false);
    assert.equal(jsUpload.success, false);
    assert.equal(validVideo.success, true);
  });

  it("caps signed URL expiration to 1 hour max", () => {
    const tooLong = createSignedReadUrlSchema.safeParse({
      media_path: `${AGENCY_ID}/${CLIENT_ID}/a.png`,
      expires_in: 86400,
    });
    assert.equal(tooLong.success, false);
  });

  it("requires valid UUID client_id on content creation", () => {
    const invalid = createContentSchema.safeParse({
      client_id: "not-a-uuid",
      title: "Test",
      platform: "tiktok",
      media_path: "a/b/c.mp4",
      media_type: "video/mp4",
    });
    assert.equal(invalid.success, false);
  });

  it("validates partial updates and rejects empty body on content PATCH", () => {
    const validReschedule = updateContentSchema.safeParse({
      planned_post_date: "2026-12-20T10:00:00.000Z",
    });
    const validClearCaption = updateContentSchema.safeParse({
      caption: null,
      title: "Updated Title",
    });
    const emptyBody = updateContentSchema.safeParse({});
    const invalidDate = updateContentSchema.safeParse({
      planned_post_date: "not-a-date",
    });

    assert.equal(validReschedule.success, true);
    assert.equal(validClearCaption.success, true);
    assert.equal(emptyBody.success, false);
    assert.equal(invalidDate.success, false);
  });
});

describe("Rate Limiter", () => {
  it("enforces request limits per key and isolates separate keys", () => {
    const keyA = `test-user-a-${Date.now()}`;
    const keyB = `test-user-b-${Date.now()}`;

    assert.equal(checkRateLimit(keyA, 2, 60_000).allowed, true);
    assert.equal(checkRateLimit(keyA, 2, 60_000).allowed, true);
    assert.equal(checkRateLimit(keyA, 2, 60_000).allowed, false);

    // Distinct key must remain unaffected
    assert.equal(checkRateLimit(keyB, 2, 60_000).allowed, true);
  });
});

describe("Supabase Migration Security & RLS Contracts", () => {
  const migrationsDir = path.resolve(process.cwd(), "supabase/migrations");
  const allSql = fs
    .readdirSync(migrationsDir)
    .sort()
    .map((file) => fs.readFileSync(path.join(migrationsDir, file), "utf8"))
    .join("\n");

  it("enables Row Level Security on all core tables", () => {
    const tables = [
      "public.profiles",
      "public.agency_members",
      "public.clients",
      "public.client_members",
      "public.content",
      "public.content_versions",
      "public.approvals",
      "public.feedback",
      "public.client_invitations",
    ];
    for (const table of tables) {
      assert.match(
        allSql,
        new RegExp(`ALTER TABLE ${table.replace(".", "\\.")} ENABLE ROW LEVEL SECURITY;`, "i"),
        `RLS must be enabled on ${table}`
      );
    }
  });

  it("prevents agency members from impersonating client approvals in RLS", () => {
    assert.match(allSql, /public\.is_client_approver\(ct\.client_id\)/i);
    assert.match(allSql, /NOT public\.is_agency_member\(ct\.agency_id\)/i);
  });

  it("keeps content-media storage bucket private and workspace-scoped", () => {
    assert.match(allSql, /VALUES \('content-media', 'content-media', false\)/i);
    assert.match(
      allSql,
      /Agency members can upload workspace content media/i
    );
    assert.match(
      allSql,
      /Authorized workspace members can read content media/i
    );
  });

  it("syncs content.status on approval and provides secure invitation acceptance RPC", () => {
    assert.match(allSql, /CREATE OR REPLACE FUNCTION public\.sync_content_status_on_approval/i);
    assert.match(allSql, /CREATE OR REPLACE FUNCTION public\.accept_client_invitation/i);
  });
});

describe("Team comments stay internal", () => {
  it("only grants agency members access", () => {
    const sql = fs.readFileSync(
      path.join(process.cwd(), "supabase/migrations/20261212230000_team_comments.sql"),
      "utf8"
    );
    assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
    assert.match(sql, /is_agency_member/);
    assert.doesNotMatch(sql, /is_client_member|is_client_approver/);
  });
});

describe("Signed media URL input", () => {
  const ok = (media_path: string) =>
    createSignedReadUrlSchema.safeParse({ media_path }).success;

  it("accepts upload paths", () => {
    assert.equal(ok(`${AGENCY_ID}/${CLIENT_ID}/a-b_c.webp`), true);
    assert.equal(ok(`r2:${AGENCY_ID}/${CLIENT_ID}/reel.mp4`), true);
  });

  it("rejects filter syntax", () => {
    assert.equal(ok('x",id.not.is.null,media_path.eq."'), false);
    assert.equal(ok("a/b,c}"), false);
  });
});
