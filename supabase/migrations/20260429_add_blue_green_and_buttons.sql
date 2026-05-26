-- 디지털 트윈 프로젝트 (test1.gxw) 의 새 PLC 매핑 반영.
--
-- 이전 샘플: D20=양품, D21=불량, D22=누적
-- 진짜 프로젝트: D20=Blue 완제품, D21=Green 완제품, D22=Metal 불량
--
-- 추가:
--   factory_status.blue_qty   — D20 (Blue 조립 완제품)
--   factory_status.green_qty  — D21 (Green 조립 완제품)
--   io_status.x0_start_button — X0 (Start Button)
--   io_status.x1_stop_button  — X1 (Stop Button)
--
-- brige 의 push 매핑 변경:
--   factory_status.good_qty   ← D20 + D21 (Blue+Green 합산)
--   factory_status.defect_qty ← D22 (Metal 불량)
--   factory_status.blue_qty   ← D20
--   factory_status.green_qty  ← D21
--   io_status.x0_start_button ← X0
--   io_status.x1_stop_button  ← X1

ALTER TABLE public.factory_status
  ADD COLUMN IF NOT EXISTS blue_qty  INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS green_qty INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.io_status
  ADD COLUMN IF NOT EXISTS x0_start_button BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS x1_stop_button  BOOLEAN NOT NULL DEFAULT false;
