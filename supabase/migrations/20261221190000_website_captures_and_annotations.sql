-- Additive schema for full-page website captures & percentage-locked annotations.
-- Does not modify or drop any existing tables or policies.

CREATE TABLE IF NOT EXISTS public.website_captures (
  post_id UUID PRIMARY KEY REFERENCES public.content(id) ON DELETE CASCADE,
  source_url TEXT NOT NULL,
  desktop_image_url TEXT,
  desktop_width INT,
  desktop_height INT,
  mobile_image_url TEXT,
  mobile_width INT,
  mobile_height INT,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.website_annotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.content(id) ON DELETE CASCADE,
  viewport TEXT NOT NULL CHECK (viewport IN ('desktop', 'mobile')),
  type TEXT NOT NULL CHECK (type IN ('text', 'pin', 'freehand', 'arrow', 'rect')),
  x_percent DOUBLE PRECISION NOT NULL CHECK (x_percent >= 0 AND x_percent <= 1),
  y_percent DOUBLE PRECISION NOT NULL CHECK (y_percent >= 0 AND y_percent <= 1),
  content TEXT,
  shape_data JSONB,
  color TEXT NOT NULL DEFAULT '#F97216',
  author_id UUID NOT NULL,
  author_role TEXT NOT NULL CHECK (author_role IN ('client', 'agency')),
  resolved BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.website_captures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.website_annotations ENABLE ROW LEVEL SECURITY;

-- Captures: readable by anyone with access to the parent content row
CREATE POLICY "Users can view website captures for accessible content"
  ON public.website_captures
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.content c
      WHERE c.id = website_captures.post_id
    )
  );

CREATE POLICY "Agency members can manage website captures"
  ON public.website_captures
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.content c
      JOIN public.agency_members am ON am.agency_id = c.agency_id
      WHERE c.id = website_captures.post_id
        AND am.user_id = auth.uid()
    )
  );

-- Annotations: readable & insertable by anyone with access to the parent content row
CREATE POLICY "Users can view website annotations for accessible content"
  ON public.website_annotations
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.content c
      WHERE c.id = website_annotations.post_id
    )
  );

CREATE POLICY "Users can insert website annotations for accessible content"
  ON public.website_annotations
  FOR INSERT
  WITH CHECK (
    author_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.content c
      WHERE c.id = website_annotations.post_id
    )
  );

CREATE POLICY "Authors can update or delete own website annotations"
  ON public.website_annotations
  FOR UPDATE
  USING (author_id = auth.uid());

CREATE POLICY "Authors can delete own website annotations"
  ON public.website_annotations
  FOR DELETE
  USING (author_id = auth.uid());

CREATE POLICY "Agency members can resolve website annotations"
  ON public.website_annotations
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.content c
      JOIN public.agency_members am ON am.agency_id = c.agency_id
      WHERE c.id = website_annotations.post_id
        AND am.user_id = auth.uid()
    )
  );
