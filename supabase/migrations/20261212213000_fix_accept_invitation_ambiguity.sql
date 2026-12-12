-- Re-apply accept_client_invitation: the live database has a version where
-- "client_id" is ambiguous. Safe to run more than once.
CREATE OR REPLACE FUNCTION public.accept_client_invitation(invite_token text)
RETURNS TABLE (client_id uuid, role client_role)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_invite public.client_invitations%ROWTYPE;
  v_user_id uuid;
  v_user_email text;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT email INTO v_user_email
  FROM public.profiles
  WHERE id = v_user_id;

  SELECT * INTO v_invite
  FROM public.client_invitations
  WHERE token = invite_token
    AND accepted_at IS NULL
    AND expires_at > now()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or expired invitation';
  END IF;

  IF v_user_email IS NULL OR lower(v_user_email) <> lower(v_invite.email) THEN
    RAISE EXCEPTION 'Invitation email does not match signed-in account';
  END IF;

  INSERT INTO public.client_members (client_id, user_id, role, invited_by)
  VALUES (v_invite.client_id, v_user_id, v_invite.role, v_invite.invited_by)
  ON CONFLICT (client_id, user_id) DO UPDATE SET role = EXCLUDED.role;

  UPDATE public.client_invitations
  SET accepted_at = now()
  WHERE id = v_invite.id;

  RETURN QUERY SELECT v_invite.client_id, v_invite.role;
END;
$$;

GRANT EXECUTE ON FUNCTION public.accept_client_invitation(text) TO authenticated;
