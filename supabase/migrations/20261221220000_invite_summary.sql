-- Lets the invite page show who sent the link and how many posts are waiting,
-- before the client signs in. Returns nothing without a valid invite token.
CREATE OR REPLACE FUNCTION public.invite_summary(invite_token text)
RETURNS TABLE (sender_name text, pending_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    COALESCE(NULLIF(p.full_name, ''), 'Your agency'),
    (SELECT count(*) FROM public.content c
      WHERE c.client_id = i.client_id
        AND c.status IN ('pending', 'resubmitted'))
  FROM public.client_invitations i
  LEFT JOIN public.profiles p ON p.id = i.invited_by
  WHERE i.token = invite_token
    AND (i.accepted_at IS NOT NULL OR i.expires_at > now());
$$;

GRANT EXECUTE ON FUNCTION public.invite_summary(text) TO anon, authenticated;
