-- ═══════════════════════════════════════════════════════════════════
-- LoadCell Digital Twin tables
--
-- 데이터 흐름:
--   HX711 → Arduino UNO Q → USB → loadcell GUI (Intel5) → ipc/*.json
--     → plc_bridge/loadcell_bridge.py → Supabase 의 다음 테이블들
--
--   loadcell_live      : 싱글턴 (id=1). 현재 무게, 판정, 연결/흐름 상태.
--                        대시보드 디지털 트윈 카드가 realtime 으로 본다.
--   loadcell_samples   : 시계열 (최근 N개). 무게 추이 차트용.
--   loadcell_verdicts  : 판정 이벤트 1건/row. PASS/NG 카운트와 트렌드 분석용.
--   loadcell_health    : 싱글턴 (id=1). 예지보존 시그널 (노이즈/드리프트/MTBF 등).
--
-- 호환:
--   - 각 판정마다 production_logs 에도 event_type='loadcell_verdict' 로 1행 기록
--     → 기존 DataQualityPage (불량률 추이, Pareto 등) 가 자동으로 집계함
--   - NG 판정 시 defect_analytics.ng_loadcell_count 도 +1 (기존 컬럼 재사용)
-- ═══════════════════════════════════════════════════════════════════

-- ── loadcell_live : 싱글턴 (현재 상태) ──────────────────────────────
CREATE TABLE IF NOT EXISTS public.loadcell_live (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),

  -- 현재 무게 / 판정
  weight_g double precision NOT NULL DEFAULT 0,
  verdict text NOT NULL DEFAULT 'IDLE'
    CHECK (verdict IN ('PASS', 'NG', 'UNCERTAIN', 'IDLE')),
  product_class text,                          -- '8pin' / '12pin' / null
  range_min_g double precision,                -- 매칭된 범위 (있을 때만)
  range_max_g double precision,
  range_nominal_g double precision,
  deviation_g double precision,                -- weight - nominal
  deviation_pct double precision,

  -- 연결 / 흐름
  connection text NOT NULL DEFAULT 'DISCONNECTED'
    CHECK (connection IN ('DISCONNECTED', 'CONNECTING', 'CONNECTED', 'ERROR')),
  health text NOT NULL DEFAULT 'DEAD'
    CHECK (health IN ('LIVE', 'STALE', 'DEAD')),
  adapter text,                                -- 'simulator' / 'serial(...)' / 'plc(...)'
  sample_hz_target double precision DEFAULT 10,
  last_sample_age_s double precision,

  -- 부팅/누적
  uptime_s double precision DEFAULT 0,
  total_samples bigint NOT NULL DEFAULT 0,
  total_failures bigint NOT NULL DEFAULT 0,
  consecutive_failures integer NOT NULL DEFAULT 0,
  reconnect_attempts integer NOT NULL DEFAULT 0,

  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
INSERT INTO public.loadcell_live (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ── loadcell_samples : 시계열 (트렌드 차트) ─────────────────────────
CREATE TABLE IF NOT EXISTS public.loadcell_samples (
  id bigserial PRIMARY KEY,
  ts timestamp with time zone NOT NULL DEFAULT now(),
  weight_g double precision NOT NULL,
  raw bigint,
  source text
);
CREATE INDEX IF NOT EXISTS loadcell_samples_ts_idx
  ON public.loadcell_samples (ts DESC);

-- ── loadcell_verdicts : 판정 이벤트 1건/row ────────────────────────
CREATE TABLE IF NOT EXISTS public.loadcell_verdicts (
  id bigserial PRIMARY KEY,
  ts timestamp with time zone NOT NULL DEFAULT now(),
  verdict text NOT NULL CHECK (verdict IN ('PASS', 'NG', 'UNCERTAIN')),
  weight_g double precision NOT NULL,
  product_class text,                          -- '8pin' / '12pin' / null (NG)
  range_nominal_g double precision,            -- 기준치 (있을 때)
  deviation_g double precision,
  deviation_pct double precision,
  reason text,
  confidence double precision DEFAULT 1.0
);
CREATE INDEX IF NOT EXISTS loadcell_verdicts_ts_idx
  ON public.loadcell_verdicts (ts DESC);
CREATE INDEX IF NOT EXISTS loadcell_verdicts_verdict_ts_idx
  ON public.loadcell_verdicts (verdict, ts DESC);

-- ── loadcell_health : 예지보존 시그널 (싱글턴) ──────────────────────
CREATE TABLE IF NOT EXISTS public.loadcell_health (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),

  -- 누적 카운트 (클래스별 PASS / NG)
  pass_8pin bigint NOT NULL DEFAULT 0,
  pass_12pin bigint NOT NULL DEFAULT 0,
  ng_total bigint NOT NULL DEFAULT 0,
  ng_outside_range bigint NOT NULL DEFAULT 0,   -- 어느 범위에도 안 맞음
  ng_low_confidence bigint NOT NULL DEFAULT 0,

  -- 셀/통신 헬스
  noise_std_g_recent double precision,          -- 최근 100샘플 std
  noise_std_g_baseline double precision,        -- 부팅 직후 baseline
  noise_drift_ratio double precision,           -- recent / baseline (>1.5 이상이면 경고)
  drop_events bigint NOT NULL DEFAULT 0,        -- 데이터 끊김 횟수
  reconnect_total bigint NOT NULL DEFAULT 0,
  last_reconnect_at timestamp with time zone,

  -- 운영 시계
  bridge_started_at timestamp with time zone DEFAULT now(),
  last_pass_at timestamp with time zone,
  last_ng_at timestamp with time zone,

  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
INSERT INTO public.loadcell_health (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ═══════════════════════════════════════════════════════════════════
-- 트리거: updated_at 자동 갱신
-- ═══════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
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

-- ═══════════════════════════════════════════════════════════════════
-- 트리거: 새 verdict 입력 시
--   1. loadcell_health 의 누적 카운트 갱신
--   2. NG 면 기존 defect_analytics.ng_loadcell_count 도 +1
--   3. production_logs 에 event_type='loadcell_verdict' 로 행 추가
--      → 기존 DataQualityPage 의 차트들이 자동 합산
-- ═══════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.on_loadcell_verdict_insert()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  -- 1) loadcell_health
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

  -- 2) defect_analytics (기존 NG 카운터 재사용)
  IF NEW.verdict = 'NG' THEN
    UPDATE public.defect_analytics
      SET ng_loadcell_count = ng_loadcell_count + 1
      WHERE id = 1;
  END IF;

  -- 3) production_logs (기존 DataQuality 와의 호환)
  --    NOTE: Postgres format() only supports %s/%I/%L (not C-style %.2f).
  --    Use string concat + round() instead.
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

DROP TRIGGER IF EXISTS loadcell_verdicts_after_insert ON public.loadcell_verdicts;
CREATE TRIGGER loadcell_verdicts_after_insert
  AFTER INSERT ON public.loadcell_verdicts
  FOR EACH ROW EXECUTE FUNCTION public.on_loadcell_verdict_insert();

-- ═══════════════════════════════════════════════════════════════════
-- 유지보수 함수: 오래된 샘플 자동 삭제 (24h 보존)
-- bridge 가 주기적으로 호출하거나 pg_cron 으로 스케줄
-- ═══════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.cleanup_loadcell_samples(keep_hours integer DEFAULT 24)
RETURNS bigint LANGUAGE plpgsql AS $$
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

-- ═══════════════════════════════════════════════════════════════════
-- RLS (기존 패턴 유지: 누구나 read/write — 익명 anon key 사용)
-- 운영 환경에서는 서비스롤만 쓰기 가능하도록 좁히는 게 좋음
-- ═══════════════════════════════════════════════════════════════════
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

-- Realtime publication (UI 가 라이브로 본다)
ALTER PUBLICATION supabase_realtime ADD TABLE public.loadcell_live;
ALTER PUBLICATION supabase_realtime ADD TABLE public.loadcell_health;
ALTER PUBLICATION supabase_realtime ADD TABLE public.loadcell_verdicts;
