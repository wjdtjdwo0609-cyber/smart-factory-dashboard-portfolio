import { useEffect, useMemo, useState } from 'react';
import { computeFactoryTotals, type IoRow } from '../domain/factoryStatus';
import { fetchIoStatus, subscribeIoStatus } from '../infrastructure/supabaseFactoryStatusRepository';

export function useIoStatus() {
  const [io, setIo] = useState<IoRow | null>(null);

  useEffect(() => {
    let alive = true;

    const loadIo = async () => {
      const row = await fetchIoStatus();
      if (alive && row) setIo(row);
    };

    loadIo();
    const unsubscribe = subscribeIoStatus(setIo);

    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const total = useMemo(() => computeFactoryTotals(io), [io]);

  return { io, total };
}
