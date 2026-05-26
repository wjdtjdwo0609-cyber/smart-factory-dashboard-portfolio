export type Granularity = 'day' | 'week' | 'month';
export type RangeKey = '7d' | '30d' | '90d';

export interface ReportLogRow {
  id: string;
  order_id: string | null;
  event_type: string;
  defect_type: string | null;
  weight: number | null;
  created_at: string;
}

export interface ReportOrderRow {
  id: string;
  product_type: string;
  target_qty: number;
  status: string;
  system: string;
  created_at: string;
}

export interface ProductionSeriesPoint {
  key: string;
  ts: number;
  good: number;
  defect: number;
  total: number;
  rate: number;
}

export interface ReportKpi {
  good: number;
  defect: number;
  total: number;
  rate: number;
  avgWeight: number;
}

export interface SystemOrderStats {
  total: number;
  qty: number;
  done: number;
  doing: number;
  wait: number;
}

export const RANGE_DAYS: Record<RangeKey, number> = { '7d': 7, '30d': 30, '90d': 90 };

export function getReportStartDate(range: RangeKey): Date {
  const since = new Date();
  since.setDate(since.getDate() - RANGE_DAYS[range]);
  since.setHours(0, 0, 0, 0);
  return since;
}
