ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS system text NOT NULL DEFAULT 'A';

CREATE INDEX IF NOT EXISTS idx_orders_system ON public.orders(system);