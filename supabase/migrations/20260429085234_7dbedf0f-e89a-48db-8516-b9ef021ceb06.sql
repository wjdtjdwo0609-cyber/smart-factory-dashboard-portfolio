ALTER TABLE public.plc_mapping
  ADD COLUMN IF NOT EXISTS system text NOT NULL DEFAULT 'A';

CREATE INDEX IF NOT EXISTS idx_plc_mapping_system ON public.plc_mapping(system);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'plc_mapping_tag_name_key'
  ) THEN
    ALTER TABLE public.plc_mapping DROP CONSTRAINT plc_mapping_tag_name_key;
  END IF;
END $$;

ALTER TABLE public.plc_mapping
  DROP CONSTRAINT IF EXISTS plc_mapping_system_tag_name_unique;
ALTER TABLE public.plc_mapping
  ADD CONSTRAINT plc_mapping_system_tag_name_unique UNIQUE (system, tag_name);