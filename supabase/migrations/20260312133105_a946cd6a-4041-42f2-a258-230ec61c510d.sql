-- Create orders table
CREATE TABLE public.orders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  product_type TEXT NOT NULL,
  target_qty INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT '대기',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view orders" ON public.orders FOR SELECT USING (true);
CREATE POLICY "Anyone can create orders" ON public.orders FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can update orders" ON public.orders FOR UPDATE USING (true);

ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;

-- Create factory_status table
CREATE TABLE public.factory_status (
  id INTEGER PRIMARY KEY,
  current_process TEXT NOT NULL DEFAULT '대기',
  good_qty INTEGER NOT NULL DEFAULT 0,
  defect_qty INTEGER NOT NULL DEFAULT 0,
  current_weight NUMERIC(10,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.factory_status ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view factory status" ON public.factory_status FOR SELECT USING (true);
CREATE POLICY "Anyone can update factory status" ON public.factory_status FOR UPDATE USING (true);

ALTER PUBLICATION supabase_realtime ADD TABLE public.factory_status;

INSERT INTO public.factory_status (id, current_process, good_qty, defect_qty, current_weight)
VALUES (1, '대기', 0, 0, 0);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_factory_status_updated_at BEFORE UPDATE ON public.factory_status FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();