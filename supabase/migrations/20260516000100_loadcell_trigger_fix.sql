-- ═══════════════════════════════════════════════════════════════════
-- Hotfix: on_loadcell_verdict_insert() 의 format() %.2f 버그 수정
--
-- Postgres 의 format() 은 C 스타일 %.2f 를 모름 (%s/%I/%L 만 지원).
-- → verdict INSERT 시 AFTER 트리거가 에러나서 판정이 하나도 안 들어감
--   (unrecognized format() type specifier ".").
-- 문자열 concat + round() 로 교체. CREATE OR REPLACE 라 데이터는 안 건드림.
-- ═══════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.on_loadcell_verdict_insert()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  -- 1) loadcell_health 누적 카운트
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

  -- 2) defect_analytics 기존 NG 카운터 재사용
  IF NEW.verdict = 'NG' THEN
    UPDATE public.defect_analytics
      SET ng_loadcell_count = ng_loadcell_count + 1
      WHERE id = 1;
  END IF;

  -- 3) production_logs 호환 (format() %.2f 제거 → concat + round)
  INSERT INTO public.production_logs (
    event_type, weight, defect_type, description
  ) VALUES (
    'loadcell_verdict',
    NEW.weight_g,
    CASE WHEN NEW.verdict = 'NG' THEN COALESCE(NEW.reason, 'loadcell_ng') ELSE NULL END,
    CASE
      WHEN NEW.verdict = 'PASS' THEN
        'PASS / ' || COALESCE(NEW.product_class, '-') || ' / '
          || round(NEW.weight_g::numeric, 2) || ' g'
      ELSE
        'NG / ' || round(NEW.weight_g::numeric, 2) || ' g / '
          || COALESCE(NEW.reason, '-')
    END
  );

  RETURN NEW;
END;
$$;
