import { useEffect, useMemo, useState } from 'react';
import {
  calculateActiveOrderPercent,
  computeFactoryTotals,
  type ActiveOrder,
  type DefectRow,
  type IoRow,
} from '../domain/factoryStatus';
import {
  fetchActiveOrder,
  fetchFactoryDashboardSnapshot,
  subscribeFactoryDashboard,
} from '../infrastructure/supabaseFactoryStatusRepository';

export function useFactoryDashboard() {
  const [io, setIo] = useState<IoRow | null>(null);
  const [defects, setDefects] = useState<DefectRow | null>(null);
  const [activeOrder, setActiveOrder] = useState<ActiveOrder | null>(null);

  useEffect(() => {
    let alive = true;

    const loadSnapshot = async () => {
      const snapshot = await fetchFactoryDashboardSnapshot();
      if (!alive) return;
      setIo(snapshot.io);
      setDefects(snapshot.defects);
      setActiveOrder(snapshot.activeOrder);
    };

    const reloadActiveOrder = async () => {
      const order = await fetchActiveOrder();
      if (alive) setActiveOrder(order);
    };

    loadSnapshot();
    const unsubscribe = subscribeFactoryDashboard({
      io: setIo,
      defects: setDefects,
      activeOrderChanged: reloadActiveOrder,
    });

    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const summary = useMemo(() => computeFactoryTotals(io), [io]);
  const orderPct = useMemo(() => calculateActiveOrderPercent(activeOrder), [activeOrder]);

  return {
    io,
    defects,
    activeOrder,
    summary,
    orderPct,
  };
}
