
-- I/O 상태 테이블 (Python 브릿지가 실시간 업데이트)
CREATE TABLE public.io_status (
  id integer PRIMARY KEY DEFAULT 1,
  -- 입력 (X)
  x010_emergency boolean NOT NULL DEFAULT false,
  x020_supply_sensor boolean NOT NULL DEFAULT false,
  x021_vision_sensor boolean NOT NULL DEFAULT false,
  -- 출력 (Y)
  y020_supply_cylinder boolean NOT NULL DEFAULT false,
  y025_buzzer boolean NOT NULL DEFAULT false,
  y030_conv1 boolean NOT NULL DEFAULT false,
  y031_conv2 boolean NOT NULL DEFAULT false,
  y032_conv3 boolean NOT NULL DEFAULT false,
  y033_conv4 boolean NOT NULL DEFAULT false,
  y034_conv5 boolean NOT NULL DEFAULT false,
  y035_conv6 boolean NOT NULL DEFAULT false,
  y040_robot1 boolean NOT NULL DEFAULT false,
  y041_robot2 boolean NOT NULL DEFAULT false,
  y042_robot3 boolean NOT NULL DEFAULT false,
  y050_elevator boolean NOT NULL DEFAULT false,
  -- 내부 메모리 (M)
  m10_system_start boolean NOT NULL DEFAULT false,
  m101_good boolean NOT NULL DEFAULT false,
  m102_defect boolean NOT NULL DEFAULT false,
  m500_hmi_alarm boolean NOT NULL DEFAULT false,
  -- 데이터 레지스터
  d200_weight numeric NOT NULL DEFAULT 0,
  -- 카운터
  c1_good_count integer NOT NULL DEFAULT 0,
  c2_defect_count integer NOT NULL DEFAULT 0,
  -- 불량 상세
  defect_screw_count integer NOT NULL DEFAULT 0,
  defect_scratch_count integer NOT NULL DEFAULT 0,
  -- 타임스탬프
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 기본 데이터 삽입
INSERT INTO public.io_status (id) VALUES (1);

-- 생산 이력 로그 테이블
CREATE TABLE public.production_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  process_step integer,
  description text,
  defect_type text,
  weight numeric,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 인덱스
CREATE INDEX idx_production_logs_created_at ON public.production_logs(created_at DESC);
CREATE INDEX idx_production_logs_event_type ON public.production_logs(event_type);
CREATE INDEX idx_production_logs_order_id ON public.production_logs(order_id);

-- RLS 활성화
ALTER TABLE public.io_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_logs ENABLE ROW LEVEL SECURITY;

-- io_status 정책
CREATE POLICY "Anyone can view io_status" ON public.io_status FOR SELECT USING (true);
CREATE POLICY "Anyone can update io_status" ON public.io_status FOR UPDATE USING (true);

-- production_logs 정책
CREATE POLICY "Anyone can view production_logs" ON public.production_logs FOR SELECT USING (true);
CREATE POLICY "Anyone can insert production_logs" ON public.production_logs FOR INSERT WITH CHECK (true);

-- 실시간 활성화
ALTER PUBLICATION supabase_realtime ADD TABLE public.io_status;
ALTER PUBLICATION supabase_realtime ADD TABLE public.production_logs;
