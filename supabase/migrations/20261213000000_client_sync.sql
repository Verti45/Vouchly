-- Clients synced from the client map (vipscale). Manually added clients keep external_id NULL.
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS external_id text,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS timezone text,
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS source_created_at timestamptz;

-- NULLs are distinct, so this only constrains synced clients
CREATE UNIQUE INDEX IF NOT EXISTS clients_agency_external_id_key
  ON public.clients (agency_id, external_id);
