import { supabase } from '@/integrations/supabase/client';
import {
  normalizeProductLabels,
  type BridgeSettings,
  type BridgeSettingsForm,
  type ProductLabels,
} from '../domain/bridgeSettings';

export async function fetchBridgeSettings(): Promise<BridgeSettings | null> {
  const { data, error } = await (supabase as any)
    .from('bridge_settings')
    .select('*')
    .eq('id', 1)
    .single();

  if (error) throw error;
  return (data as BridgeSettings) ?? null;
}

export async function saveBridgeSettings(form: BridgeSettingsForm): Promise<void> {
  const { error } = await (supabase as any)
    .from('bridge_settings')
    .update({
      plc_ip: form.plc_ip.trim(),
      plc_port: form.plc_port,
      opcua_endpoint: form.opcua_endpoint.trim(),
      opcua_namespace: form.opcua_namespace.trim(),
      io_sync_interval: form.io_sync_interval,
      poll_interval: form.poll_interval,
      order_sync_interval: form.order_sync_interval,
      use_d110_process: form.use_d110_process,
      bridge_enabled: form.bridge_enabled,
    })
    .eq('id', 1);

  if (error) throw error;
}

export function subscribeBridgeSettings(onChange: () => void) {
  const channel = supabase
    .channel('bridge-settings-realtime')
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'bridge_settings', filter: 'id=eq.1' },
      onChange,
    )
    .subscribe();

  return () => supabase.removeChannel(channel);
}

export async function fetchProductLabels(): Promise<ProductLabels> {
  const { data } = await supabase
    .from('app_config')
    .select('blue_label, green_label')
    .eq('id', 1)
    .single();

  return {
    blueLabel: data?.blue_label ?? 'Blue',
    greenLabel: data?.green_label ?? 'Green',
  };
}

export async function saveProductLabels(labels: ProductLabels): Promise<ProductLabels> {
  const normalized = normalizeProductLabels(labels);
  const { error } = await supabase
    .from('app_config')
    .update({
      blue_label: normalized.blueLabel,
      green_label: normalized.greenLabel,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);

  if (error) throw error;
  return normalized;
}

export async function fetchBridgeHeartbeat(): Promise<number | null> {
  const { data } = await supabase
    .from('factory_status')
    .select('updated_at')
    .eq('id', 1)
    .single();

  return data?.updated_at ? new Date(data.updated_at).getTime() : null;
}

export function subscribeBridgeHeartbeat(onChange: (updatedAt: number) => void) {
  const channel = supabase
    .channel('bridge-online-detect')
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'factory_status', filter: 'id=eq.1' },
      payload => {
        const updatedAt = (payload.new as { updated_at?: string })?.updated_at;
        if (updatedAt) onChange(new Date(updatedAt).getTime());
      },
    )
    .subscribe();

  return () => supabase.removeChannel(channel);
}
