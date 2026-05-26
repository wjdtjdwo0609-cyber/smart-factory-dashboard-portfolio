import { useEffect, useMemo, useState } from 'react';
import {
  buildDailySummaries,
  summarizeProductionLogs,
} from '../application/qualityAnalytics';
import {
  getDateFromRange,
  type ProductionEventFilter,
  type ProductionLog,
  type ProductionLogDateRange,
} from '../domain/productionLog';
import { fetchProductionLogs } from '../infrastructure/supabaseProductionLogRepository';

export function useProductionLogs(filter: ProductionEventFilter, dateRange: ProductionLogDateRange) {
  const [logs, setLogs] = useState<ProductionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;

    const loadLogs = async () => {
      setLoading(true);
      setError(null);

      try {
        const rows = await fetchProductionLogs({
          dateFrom: getDateFromRange(dateRange),
          filter,
          ascending: false,
          limit: 500,
        });
        if (alive) setLogs(rows);
      } catch (fetchError) {
        console.error('Error fetching logs:', fetchError);
        if (alive) setError('생산 로그를 불러오지 못했습니다.');
      } finally {
        if (alive) setLoading(false);
      }
    };

    loadLogs();

    return () => {
      alive = false;
    };
  }, [filter, dateRange]);

  return {
    logs,
    loading,
    error,
    summary: useMemo(() => buildDailySummaries(logs), [logs]),
    totals: useMemo(() => summarizeProductionLogs(logs), [logs]),
  };
}
