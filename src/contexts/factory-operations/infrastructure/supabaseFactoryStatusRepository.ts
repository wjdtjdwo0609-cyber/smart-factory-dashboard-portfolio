import { supabase } from '@/integrations/supabase/client';
import {
  isValidRobotPoseFor,
  type ActiveOrder,
  type DefectRow,
  type IoRow,
} from '../domain/factoryStatus';

export interface FactoryDashboardSnapshot {
  io: IoRow | null;
  defects: DefectRow | null;
  activeOrder: ActiveOrder | null;
}

export async function fetchIoStatus(): Promise<IoRow | null> {
  const { data } = await supabase.from('io_status').select('*').eq('id', 1).single();
  return (data as IoRow) ?? null;
}

export async function fetchActiveOrder(): Promise<ActiveOrder | null> {
  const { data } = await supabase
    .from('orders')
    .select('id, product_type, target_qty, produced_qty')
    .eq('status', '생산중')
    .maybeSingle();

  return ((data || null) as unknown) as ActiveOrder | null;
}

export async function fetchFactoryDashboardSnapshot(): Promise<FactoryDashboardSnapshot> {
  const [ioRes, defectsRes, activeOrder] = await Promise.all([
    supabase.from('io_status').select('*').eq('id', 1).single(),
    (supabase as any).from('defect_analytics').select('*').eq('id', 1).maybeSingle(),
    fetchActiveOrder(),
  ]);

  return {
    io: (ioRes.data as IoRow) ?? null,
    defects: ((defectsRes.data || null) as unknown) as DefectRow | null,
    activeOrder,
  };
}

export function subscribeIoStatus(onChange: (row: IoRow) => void) {
  const channel = supabase
    .channel('io-status-twin')
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'io_status', filter: 'id=eq.1' },
      payload => onChange(payload.new as IoRow),
    )
    .subscribe();

  return () => supabase.removeChannel(channel);
}

export function subscribeFactoryDashboard(onChange: Partial<{
  io: (row: IoRow) => void;
  defects: (row: DefectRow) => void;
  activeOrderChanged: () => void;
}>) {
  const channel = supabase
    .channel('dashboard-realtime')
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'io_status', filter: 'id=eq.1' },
      payload => onChange.io?.(payload.new as IoRow),
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'defect_analytics' as any, filter: 'id=eq.1' },
      payload => onChange.defects?.(payload.new as DefectRow),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'orders' },
      () => onChange.activeOrderChanged?.(),
    )
    .subscribe();

  return () => supabase.removeChannel(channel);
}

export function subscribeRobotPose(robotId: number, onPose: (joints: number[]) => void) {
  const channel = supabase.channel(`factory-robot-${robotId}`);

  channel.on('broadcast', { event: 'robot_pose' }, message => {
    const payload = (message as { payload?: { id?: number; joints?: number[] } }).payload;
    if (!isValidRobotPoseFor(robotId, payload)) return;
    onPose(payload.joints.map(Number));
  });

  channel.subscribe();
  return () => supabase.removeChannel(channel);
}
