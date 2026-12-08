-- Okapi: Voice note feedback columns, private feedback-audio storage bucket + RLS,
-- client approval undo RLS, and optional content.audio_label

-- 1. Add optional voice note columns to public.feedback (all nullable, zero breaking changes)
ALTER TABLE public.feedback
  ADD COLUMN IF NOT EXISTS voice_note_path text,
  ADD COLUMN IF NOT EXISTS voice_note_duration_sec integer;

-- 2. Add optional audio_label column to public.content for Instagram/social music label
ALTER TABLE public.content
  ADD COLUMN IF NOT EXISTS audio_label text;

-- 3. Private storage bucket for client voice note recordings
INSERT INTO storage.buckets (id, name, public)
VALUES ('feedback-audio', 'feedback-audio', false)
ON CONFLICT (id) DO NOTHING;

-- Allow authenticated client members (and agency members) to upload voice notes under {client_id}/{content_id}/...
DROP POLICY IF EXISTS "Members can upload feedback audio" ON storage.objects;
CREATE POLICY "Members can upload feedback audio"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'feedback-audio'
    AND (
      EXISTS (
        SELECT 1 FROM public.client_members cm
        WHERE cm.user_id = auth.uid()
          AND cm.client_id::text = (storage.foldername(name))[1]
      )
      OR EXISTS (
        SELECT 1 FROM public.clients c
        JOIN public.agency_members am ON am.agency_id = c.agency_id
        WHERE am.user_id = auth.uid()
          AND c.id::text = (storage.foldername(name))[1]
      )
    )
  );

-- Allow authenticated client members and their agency members to read voice notes
DROP POLICY IF EXISTS "Members can read feedback audio" ON storage.objects;
CREATE POLICY "Members can read feedback audio"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'feedback-audio'
    AND (
      EXISTS (
        SELECT 1 FROM public.client_members cm
        WHERE cm.user_id = auth.uid()
          AND cm.client_id::text = (storage.foldername(name))[1]
      )
      OR EXISTS (
        SELECT 1 FROM public.clients c
        JOIN public.agency_members am ON am.agency_id = c.agency_id
        WHERE am.user_id = auth.uid()
          AND c.id::text = (storage.foldername(name))[1]
      )
    )
  );

-- 4. Allow client approvers to delete their own approval (for Undo)
DROP POLICY IF EXISTS "Users can delete own approvals" ON public.approvals;
CREATE POLICY "Users can delete own approvals"
  ON public.approvals FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- 5. Allow client approvers to revert content status back to pending/resubmitted on Undo
DROP POLICY IF EXISTS "Client approvers can revert content status" ON public.content;
CREATE POLICY "Client approvers can revert content status"
  ON public.content FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.client_members cm
      WHERE cm.user_id = auth.uid()
        AND cm.client_id = content.client_id
        AND cm.role = 'approver'
    )
  )
  WITH CHECK (
    status IN ('pending', 'resubmitted', 'approved', 'changes_requested')
  );
