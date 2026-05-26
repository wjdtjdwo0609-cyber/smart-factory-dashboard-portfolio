-- PLC MC Protocol 포트 기본값을 1025 로 변경
--
-- 현장 PLC(이더넷 + MC Protocol) 가 포트 1025 로 운용되므로
--   1) 신규 환경의 컬럼 DEFAULT 를 1025 로
--   2) 기존 싱글턴 행(id=1)이 아직 옛 기본값(5000)이면 1025 로 갱신
--      (사용자가 의도적으로 다른 포트로 바꿔둔 경우는 건드리지 않음)

ALTER TABLE public.bridge_settings
  ALTER COLUMN plc_port SET DEFAULT 1025;

UPDATE public.bridge_settings
  SET plc_port = 1025
  WHERE id = 1 AND plc_port = 5000;
