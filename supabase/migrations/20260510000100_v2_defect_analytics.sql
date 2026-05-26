-- ═══════════════════════════════════════════════════════════════════
-- 시나리오 v2.0 디지털 트윈용 불량 분석 테이블
--
-- 목적:
--   - 공정 단계별 불량 누적 카운터를 별도 테이블로 분리하여
--     "어느 단계에서 불량이 가장 자주 발생하는가?" 를 실시간 추적.
--   - production_logs (이벤트 단위) + defect_analytics (집계 단위) 의 조합으로
--     트렌드 차트 / 개선 제안 엔진의 입력으로 활용.
--   - 싱글턴(id=1) 행 하나에 누적 카운터를 보관하여 SELECT 한 번으로
--     대시보드 카드를 그릴 수 있게 함.
--
-- 사용:
--   - bridge 가 V1/V2/로드셀 NG 발생 시 해당 컬럼 +1
--   - UI 가 RESET 시 0 으로 일괄 초기화
--   - 누적 비율 = 각 컬럼 / 전체합
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.defect_analytics (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),

  -- ── 단계별 불량 누적 ──
  ng_v1_count integer NOT NULL DEFAULT 0,         -- Vision1 배치 불량 (M21)
  ng_v2_count integer NOT NULL DEFAULT 0,         -- Vision2 개별 불량 (X017)
  ng_loadcell_count integer NOT NULL DEFAULT 0,   -- 무게 미달/초과
  ng_robot1_count integer NOT NULL DEFAULT 0,     -- Robot1 배치 실패
  ng_robot2_count integer NOT NULL DEFAULT 0,     -- Robot2 제거 실패
  ng_robot3_count integer NOT NULL DEFAULT 0,     -- Robot3 적재 실패
  ng_other_count integer NOT NULL DEFAULT 0,      -- 기타 (긴급정지/수동 등)

  -- ── 유형별 불량 누적 (Vision2 세부 분류) ──
  defect_pin_bend integer NOT NULL DEFAULT 0,     -- 핀 벤딩
  defect_crack integer NOT NULL DEFAULT 0,        -- 크랙
  defect_foreign integer NOT NULL DEFAULT 0,      -- 이물질
  defect_dim integer NOT NULL DEFAULT 0,          -- 치수 편차
  defect_scratch integer NOT NULL DEFAULT 0,      -- 스크래치 (legacy 호환)
  defect_screw integer NOT NULL DEFAULT 0,        -- 나사풀림 (legacy 호환)

  -- ── 보충 루프 카운터 (트레이 재작업 횟수) ──
  supplement_runs integer NOT NULL DEFAULT 0,

  -- ── 윈도우 (최근 N건) ──
  window_size integer NOT NULL DEFAULT 50
    CHECK (window_size BETWEEN 10 AND 500),

  -- ── 메타 ──
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

INSERT INTO public.defect_analytics (id) VALUES (1)
  ON CONFLICT (id) DO NOTHING;

-- updated_at 자동 갱신
CREATE OR REPLACE FUNCTION public.set_defect_analytics_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS defect_analytics_set_updated_at ON public.defect_analytics;
CREATE TRIGGER defect_analytics_set_updated_at
  BEFORE UPDATE ON public.defect_analytics
  FOR EACH ROW
  EXECUTE FUNCTION public.set_defect_analytics_updated_at();

-- RLS
ALTER TABLE public.defect_analytics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view defect_analytics"
  ON public.defect_analytics FOR SELECT USING (true);
CREATE POLICY "Anyone can update defect_analytics"
  ON public.defect_analytics FOR UPDATE USING (true);

-- realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.defect_analytics;

-- ═══════════════════════════════════════════════════════════════════
-- production_logs 에 불량 단계 정보 보강 (선택적)
--   기존 process_step (1~7) 외에 어디서 발견되었는지 명시.
-- ═══════════════════════════════════════════════════════════════════
ALTER TABLE public.production_logs
  ADD COLUMN IF NOT EXISTS detect_stage text
    CHECK (detect_stage IS NULL OR detect_stage IN
      ('VISION1','VISION2','LOADCELL','ROBOT1','ROBOT2','ROBOT3','MANUAL','OTHER'));
