-- ═══════════════════════════════════════════════════════════════════
-- 시나리오 v2.0 (Process Flow Enhanced) 대응 io_status 확장
--
-- 목적:
--   - 기존 io_status (id=1 싱글턴)에 v2.0 시나리오의 모든 X/Y/M/D 변수를 추가
--   - 디지털 트윈 시각화에 필요한 current_step / branch_route / unit_price 도 보관
--   - 기존 컬럼은 그대로 유지하여 데이터/코드 호환성 보장
--
-- 매핑 가이드:
--   기존 c1_good_count  ←  C10 (Cnt_OK)
--   기존 c2_defect_count ← C11 (Cnt_NG)
--   기존 m101_good       ← M300 보조 (SCADA 정상 표시 펄스)
--   기존 m102_defect     ← M301 보조 (SCADA 불량 표시 펄스)
--   기존 y030~y035       ← 컨베이어 1~6 (출력1~6)
--   기존 y040~y042       ← 로봇1~3 (출력12~14)
--   기존 y020_supply_cylinder ← 공급실린더 전진 (출력7)
--   v2.0 신규 컬럼은 모두 nullable이 아닌 NOT NULL DEFAULT 로 추가
--   → 기존 행이 NULL 로 깨지지 않도록 함.
-- ═══════════════════════════════════════════════════════════════════

ALTER TABLE public.io_status

  -- ── X 입력 (v2.0 신규: 도착/실린더/스토퍼/서브모터/공정진입/로봇완료/비전/로드셀) ──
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

  -- ── Y 출력 (v2.0 신규: 실린더 후진/스토퍼/서브모터/마스터 정회전) ──
  ADD COLUMN IF NOT EXISTS y_cyl_rev boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS y_stopper_up boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS y_stopper_down boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS y_submotor boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS y_master_conv_fwd boolean NOT NULL DEFAULT false,

  -- ── M 메모리 (자기유지/플래그) ──
  ADD COLUMN IF NOT EXISTS m0_system_run boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS m20_v1_ok boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS m21_v1_ng boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS m100_route_ok boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS m200_route_ng boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS m300_scada_ok boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS m301_scada_ng boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS m400_step_ng integer NOT NULL DEFAULT 0
    CHECK (m400_step_ng BETWEEN 0 AND 9),
  ADD COLUMN IF NOT EXISTS m410_supplement boolean NOT NULL DEFAULT false,

  -- ── D 데이터 (PLC 실제 메모리 맵 - IO_LIST_v2 기준) ──
  ADD COLUMN IF NOT EXISTS d100_target_qty integer NOT NULL DEFAULT 0,         -- Cnt_Target
  ADD COLUMN IF NOT EXISTS d101_current_qty integer NOT NULL DEFAULT 0,        -- Cnt_Current (잔량)
  ADD COLUMN IF NOT EXISTS d102_ok_total integer NOT NULL DEFAULT 0,           -- Cnt_OK 누적
  ADD COLUMN IF NOT EXISTS d103_ng_total integer NOT NULL DEFAULT 0,           -- Cnt_NG 누적
  ADD COLUMN IF NOT EXISTS d104_cycle_ms integer NOT NULL DEFAULT 0,           -- 직전 사이클 시간(ms)
  ADD COLUMN IF NOT EXISTS d110_product_id integer NOT NULL DEFAULT 0,         -- 시리얼 번호
  ADD COLUMN IF NOT EXISTS d112_product_type integer NOT NULL DEFAULT 0,       -- 4핀=1, 6핀=2 등
  ADD COLUMN IF NOT EXISTS d114_socket_count integer NOT NULL DEFAULT 0,       -- 소켓 개수
  ADD COLUMN IF NOT EXISTS d116_unit_price integer NOT NULL DEFAULT 0,         -- 단가(원)
  ADD COLUMN IF NOT EXISTS d118_total_price integer NOT NULL DEFAULT 0,        -- 누적 매출
  ADD COLUMN IF NOT EXISTS d300_defect_type integer NOT NULL DEFAULT 0
    CHECK (d300_defect_type BETWEEN 0 AND 9),                                  -- 1=핀벤딩,2=크랙,3=이물질
  ADD COLUMN IF NOT EXISTS d400_bad_idx integer NOT NULL DEFAULT 0,            -- V2 불량 좌표
  ADD COLUMN IF NOT EXISTS d502_weight_g numeric NOT NULL DEFAULT 0,           -- 환산 무게
  ADD COLUMN IF NOT EXISTS d504_weight_expected numeric NOT NULL DEFAULT 0,    -- 예상 무게
  ADD COLUMN IF NOT EXISTS d506_weight_tolerance numeric NOT NULL DEFAULT 0,   -- 허용 오차
  ADD COLUMN IF NOT EXISTS d610_elev_pos integer NOT NULL DEFAULT 0,           -- 엘리베이터 현재 단

  -- ── v2.0 공정 트래킹 (디지털 트윈 표시용) ──
  ADD COLUMN IF NOT EXISTS current_step integer NOT NULL DEFAULT 0
    CHECK (current_step BETWEEN 0 AND 6),
  ADD COLUMN IF NOT EXISTS branch_route text NOT NULL DEFAULT 'NONE'
    CHECK (branch_route IN ('NONE','OK','NG')),
  ADD COLUMN IF NOT EXISTS unit_price numeric NOT NULL DEFAULT 0;

-- realtime 은 기존 io_status 가 이미 게시 중이므로 추가 작업 불필요.
