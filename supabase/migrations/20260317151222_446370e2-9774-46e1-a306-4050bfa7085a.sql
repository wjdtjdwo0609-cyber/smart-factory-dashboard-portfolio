CREATE POLICY "Anyone can update push subscriptions"
ON public.push_subscriptions
FOR UPDATE
USING (true);