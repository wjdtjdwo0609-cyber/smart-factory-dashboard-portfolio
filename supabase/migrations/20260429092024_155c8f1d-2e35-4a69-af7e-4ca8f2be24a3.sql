-- orders 확장
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS produced_qty integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS started_at timestamptz,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS baseline_good integer,
  ADD COLUMN IF NOT EXISTS baseline_defect integer;

-- 동일 시스템에서 '생산중' 주문은 동시에 1개만 존재
CREATE UNIQUE INDEX IF NOT EXISTS uniq_orders_active_per_system
  ON public.orders (system)
  WHERE status = '생산중';

CREATE INDEX IF NOT EXISTS idx_orders_status_system
  ON public.orders (system, status, created_at DESC);

-- factory_status (시스템 A) 활성 주문 연결
ALTER TABLE public.factory_status
  ADD COLUMN IF NOT EXISTS active_order_id uuid;

-- io_status_b (시스템 B) 활성 주문 연결
ALTER TABLE public.io_status_b
  ADD COLUMN IF NOT EXISTS active_order_id uuid;
