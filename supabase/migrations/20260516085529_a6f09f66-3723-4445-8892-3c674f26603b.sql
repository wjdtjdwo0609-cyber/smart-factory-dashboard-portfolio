-- LoadCell Digital Twin tables
CREATE TABLE IF NOT EXISTS public.loadcell_live (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  weight_g double precision NOT NULL DEFAULT 0,
  verdict text NOT NULL DEFAULT 'IDLE'
    CHECK (verdict IN ('PASS', 'NG', 'UNCERTAIN', 'IDLE')),
  product_class text,
  range_min_g double precision,
  range_max_g double precision,
  range_nominal_g double precision,
  deviation_g double precision,
  deviation_pct double precision,
  connection text NOT NULL DEFAULT 'DISCONNECTED'
    CHECK (connection IN ('DISCONNECTED', 'CONNECTING', 'CONNECTED', 'ERROR')),
  health text NOT NULL DEFAULT 'DEAD'
    CHECK (health IN ('LIVE', 'STALE', 'DEAD')),
  adapter text,
  sample_hz_target double precision DEFAULT 10,
  last_sample_age_s double precision,
  uptime_s double precision DEFAULT 0,
  total_samples bigint NOT NULL DEFAULT 0,
  total_failures bigint NOT NULL DEFAULT 0,
  consecutive_failures integer NOT NULL DEFAULT 0,
  reconnect_attempts integer NOT NULL DEFAULT 0,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
INSERT INTO public.loadcell_live (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.loadcell_samples (
  id bigserial PRIMARY KEY,
  ts timestamp with time zone NOT NULL DEFAULT now(),
  weight_g double precision NOT NULL,
  raw bigint,
  source text
);
CREATE INDEX IF NOT EXISTS loadcell_samples_ts_idx
  ON public.loadcell_samples (ts DESC);

CREATE TABLE IF NOT EXISTS public.loadcell_verdicts (
  id bigserial PRIMARY KEY,
  ts timestamp with time zone NOT NULL DEFAULT now(),
  verdict text NOT NULL CHECK (verdict IN ('PASS', 'NG', 'UNCERTAIN')),
  weight_g double precision NOT NULL,
  product_class text,
  range_nominal_g double precision,
  deviation_g double precision,
  deviation_pct double precision,
  reason text,
  confidence double precision DEFAULT 1.0
);
CREATE INDEX IF NOT EXISTS loadcell_verdicts_ts_idx
  ON public.loadcell_verdicts (ts DESC);
CREATE INDEX IF NOT EXISTS loadcell_verdicts_verdict_ts_idx
  ON public.loadcell_verdicts (verdict, ts DESC);

CREATE TABLE IF NOT EXISTS public.loadcell_health (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  pass_8pin bigint NOT NULL DEFAULT 0,
  pass_12pin bigint NOT NULL DEFAULT 0,
  ng_total bigint NOT NULL DEFAULT 0,
  ng_outside_range bigint NOT NULL DEFAULT 0,
  ng_low_confidence bigint NOT NULL DEFAULT 0,
  noise_std_g_recent double precision,
  noise_std_g_baseline double precision,
  noise_drift_ratio double precision,
  drop_events bigint NOT NULL DEFAULT 0,
  reconnect_total bigint NOT NULL DEFAULT 0,
  last_reconnect_at timestamp with time zone,
  bridge_started_at timestamp with time zone DEFAULT now(),
  last_pass_at timestamp with time zone,
  last_ng_at timestamp with time zone,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
INSERT INTO public.loadcell_health (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS loadcell_live_set_updated_at ON public.loadcell_live;
CREATE TRIGGER loadcell_live_set_updated_at
  BEFORE UPDATE ON public.loadcell_live
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS loadcell_health_set_updated_at ON public.loadcell_health;
CREATE TRIGGER loadcell_health_set_updated_at
  BEFORE UPDATE ON public.loadcell_health
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.on_loadcell_verdict_insert()
RETURNS TRIGGER LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  UPDATE public.loadcell_health SET
    pass_8pin = pass_8pin + CASE WHEN NEW.verdict = 'PASS' AND NEW.product_class = '8pin'  THEN 1 ELSE 0 END,
    pass_12pin = pass_12pin + CASE WHEN NEW.verdict = 'PASS' AND NEW.product_class = '12pin' THEN 1 ELSE 0 END,
    ng_total = ng_total + CASE WHEN NEW.verdict = 'NG' THEN 1 ELSE 0 END,
    ng_outside_range = ng_outside_range + CASE
      WHEN NEW.verdict = 'NG' AND NEW.product_class IS NULL THEN 1 ELSE 0 END,
    ng_low_confidence = ng_low_confidence + CASE
      WHEN NEW.verdict = 'NG' AND NEW.confidence < 0.8 THEN 1 ELSE 0 END,
    last_pass_at = CASE WHEN NEW.verdict = 'PASS' THEN NEW.ts ELSE last_pass_at END,
    last_ng_at   = CASE WHEN NEW.verdict = 'NG'   THEN NEW.ts ELSE last_ng_at   END
  WHERE id = 1;

  IF NEW.verdict = 'NG' THEN
    UPDATE public.defect_analytics
      SET ng_loadcell_count = ng_loadcell_count + 1
      WHERE id = 1;
  END IF;

  INSERT INTO public.production_logs (
    event_type, weight, defect_type, description
  ) VALUES (
    'loadcell_verdict',
    NEW.weight_g,
    CASE WHEN NEW.verdict = 'NG' THEN COALESCE(NEW.reason, 'loadcell_ng') ELSE NULL END,
    CASE
      WHEN NEW.verdict = 'PASS' THEN
        format('PASS / %s / %.2f g', COALESCE(NEW.product_class, '-'), NEW.weight_g)
      ELSE
        format('NG / %.2f g / %s', NEW.weight_g, COALESCE(NEW.reason, '-'))
    END
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS loadcell_verdicts_after_insert ON public.loadcell_verdicts;
CREATE TRIGGER loadcell_verdicts_after_insert
  AFTER INSERT ON public.loadcell_verdicts
  FOR EACH ROW EXECUTE FUNCTION public.on_loadcell_verdict_insert();

CREATE OR REPLACE FUNCTION public.cleanup_loadcell_samples(keep_hours integer DEFAULT 24)
RETURNS bigint LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  deleted bigint;
BEGIN
  WITH del AS (
    DELETE FROM public.loadcell_samples
    WHERE ts < now() - (keep_hours || ' hours')::interval
    RETURNING 1
  )
  SELECT count(*) INTO deleted FROM del;
  RETURN deleted;
END;
$$;

ALTER TABLE public.loadcell_live     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loadcell_samples  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loadcell_verdicts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loadcell_health   ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Anyone can view loadcell_live"     ON public.loadcell_live     FOR SELECT USING (true);
  CREATE POLICY "Anyone can update loadcell_live"   ON public.loadcell_live     FOR UPDATE USING (true);
  CREATE POLICY "Anyone can view loadcell_samples"  ON public.loadcell_samples  FOR SELECT USING (true);
  CREATE POLICY "Anyone can insert loadcell_samples" ON public.loadcell_samples FOR INSERT WITH CHECK (true);
  CREATE POLICY "Anyone can view loadcell_verdicts" ON public.loadcell_verdicts FOR SELECT USING (true);
  CREATE POLICY "Anyone can insert loadcell_verdicts" ON public.loadcell_verdicts FOR INSERT WITH CHECK (true);
  CREATE POLICY "Anyone can view loadcell_health"   ON public.loadcell_health   FOR SELECT USING (true);
  CREATE POLICY "Anyone can update loadcell_health" ON public.loadcell_health   FOR UPDATE USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER PUBLICATION supabase_realtime ADD TABLE public.loadcell_live;
ALTER PUBLICATION supabase_realtime ADD TABLE public.loadcell_health;
ALTER PUBLICATION supabase_realtime ADD TABLE public.loadcell_verdicts;