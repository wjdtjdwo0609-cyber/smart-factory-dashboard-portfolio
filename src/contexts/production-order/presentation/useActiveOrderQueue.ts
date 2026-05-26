import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchActiveOrderQueueSnapshot,
  supabaseProductionOrderRepository,
  type ActiveOrderQueueItem,
  type QueuedOrderItem,
} from '../infrastructure/supabaseProductionOrderRepository';

export function useActiveOrderQueue() {
  const [active, setActive] = useState<ActiveOrderQueueItem | null>(null);
  const [waiting, setWaiting] = useState<QueuedOrderItem[]>([]);

  const refresh = useCallback(async () => {
    const snapshot = await fetchActiveOrderQueueSnapshot();
    setActive(snapshot.active);
    setWaiting(snapshot.waiting);
  }, []);

  useEffect(() => {
    refresh();
    return supabaseProductionOrderRepository.subscribe(refresh);
  }, [refresh]);

  const next = waiting[0] ?? null;
  const waitCount = waiting.length;
  const progress = useMemo(() => {
    if (!active) return { target: 0, produced: 0, pct: 0, remaining: 0 };
    const target = active.target_qty ?? 0;
    const produced = active.produced_qty ?? 0;
    const pct = target > 0 ? Math.min(100, Math.round((produced / target) * 100)) : 0;
    const remaining = Math.max(0, target - produced);
    return { target, produced, pct, remaining };
  }, [active]);

  return {
    active,
    next,
    waitCount,
    progress,
  };
}
