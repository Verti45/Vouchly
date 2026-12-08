-- Okapi: Allow approval upsert (UPDATE RLS) and workspace-scoped profile joins (SELECT RLS)

-- 1. Allow users to update their own approval decision (required for UPSERT on version_id, user_id)
DROP POLICY IF EXISTS "Users can update own approvals" ON public.approvals;
CREATE POLICY "Users can update own approvals"
  ON public.approvals FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 2. Allow workspace co-members (same agency, or agency <-> client) to read basic profile info
DROP POLICY IF EXISTS "Workspace members can view co-member profiles" ON public.profiles;
CREATE POLICY "Workspace members can view co-member profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.agency_members am1
      JOIN public.agency_members am2 ON am1.agency_id = am2.agency_id
      WHERE am1.user_id = auth.uid()
        AND am2.user_id = profiles.id
    )
    OR EXISTS (
      SELECT 1
      FROM public.agency_members am
      JOIN public.clients c ON c.agency_id = am.agency_id
      JOIN public.client_members cm ON cm.client_id = c.id
      WHERE (am.user_id = auth.uid() AND cm.user_id = profiles.id)
         OR (cm.user_id = auth.uid() AND am.user_id = profiles.id)
    )
    OR EXISTS (
      SELECT 1
      FROM public.client_members cm1
      JOIN public.client_members cm2 ON cm1.client_id = cm2.client_id
      WHERE cm1.user_id = auth.uid()
        AND cm2.user_id = profiles.id
    )
  );
