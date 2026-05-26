-- 브릿지 설정 테이블 (id=1 싱글턴)
--
-- 목적:
--   plc_bridge/config.py 에 박혀있던 PLC IP/포트, OPC UA 엔드포인트,
--   폴링 주기 등을 DB로 옮겨서 웹 UI(설정 페이지)에서 직접 수정 가능하게 함.
--
-- 동작:
--   1) 브릿지 시작 시 이 테이블에서 값 로드. 행이 없거나 읽기 실패 시 config.py 의
--      기본값으로 폴백.
--   2) 메인 루프에서 매 폴링마다 다시 읽어 변경 사항을 감지.
--      - 주기 값(*_interval) → 즉시 적용
--      - PLC IP/PORT, OPC UA 엔드포인트 → 재연결 트리거
--      - bridge_enabled=false → 루프 일시정지
--
-- 규칙:
--   * id=1 싱글턴. INSERT 추가 금지 (UPDATE 만 허용).
--   * 모든 컬럼 NOT NULL + DEFAULT → 신규 컬럼 추가 시에도 기존 행 안전.

CREATE TABLE public.bridge_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),

  -- ── PLC 접속 (MC Protocol) ──
  plc_ip text NOT NULL DEFAULT '192.168.1.10',
  plc_port integer NOT NULL DEFAULT 5000
    CHECK (plc_port BETWEEN 1 AND 65535),

  -- ── OPC UA 서버 (Factory I/O 연동) ──
  opcua_endpoint text NOT NULL
    DEFAULT 'opc.tcp://0.0.0.0:4840/smartfactory/server/',
  opcua_namespace text NOT NULL
    DEFAULT 'http://smartfactory.local/plc',

  -- ── 동기화 주기 (초) ──
  io_sync_interval numeric NOT NULL DEFAULT 0.02
    CHECK (io_sync_interval >= 0.01 AND io_sync_interval <= 5),
  poll_interval numeric NOT NULL DEFAULT 1.0
    CHECK (poll_interval >= 0.5 AND poll_interval <= 60),
  order_sync_interval numeric NOT NULL DEFAULT 5.0
    CHECK (order_sync_interval >= 1 AND order_sync_interval <= 300),

  -- ── 동작 모드 ──
  use_d110_process boolean NOT NULL DEFAULT false,
  bridge_enabled boolean NOT NULL DEFAULT true,

  -- ── 메타 ──
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 단일 행 시드
INSERT INTO public.bridge_settings (id) VALUES (1);

-- updated_at 자동 갱신 트리거
CREATE OR REPLACE FUNCTION public.set_bridge_settings_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER bridge_settings_set_updated_at
  BEFORE UPDATE ON public.bridge_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_bridge_settings_updated_at();

-- RLS
ALTER TABLE public.bridge_settings ENABLE ROW LEVEL SECURITY;

-- 정책: 다른 테이블과 동일하게 누구나 읽기/수정 가능.
-- ⚠️ 운영 시 PLC IP 등이 노출되면 보안 이슈가 될 수 있으므로
--    인증 도입 후 정책을 강화하는 것을 권장.
CREATE POLICY "Anyone can view bridge_settings"
  ON public.bridge_settings FOR SELECT USING (true);
CREATE POLICY "Anyone can update bridge_settings"
  ON public.bridge_settings FOR UPDATE USING (true);

-- 실시간 (UI 가 다른 탭에서 수정한 결과를 즉시 반영하도록)
ALTER PUBLICATION supabase_realtime ADD TABLE public.bridge_settings;
