
-- 푸시 알림 구독 저장 테이블
CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  label text DEFAULT '알림 구독',
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- VAPID 키 저장 테이블 (1행만 사용)
CREATE TABLE public.app_config (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  vapid_public_key text,
  vapid_private_key text,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

INSERT INTO public.app_config (id) VALUES (1);

-- RLS
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;

-- push_subscriptions: 누구나 구독/해지 가능
CREATE POLICY "Anyone can insert push subscription" ON public.push_subscriptions FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can view push subscriptions" ON public.push_subscriptions FOR SELECT USING (true);
CREATE POLICY "Anyone can delete push subscriptions" ON public.push_subscriptions FOR DELETE USING (true);

-- app_config: 공개 키는 누구나 읽기, 전체 쓰기는 서비스롤만
CREATE POLICY "Anyone can read app config" ON public.app_config FOR SELECT USING (true);
