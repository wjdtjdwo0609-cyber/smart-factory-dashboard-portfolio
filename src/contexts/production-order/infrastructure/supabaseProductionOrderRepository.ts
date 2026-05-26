import { supabase } from '@/integrations/supabase/client';
import type {
  CreateProductionOrderCommand,
  ProductionOrder,
} from '../domain/order';
import type {
  ActiveProductionOrder,
  ProductionOrderAutoLinkPort,
  WaitingProductionOrder,
} from '../application/reconcileProductionOrders';
import type { ProductionCounterSnapshot } from '../domain/productionCounter';

export interface ActiveOrderQueueItem {
  id: string;
  product_type: string;
  target_qty: number;
  produced_qty: number;
  started_at: string | null;
  status: string;
}

export interface QueuedOrderItem {
  id: string;
  product_type: string;
  target_qty: number;
}

export interface ActiveOrderQueueSnapshot {
  active: ActiveOrderQueueItem | null;
  waiting: QueuedOrderItem[];
}

export interface ProductionOrderRepository {
  list(): Promise<ProductionOrder[]>;
  create(command: CreateProductionOrderCommand): Promise<void>;
  delete(orderId: string): Promise<void>;
  subscribe(onChange: () => void): () => void;
}

export const supabaseProductionOrderRepository: ProductionOrderRepository = {
  async list() {
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return ((data || []) as unknown) as ProductionOrder[];
  },

  async create(command) {
    const { error } = await supabase.from('orders').insert({
      product_type: command.product_type,
      target_qty: command.target_qty,
      status: '대기',
      system: command.system ?? 'A',
    });

    if (error) throw error;
  },

  async delete(orderId) {
    const { error } = await supabase.from('orders').delete().eq('id', orderId);
    if (error) throw error;
  },

  subscribe(onChange) {
    const channel = supabase
      .channel('orders-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, onChange)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  },
};

export const supabaseOrderAutoLinkPort: ProductionOrderAutoLinkPort = {
  async findActiveOrder() {
    const { data } = await supabase
      .from('orders')
      .select('id, target_qty, produced_qty, baseline_good, status')
      .eq('status', '생산중')
      .maybeSingle();

    return ((data || null) as unknown) as ActiveProductionOrder | null;
  },

  async completeOrder(orderId, producedQty, completedAt) {
    await supabase
      .from('orders')
      .update({
        produced_qty: producedQty,
        status: '완료',
        completed_at: completedAt,
      })
      .eq('id', orderId)
      .eq('status', '생산중');
  },

  async updateProducedQuantity(orderId, producedQty) {
    await supabase.from('orders').update({ produced_qty: producedQty }).eq('id', orderId);
  },

  async clearActiveOrder() {
    await supabase.from('factory_status').update({ active_order_id: null }).eq('id', 1);
  },

  async findNextWaitingOrder() {
    const { data } = await supabase
      .from('orders')
      .select('id, target_qty')
      .eq('status', '대기')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    return ((data || null) as unknown) as WaitingProductionOrder | null;
  },

  async startOrder(orderId, baseline: ProductionCounterSnapshot, startedAt) {
    const { error } = await supabase
      .from('orders')
      .update({
        status: '생산중',
        started_at: startedAt,
        baseline_good: baseline.good,
        baseline_defect: baseline.defect,
        produced_qty: 0,
      })
      .eq('id', orderId)
      .eq('status', '대기');

    return !error;
  },

  async setActiveOrder(orderId) {
    await supabase.from('factory_status').update({ active_order_id: orderId }).eq('id', 1);
  },

  async recordOrderEvent(orderId, eventType, description) {
    await supabase.from('production_logs').insert({
      order_id: orderId,
      event_type: eventType,
      description,
    });
  },
};

export async function fetchActiveOrderQueueSnapshot(): Promise<ActiveOrderQueueSnapshot> {
  const [{ data: active }, { data: waiting }] = await Promise.all([
    supabase
      .from('orders')
      .select('id, product_type, target_qty, produced_qty, started_at, status')
      .eq('status', '생산중')
      .order('started_at', { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('orders')
      .select('id, product_type, target_qty')
      .eq('status', '대기')
      .order('created_at', { ascending: true }),
  ]);

  return {
    active: ((active || null) as unknown) as ActiveOrderQueueItem | null,
    waiting: ((waiting || []) as unknown) as QueuedOrderItem[],
  };
}

export function subscribeFactoryStatusForOrderAutoLink(onChange: (good: number, defect: number) => void) {
  const channel = supabase
    .channel('order-auto-link')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'factory_status' },
      payload => {
        const row = (payload.new ?? payload.old) as { good_qty?: number; defect_qty?: number } | null;
        if (!row) return;
        onChange(row.good_qty ?? 0, row.defect_qty ?? 0);
      },
    )
    .subscribe();

  return () => supabase.removeChannel(channel);
}
