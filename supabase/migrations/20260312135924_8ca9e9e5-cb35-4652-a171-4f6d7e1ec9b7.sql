
CREATE TABLE public.plc_mapping (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tag_name text NOT NULL UNIQUE,
  address text NOT NULL,
  description text DEFAULT '',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.plc_mapping ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view plc_mapping" ON public.plc_mapping FOR SELECT TO public USING (true);
CREATE POLICY "Anyone can insert plc_mapping" ON public.plc_mapping FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Anyone can update plc_mapping" ON public.plc_mapping FOR UPDATE TO public USING (true);
CREATE POLICY "Anyone can delete plc_mapping" ON public.plc_mapping FOR DELETE TO public USING (true);

CREATE TRIGGER update_plc_mapping_updated_at
  BEFORE UPDATE ON public.plc_mapping
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.plc_mapping (tag_name, address, description) VALUES
  ('CMD_START', 'M100', '생산 시작 명령'),
  ('CMD_STOP', 'M101', '생산 정지 명령'),
  ('STS_GOOD_QTY', 'D200', '정상품 수량'),
  ('STS_DEFECT_QTY', 'D202', '불량품 수량'),
  ('STS_WEIGHT', 'D210', '현재 무게'),
  ('STS_PROCESS', 'D220', '현재 공정');
