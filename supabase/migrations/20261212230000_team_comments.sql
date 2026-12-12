-- Internal agency comments on a post. Clients have no access.
CREATE TABLE IF NOT EXISTS public.team_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id uuid NOT NULL REFERENCES public.content(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name text NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_team_comments_content_id ON public.team_comments(content_id);

ALTER TABLE public.team_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Agency members can view team comments" ON public.team_comments;
CREATE POLICY "Agency members can view team comments"
  ON public.team_comments FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.content ct
      WHERE ct.id = content_id AND public.is_agency_member(ct.agency_id)
    )
  );

DROP POLICY IF EXISTS "Agency members can add team comments" ON public.team_comments;
CREATE POLICY "Agency members can add team comments"
  ON public.team_comments FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.content ct
      WHERE ct.id = content_id AND public.is_agency_member(ct.agency_id)
    )
  );

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
    AND NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'team_comments'
    )
  THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.team_comments;
  END IF;
END $$;
