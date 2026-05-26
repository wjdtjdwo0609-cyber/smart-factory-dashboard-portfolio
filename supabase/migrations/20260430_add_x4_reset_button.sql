-- 웹 → PLC 명령 채널 확장 (Reset 버튼 추가)
--
-- 기존 io_status.x0_start_button, x1_stop_button 와 같은 패턴.
-- frontend 가 true 로 set 하면 brige 가 OPC.X04 를 ON 으로 쓰고,
-- false 로 set 하면 OFF 로 쓴다.

ALTER TABLE public.io_status
  ADD COLUMN IF NOT EXISTS x4_reset_button BOOLEAN NOT NULL DEFAULT false;
