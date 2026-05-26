-- 시스템 B용 실시간 I/O 테이블 (JSONB 단일 컬럼으로 유연하게)
CREATE TABLE public.io_status_b (
  id integer PRIMARY KEY DEFAULT 1,
  raw_io jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT io_status_b_singleton CHECK (id = 1)
);

-- 초기 행 1개 시드
INSERT INTO public.io_status_b (id, raw_io) VALUES (1, '{}'::jsonb);

-- RLS 활성화
ALTER TABLE public.io_status_b ENABLE ROW LEVEL SECURITY;

-- 공개 접근 정책 (기존 io_status와 동일 패턴)
CREATE POLICY "Anyone can view io_status_b"
  ON public.io_status_b FOR SELECT
  USING (true);

CREATE POLICY "Anyone can update io_status_b"
  ON public.io_status_b FOR UPDATE
  USING (true);

-- updated_at 자동 갱신 트리거
CREATE TRIGGER update_io_status_b_updated_at
  BEFORE UPDATE ON public.io_status_b
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- 실시간 구독 활성화
ALTER PUBLICATION supabase_realtime ADD TABLE public.io_status_b;
ALTER TABLE public.io_status_b REPLICA IDENTITY FULL;