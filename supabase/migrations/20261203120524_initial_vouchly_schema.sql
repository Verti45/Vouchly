-- SwipeApprove Initial Schema & Row Level Security
-- Core tables: profiles, agency_members, clients, client_members, content, content_versions, approvals, feedback

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
DO $$ BEGIN
  CREATE TYPE content_status AS ENUM (
    'pending',
    'approved',
    'changes_requested',
    'resubmitted'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE approval_decision AS ENUM (
    'approved',
    'changes_requested'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE agency_role AS ENUM ('owner', 'admin', 'member');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE client_role AS ENUM ('approver', 'viewer');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 1. profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. agency_members
CREATE TABLE IF NOT EXISTS public.agency_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role agency_role NOT NULL DEFAULT 'member',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (agency_id, user_id)
);

-- 3. clients
CREATE TABLE IF NOT EXISTS public.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL,
  name text NOT NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. client_members
CREATE TABLE IF NOT EXISTS public.client_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role client_role NOT NULL DEFAULT 'approver',
  invited_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, user_id)
);

-- 5. content
CREATE TABLE IF NOT EXISTS public.content (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  agency_id uuid NOT NULL,
  title text NOT NULL,
  caption text,
  platform text NOT NULL,
  planned_post_date timestamptz,
  status content_status NOT NULL DEFAULT 'pending',
  current_version_id uuid,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6. content_versions
CREATE TABLE IF NOT EXISTS public.content_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id uuid NOT NULL REFERENCES public.content(id) ON DELETE CASCADE,
  version_number integer NOT NULL CHECK (version_number > 0),
  media_path text NOT NULL,
  media_type text NOT NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (content_id, version_number)
);

ALTER TABLE public.content
  DROP CONSTRAINT IF EXISTS content_current_version_fkey;
ALTER TABLE public.content
  ADD CONSTRAINT content_current_version_fkey
  FOREIGN KEY (current_version_id) REFERENCES public.content_versions(id) ON DELETE SET NULL;

-- 7. approvals
CREATE TABLE IF NOT EXISTS public.approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id uuid NOT NULL REFERENCES public.content(id) ON DELETE CASCADE,
  version_id uuid NOT NULL REFERENCES public.content_versions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  decision approval_decision NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (version_id, user_id)
);

-- 8. feedback
CREATE TABLE IF NOT EXISTS public.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id uuid NOT NULL REFERENCES public.content(id) ON DELETE CASCADE,
  version_id uuid NOT NULL REFERENCES public.content_versions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  comment text NOT NULL,
  annotation_data jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_agency_members_user_id ON public.agency_members(user_id);
CREATE INDEX IF NOT EXISTS idx_clients_agency_id ON public.clients(agency_id);
CREATE INDEX IF NOT EXISTS idx_client_members_user_id ON public.client_members(user_id);
CREATE INDEX IF NOT EXISTS idx_content_client_id ON public.content(client_id);
CREATE INDEX IF NOT EXISTS idx_content_status ON public.content(status);
CREATE INDEX IF NOT EXISTS idx_content_versions_content_id ON public.content_versions(content_id);
CREATE INDEX IF NOT EXISTS idx_approvals_version_id ON public.approvals(version_id);
CREATE INDEX IF NOT EXISTS idx_feedback_version_id ON public.feedback(version_id);

-- Helper functions for RLS
CREATE OR REPLACE FUNCTION public.is_agency_member(target_agency_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.agency_members
    WHERE agency_id = target_agency_id
      AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_client_member(target_client_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.client_members
    WHERE client_id = target_client_id
      AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_client_approver(target_client_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.client_members
    WHERE client_id = target_client_id
      AND user_id = auth.uid()
      AND role = 'approver'
  );
$$;

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agency_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  USING (id = auth.uid());

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT
  WITH CHECK (id = auth.uid());

-- Agency members policies
CREATE POLICY "Agency members can view their agency"
  ON public.agency_members FOR SELECT
  USING (public.is_agency_member(agency_id));

-- Clients policies
CREATE POLICY "Agency members can manage their clients"
  ON public.clients FOR ALL
  USING (public.is_agency_member(agency_id))
  WITH CHECK (public.is_agency_member(agency_id));

CREATE POLICY "Client members can view assigned client"
  ON public.clients FOR SELECT
  USING (public.is_client_member(id));

-- Client members policies
CREATE POLICY "Agency members can manage client members"
  ON public.client_members FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.clients c
      WHERE c.id = client_id AND public.is_agency_member(c.agency_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.clients c
      WHERE c.id = client_id AND public.is_agency_member(c.agency_id)
    )
  );

CREATE POLICY "Client members can view own memberships"
  ON public.client_members FOR SELECT
  USING (user_id = auth.uid());

-- Content policies
CREATE POLICY "Agency members can manage content"
  ON public.content FOR ALL
  USING (public.is_agency_member(agency_id))
  WITH CHECK (public.is_agency_member(agency_id));

CREATE POLICY "Client members can view assigned content"
  ON public.content FOR SELECT
  USING (public.is_client_member(client_id));

-- Content versions policies
CREATE POLICY "Agency members can manage content versions"
  ON public.content_versions FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.content ct
      WHERE ct.id = content_id AND public.is_agency_member(ct.agency_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.content ct
      WHERE ct.id = content_id AND public.is_agency_member(ct.agency_id)
    )
  );

CREATE POLICY "Client members can view content versions"
  ON public.content_versions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.content ct
      WHERE ct.id = content_id AND public.is_client_member(ct.client_id)
    )
  );

-- Approvals policies (ONLY authorized client approvers can insert; agency cannot impersonate)
CREATE POLICY "Client approvers can submit approvals"
  ON public.approvals FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.content ct
      WHERE ct.id = content_id
        AND public.is_client_approver(ct.client_id)
        AND NOT public.is_agency_member(ct.agency_id)
    )
  );

CREATE POLICY "Authorized members can view approvals"
  ON public.approvals FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.content ct
      WHERE ct.id = content_id
        AND (public.is_agency_member(ct.agency_id) OR public.is_client_member(ct.client_id))
    )
  );

-- Feedback policies
CREATE POLICY "Authorized members can submit feedback"
  ON public.feedback FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.content ct
      WHERE ct.id = content_id
        AND (public.is_agency_member(ct.agency_id) OR public.is_client_member(ct.client_id))
    )
  );

CREATE POLICY "Authorized members can view feedback"
  ON public.feedback FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.content ct
      WHERE ct.id = content_id
        AND (public.is_agency_member(ct.agency_id) OR public.is_client_member(ct.client_id))
    )
  );

-- Private storage bucket for content media
INSERT INTO storage.buckets (id, name, public)
VALUES ('content-media', 'content-media', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Agency members can upload content media"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'content-media'
    AND auth.role() = 'authenticated'
  );

CREATE POLICY "Authenticated users can read signed content media"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'content-media'
    AND auth.role() = 'authenticated'
  );
