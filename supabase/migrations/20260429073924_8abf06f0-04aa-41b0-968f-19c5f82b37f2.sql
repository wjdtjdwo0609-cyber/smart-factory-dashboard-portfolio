
ALTER TABLE public.factory_status
  ADD COLUMN IF NOT EXISTS blue_qty integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS green_qty integer NOT NULL DEFAULT 0;

ALTER TABLE public.app_config
  ADD COLUMN IF NOT EXISTS blue_label text NOT NULL DEFAULT 'Blue',
  ADD COLUMN IF NOT EXISTS green_label text NOT NULL DEFAULT 'Green';

ALTER TABLE public.app_config
  DROP CONSTRAINT IF EXISTS app_config_pkey;
ALTER TABLE public.app_config
  ADD CONSTRAINT app_config_pkey PRIMARY KEY (id);

INSERT INTO public.app_config (id, blue_label, green_label)
VALUES (1, 'Blue', 'Green')
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Anyone can update app config" ON public.app_config;
CREATE POLICY "Anyone can update app config"
  ON public.app_config FOR UPDATE
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can insert app config" ON public.app_config;
CREATE POLICY "Anyone can insert app config"
  ON public.app_config FOR INSERT
  WITH CHECK (true);
