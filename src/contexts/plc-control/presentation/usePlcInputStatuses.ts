import { useEffect, useState } from 'react';
import {
  EMPTY_PLC_INPUT_STATUS,
  type PlcInputStatusMap,
} from '../domain/plcInputStatus';
import {
  fetchPlcInputStatuses,
  subscribePlcInputStatuses,
} from '../infrastructure/supabasePlcCommandRepository';

export function usePlcInputStatuses() {
  const [statuses, setStatuses] = useState<PlcInputStatusMap>(EMPTY_PLC_INPUT_STATUS);

  useEffect(() => {
    let mounted = true;

    const loadStatuses = async () => {
      const current = await fetchPlcInputStatuses();
      if (mounted) setStatuses(current);
    };

    loadStatuses();
    const unsubscribe = subscribePlcInputStatuses(setStatuses);

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  return statuses;
}
