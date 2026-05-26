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
    UPDATE public.defect_analytics SET ng_loadcell_count = ng_loadcell_count + 1 WHERE id = 1;
  END IF;

  INSERT INTO public.production_logs (event_type, weight, defect_type, description)
  VALUES (
    'loadcell_verdict',
    NEW.weight_g,
    CASE WHEN NEW.verdict = 'NG' THEN COALESCE(NEW.reason, 'loadcell_ng') ELSE NULL END,
    CASE
      WHEN NEW.verdict = 'PASS' THEN
        'PASS / ' || COALESCE(NEW.product_class, '-') || ' / ' || round(NEW.weight_g::numeric, 2) || ' g'
      ELSE
        'NG / ' || round(NEW.weight_g::numeric, 2) || ' g / ' || COALESCE(NEW.reason, '-')
    END
  );

  RETURN NEW;
END;
$$;