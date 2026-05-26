import { useEffect, useMemo, useState } from 'react';
import { buildQualityAnalytics } from '../application/qualityAnalytics';
import { getDateFromRange, type DateRange, type ProductionLog } from '../domain/productionLog';
import { fetchProductionLogs } from '../infrastructure/supabaseProductionLogRepository';

export type { DateRange } from '../domain/productionLog';
export type {
  DailyDefectRate,
  DefectTypeBreakdown,
  HourlyDefect,
  KpiSummary,
  ParetoItem,
  ProcessStepDefect,
  WeightSpcData,
} from '../application/qualityAnalytics';

export function useDataQuality(dateRange: DateRange) {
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
          ascending: true,
          limit: 10000,
        });
        if (alive) setLogs(rows);
      } catch (fetchError) {
        console.error('Error fetching production logs:', fetchError);
        if (alive) setError('데이터를 불러오는 데 실패했습니다.');
      } finally {
        if (alive) setLoading(false);
      }
    };

    loadLogs();

    return () => {
      alive = false;
    };
  }, [dateRange]);

  const analytics = useMemo(() => buildQualityAnalytics(logs), [logs]);

  return {
    loading,
    error,
    ...analytics,
  };
}
