import { supabase } from '@/integrations/supabase/client';
import type { PushSubscriptionRecord } from '../domain/pushNotification';

export async function sendPushNotification(title: string, body: string, data?: Record<string, unknown>) {
  const response = await supabase.functions.invoke('send-push-notification', {
    body: { title, body, data: data ?? {} },
  });

  if (response.error) throw response.error;
}

export async function savePushSubscription(record: PushSubscriptionRecord) {
  const { error } = await supabase
    .from('push_subscriptions')
    .upsert(record, { onConflict: 'endpoint' });

  if (error) throw error;
}

export async function deletePushSubscription(endpoint: string) {
  const { error } = await supabase
    .from('push_subscriptions')
    .delete()
    .eq('endpoint', endpoint);

  if (error) throw error;
}

export async function fetchFactoryPushState() {
  const { data } = await supabase.from('factory_status').select('*').eq('id', 1).single();
  return data as any;
}

export async function fetchIoPushState() {
  const { data } = await supabase.from('io_status').select('*').eq('id', 1).single();
  return data as any;
}

export function subscribePushTriggerRows(onFactoryStatus: (row: any) => void, onIoStatus: (row: any) => void) {
  const channel = supabase
    .channel('push-trigger-line')
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'factory_status', filter: 'id=eq.1' },
      payload => onFactoryStatus(payload.new),
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'io_status', filter: 'id=eq.1' },
      payload => onIoStatus(payload.new),
    )
    .subscribe();

  return () => supabase.removeChannel(channel);
}
