-- Columns the API already writes but no earlier migration created
ALTER TABLE public.content_versions
  ADD COLUMN IF NOT EXISTS media_paths text[],
  ADD COLUMN IF NOT EXISTS music_path text,
  ADD COLUMN IF NOT EXISTS music_title text,
  ADD COLUMN IF NOT EXISTS music_start_time integer DEFAULT 0;

-- Sync content.status when an approval is changed, not only when first inserted
DROP TRIGGER IF EXISTS trg_approvals_sync_content_status ON public.approvals;
CREATE TRIGGER trg_approvals_sync_content_status
  AFTER INSERT OR UPDATE OF decision ON public.approvals
  FOR EACH ROW EXECUTE FUNCTION public.sync_content_status_on_approval();

-- Client approvers must not have UPDATE on content rows (it allowed editing any column).
-- Undo goes through this function instead.
DROP POLICY IF EXISTS "Client approvers can revert content status" ON public.content;

CREATE OR REPLACE FUNCTION public.undo_client_approval(
  target_content_id uuid,
  revert_status content_status
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_content public.content%ROWTYPE;
BEGIN
  SELECT * INTO v_content FROM public.content WHERE id = target_content_id FOR UPDATE;

  IF NOT FOUND OR NOT public.is_client_approver(v_content.client_id) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  IF revert_status NOT IN ('pending', 'resubmitted') THEN
    RAISE EXCEPTION 'Invalid status';
  END IF;

  DELETE FROM public.approvals
  WHERE content_id = target_content_id
    AND version_id = v_content.current_version_id
    AND user_id = auth.uid();

  -- Only revert if this user actually had a decision to undo
  IF FOUND THEN
    UPDATE public.content SET status = revert_status WHERE id = target_content_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.undo_client_approval(uuid, content_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.undo_client_approval(uuid, content_status) TO authenticated;

-- Realtime events for the agency dashboard
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['content', 'feedback'] LOOP
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
      AND NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
      )
    THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
