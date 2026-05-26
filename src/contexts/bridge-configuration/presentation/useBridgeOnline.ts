import { useEffect, useState } from 'react';
import { BRIDGE_TIMEOUT_MS } from '../domain/bridgeSettings';
import {
  fetchBridgeHeartbeat,
  subscribeBridgeHeartbeat,
} from '../infrastructure/supabaseBridgeSettingsRepository';

export function useBridgeOnline(): boolean {
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    let alive = true;

    const loadHeartbeat = async () => {
      const heartbeat = await fetchBridgeHeartbeat();
      if (alive) setLastUpdate(heartbeat);
    };

    loadHeartbeat();
    const unsubscribe = subscribeBridgeHeartbeat(setLastUpdate);

    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  if (lastUpdate === null) return false;
  return now - lastUpdate <= BRIDGE_TIMEOUT_MS;
}
