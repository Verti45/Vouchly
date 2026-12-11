-- 1. Automatic updated_at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_clients_updated_at ON public.clients;
CREATE TRIGGER trg_clients_updated_at
  BEFORE UPDATE ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_content_updated_at ON public.content;
CREATE TRIGGER trg_content_updated_at
  BEFORE UPDATE ON public.content
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Auto-sync auth.users -> public.profiles on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name'),
    NEW.raw_user_meta_data ->> 'avatar_url'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
    updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. Atomically sync content.status when a client submits an approval
CREATE OR REPLACE FUNCTION public.sync_content_status_on_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.content
  SET
    status = CASE
      WHEN NEW.decision = 'approved' THEN 'approved'::content_status
      ELSE 'changes_requested'::content_status
    END,
    updated_at = now()
  WHERE id = NEW.content_id
    AND (current_version_id IS NULL OR current_version_id = NEW.version_id);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_approvals_sync_content_status ON public.approvals;
CREATE TRIGGER trg_approvals_sync_content_status
  AFTER INSERT ON public.approvals
  FOR EACH ROW EXECUTE FUNCTION public.sync_content_status_on_approval();

-- 4. Client invitations table
CREATE TABLE IF NOT EXISTS public.client_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  agency_id uuid NOT NULL,
  email text NOT NULL,
  role client_role NOT NULL DEFAULT 'approver',
  token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  invited_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  accepted_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_client_invitations_client_id ON public.client_invitations(client_id);
CREATE INDEX IF NOT EXISTS idx_client_invitations_email ON public.client_invitations(lower(email));
CREATE INDEX IF NOT EXISTS idx_client_invitations_token ON public.client_invitations(token);

ALTER TABLE public.client_invitations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agency members can manage client invitations"
  ON public.client_invitations FOR ALL
  USING (public.is_agency_member(agency_id))
  WITH CHECK (public.is_agency_member(agency_id));

-- 5. Secure RPC for an authenticated user to accept an invitation by token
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
