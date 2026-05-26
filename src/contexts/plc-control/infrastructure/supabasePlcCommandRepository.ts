import { supabase } from '@/integrations/supabase/client';
import type { PlcButtonColumn } from '../domain/plcButton';
import {
  pickPlcInputStatuses,
  type PlcInputStatusMap,
} from '../domain/plcInputStatus';

export async function setPlcMomentaryButton(column: PlcButtonColumn, value: boolean): Promise<void> {
  const { error } = await supabase
    .from('io_status')
    .update({ [column]: value })
    .eq('id', 1);

  if (error) throw error;
}

export async function fetchPlcInputStatuses(): Promise<PlcInputStatusMap> {
  const { data } = await supabase
    .from('io_status')
    .select('x0_status, x1_status, x4_status')
    .eq('id', 1)
    .single();

  return pickPlcInputStatuses((data as Record<string, unknown>) ?? {});
}

export function subscribePlcInputStatuses(onChange: (status: PlcInputStatusMap) => void) {
  const channel = supabase
    .channel('io_status_x_leds')
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'io_status', filter: 'id=eq.1' },
      payload => onChange(pickPlcInputStatuses(payload.new as Record<string, unknown>)),
    )
    .subscribe();

  return () => supabase.removeChannel(channel);
}
