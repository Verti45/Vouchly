-- Tighten storage.objects RLS for private content-media bucket
-- Expected path format: <agency_id>/<client_id>/<filename>
DROP POLICY IF EXISTS "Agency members can upload content media" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can read signed content media" ON storage.objects;

CREATE POLICY "Agency members can upload workspace content media"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'content-media'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.is_agency_member(((storage.foldername(name))[1])::uuid)
  );

CREATE POLICY "Authorized workspace members can read content media"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'content-media'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND (
      public.is_agency_member(((storage.foldername(name))[1])::uuid)
      OR public.is_client_member(((storage.foldername(name))[2])::uuid)
    )
  );
