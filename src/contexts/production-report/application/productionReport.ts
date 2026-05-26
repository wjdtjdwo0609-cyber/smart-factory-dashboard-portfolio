import type {
  Granularity,
  ProductionSeriesPoint,
  ReportKpi,
  ReportLogRow,
  ReportOrderRow,
  SystemOrderStats,
} from '../domain/report';

export function startOfBucket(date: Date, granularity: Granularity): Date {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);

  if (granularity === 'week') {
    const day = value.getDay();
    const diff = (day + 6) % 7;
    value.setDate(value.getDate() - diff);
  } else if (granularity === 'month') {
    value.setDate(1);
  }

  return value;
}

export function formatBucket(date: Date, granularity: Granularity): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  if (granularity === 'month') return `${date.getFullYear()}-${month}`;
  return `${month}-${day}`;
}

export function buildProductionSeries(logs: ReportLogRow[], granularity: Granularity): ProductionSeriesPoint[] {
  const map = new Map<string, { key: string; ts: number; good: number; defect: number }>();

  logs.forEach(log => {
    const bucket = startOfBucket(new Date(log.created_at), granularity);
    const key = formatBucket(bucket, granularity);
    if (!map.has(key)) map.set(key, { key, ts: bucket.getTime(), good: 0, defect: 0 });

    const row = map.get(key)!;
    if (log.event_type === 'good') row.good += 1;
    else if (log.event_type?.startsWith('defect')) row.defect += 1;
  });

  return Array.from(map.values())
    .sort((a, b) => a.ts - b.ts)
    .map(row => ({
      ...row,
      total: row.good + row.defect,
      rate: row.good + row.defect > 0 ? +((row.defect / (row.good + row.defect)) * 100).toFixed(2) : 0,
    }));
}

export function buildReportKpi(logs: ReportLogRow[]): ReportKpi {
  const good = logs.filter(log => log.event_type === 'good').length;
  const defect = logs.filter(log => log.event_type?.startsWith('defect')).length;
  const total = good + defect;
  const rate = total > 0 ? (defect / total) * 100 : 0;
  const weights = logs
    .map(log => log.weight)
    .filter((weight): weight is number => typeof weight === 'number' && weight > 0);
  const avgWeight = weights.length ? weights.reduce((a, b) => a + b, 0) / weights.length : 0;

  return { good, defect, total, rate, avgWeight };
}

export function buildDefectBreakdown(logs: ReportLogRow[]) {
  const counts: Record<string, number> = {};

  logs.forEach(log => {
    if (!log.event_type?.startsWith('defect')) return;
    const key = log.defect_type || log.event_type.replace('defect_', '') || 'other';
    counts[key] = (counts[key] || 0) + 1;
  });

  return Object.entries(counts).map(([name, value]) => ({ name, value }));
}

export function buildSystemOrderStats(orders: ReportOrderRow[]): Record<'A' | 'B', SystemOrderStats> {
  const stats: Record<'A' | 'B', SystemOrderStats> = {
    A: { total: 0, qty: 0, done: 0, doing: 0, wait: 0 },
    B: { total: 0, qty: 0, done: 0, doing: 0, wait: 0 },
  };

  orders.forEach(order => {
    const key = order.system === 'B' ? 'B' : 'A';
    stats[key].total += 1;
    stats[key].qty += order.target_qty || 0;
    if (order.status === '완료') stats[key].done += 1;
    else if (order.status === '생산중' || order.status === '진행중') stats[key].doing += 1;
    else stats[key].wait += 1;
  });

  return stats;
}

export function buildProductMix(orders: ReportOrderRow[]) {
  const map = new Map<string, number>();
  orders.forEach(order => {
    map.set(order.product_type, (map.get(order.product_type) || 0) + (order.target_qty || 0));
  });
  return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
}

export function buildProductionReportCsv(series: ProductionSeriesPoint[]): string {
  const header = ['bucket', 'good', 'defect', 'total', 'defect_rate(%)'].join(',');
  const rows = series.map(point => [point.key, point.good, point.defect, point.total, point.rate].join(','));
  return [header, ...rows].join('\n');
}
