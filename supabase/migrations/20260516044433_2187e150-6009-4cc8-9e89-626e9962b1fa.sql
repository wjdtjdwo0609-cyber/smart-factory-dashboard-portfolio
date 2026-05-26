ALTER TABLE public.io_status
  ADD COLUMN IF NOT EXISTS x004_conv1_arrival boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS x005_conv3_arrival boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS x006_conv4_arrival boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS x007_cyl_fwd_done boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS x008_cyl_rev_done boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS x009_submotor_pos boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS x010_stopper_up_done boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS x011_stopper_down_done boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS x012_process_entry boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS x013_robot1_done boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS x014_robot2_done boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS x015_robot3_done boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS x016_v2_ok boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS x017_v2_ng boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS x018_loadcell_done boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS y_cyl_rev boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS y_stopper_up boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS y_stopper_down boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS y_submotor boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS y_master_conv_fwd boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS m0_system_run boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS m20_v1_ok boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS m21_v1_ng boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS m100_route_ok boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS m200_route_ng boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS m300_scada_ok boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS m301_scada_ng boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS m400_step_ng integer NOT NULL DEFAULT 0 CHECK (m400_step_ng BETWEEN 0 AND 9),
  ADD COLUMN IF NOT EXISTS m410_supplement boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS d100_target_qty integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS d101_current_qty integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS d102_ok_total integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS d103_ng_total integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS d104_cycle_ms integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS d110_product_id integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS d112_product_type integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS d114_socket_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS d116_unit_price integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS d118_total_price integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS d300_defect_type integer NOT NULL DEFAULT 0 CHECK (d300_defect_type BETWEEN 0 AND 9),
  ADD COLUMN IF NOT EXISTS d400_bad_idx integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS d502_weight_g numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS d504_weight_expected numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS d506_weight_tolerance numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS d610_elev_pos integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS current_step integer NOT NULL DEFAULT 0 CHECK (current_step BETWEEN 0 AND 6),
  ADD COLUMN IF NOT EXISTS branch_route text NOT NULL DEFAULT 'NONE' CHECK (branch_route IN ('NONE','OK','NG')),
  ADD COLUMN IF NOT EXISTS unit_price numeric NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.defect_analytics (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  ng_v1_count integer NOT NULL DEFAULT 0,
  ng_v2_count integer NOT NULL DEFAULT 0,
  ng_loadcell_count integer NOT NULL DEFAULT 0,
  ng_robot1_count integer NOT NULL DEFAULT 0,
  ng_robot2_count integer NOT NULL DEFAULT 0,
  ng_robot3_count integer NOT NULL DEFAULT 0,
  ng_other_count integer NOT NULL DEFAULT 0,
  defect_pin_bend integer NOT NULL DEFAULT 0,
  defect_crack integer NOT NULL DEFAULT 0,
  defect_foreign integer NOT NULL DEFAULT 0,
  defect_dim integer NOT NULL DEFAULT 0,
  defect_scratch integer NOT NULL DEFAULT 0,
  defect_screw integer NOT NULL DEFAULT 0,
  supplement_runs integer NOT NULL DEFAULT 0,
  window_size integer NOT NULL DEFAULT 50 CHECK (window_size BETWEEN 10 AND 500),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

INSERT INTO public.defect_analytics (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.set_defect_analytics_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS defect_analytics_set_updated_at ON public.defect_analytics;
CREATE TRIGGER defect_analytics_set_updated_at
  BEFORE UPDATE ON public.defect_analytics
  FOR EACH ROW EXECUTE FUNCTION public.set_defect_analytics_updated_at();

ALTER TABLE public.defect_analytics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view defect_analytics" ON public.defect_analytics;
DROP POLICY IF EXISTS "Anyone can update defect_analytics" ON public.defect_analytics;
CREATE POLICY "Anyone can view defect_analytics" ON public.defect_analytics FOR SELECT USING (true);
CREATE POLICY "Anyone can update defect_analytics" ON public.defect_analytics FOR UPDATE USING (true);

ALTER PUBLICATION supabase_realtime ADD TABLE public.defect_analytics;

ALTER TABLE public.production_logs
  ADD COLUMN IF NOT EXISTS detect_stage text
    CHECK (detect_stage IS NULL OR detect_stage IN
      ('VISION1','VISION2','LOADCELL','ROBOT1','ROBOT2','ROBOT3','MANUAL','OTHER'));