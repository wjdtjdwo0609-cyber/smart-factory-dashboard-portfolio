import { useEffect, useMemo, useState } from 'react';
import {
  buildDefectBreakdown,
  buildProductMix,
  buildProductionSeries,
  buildReportKpi,
  buildSystemOrderStats,
} from '../application/productionReport';
import { getReportStartDate, type Granularity, type RangeKey, type ReportLogRow, type ReportOrderRow } from '../domain/report';
import { fetchProductionReportRows } from '../infrastructure/supabaseProductionReportRepository';

export function useProductionReport(range: RangeKey, granularity: Granularity) {
  const [logs, setLogs] = useState<ReportLogRow[]>([]);
  const [orders, setOrders] = useState<ReportOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;

    const loadReport = async () => {
      setLoading(true);
      setError(null);

      try {
        const rows = await fetchProductionReportRows(getReportStartDate(range).toISOString());
        if (!alive) return;
        setLogs(rows.logs);
        setOrders(rows.orders);
      } catch (fetchError) {
        console.error('Error fetching production report:', fetchError);
        if (alive) setError('생산 리포트 데이터를 불러오지 못했습니다.');
      } finally {
        if (alive) setLoading(false);
      }
    };

    loadReport();

    return () => {
      alive = false;
    };
  }, [range]);

  const series = useMemo(() => buildProductionSeries(logs, granularity), [logs, granularity]);
  const kpi = useMemo(() => buildReportKpi(logs), [logs]);
  const defectBreakdown = useMemo(() => buildDefectBreakdown(logs), [logs]);
  const orderStats = useMemo(() => buildSystemOrderStats(orders), [orders]);
  const productMix = useMemo(() => buildProductMix(orders), [orders]);

  return {
    loading,
    error,
    series,
    kpi,
    defectBreakdown,
    orderStats,
    productMix,
  };
}
