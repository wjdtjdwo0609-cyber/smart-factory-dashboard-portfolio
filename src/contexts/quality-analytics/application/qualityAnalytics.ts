import {
  DAY_LABELS,
  PROCESS_STEPS,
  formatShortDate,
  isDefectEvent,
  isProductionCountEvent,
  type DailySummary,
  type ProductionLog,
} from '../domain/productionLog';

export interface DailyDefectRate {
  date: string;
  rate: number;
  good: number;
  defect: number;
  total: number;
}

export interface DefectTypeBreakdown {
  type: string;
  label: string;
  count: number;
}

export interface HourlyDefect {
  hour: number;
  dayOfWeek: number;
  dayLabel: string;
  count: number;
}

export interface WeightSpcData {
  measurements: Array<{ timestamp: string; weight: number; outOfControl: boolean }>;
  ucl: number;
  lcl: number;
  cl: number;
}

export interface ProcessStepDefect {
  step: number;
  stepName: string;
  count: number;
}

export interface KpiSummary {
  totalProduced: number;
  totalDefects: number;
  defectRate: number;
  avgWeight: number;
  totalErrors: number;
  trendDefectRate: number;
  trendProduction: number;
}

export interface ParetoItem {
  cause: string;
  count: number;
  cumPercent: number;
}

export interface ProductionLogSummary {
  totalGood: number;
  totalDefect: number;
  totalError: number;
  defectRate: string;
}

export interface QualityAnalyticsResult {
  dailyDefectRate: DailyDefectRate[];
  defectTypeBreakdown: DefectTypeBreakdown[];
  hourlyDefects: HourlyDefect[];
  weightSpc: WeightSpcData;
  processStepDefects: ProcessStepDefect[];
  kpiSummary: KpiSummary;
  paretoData: ParetoItem[];
}

function stdDev(values: number[], mean: number): number {
  if (values.length < 2) return 0;
  const squaredDiffs = values.map(value => (value - mean) ** 2);
  return Math.sqrt(squaredDiffs.reduce((a, b) => a + b, 0) / (values.length - 1));
}

export function buildDailySummaries(logs: ProductionLog[]): DailySummary[] {
  const map: Record<string, DailySummary> = {};

  logs.forEach(log => {
    const date = new Date(log.created_at).toLocaleDateString('ko-KR');
    if (!map[date]) {
      map[date] = { date, good: 0, defect_screw: 0, defect_scratch: 0, errors: 0, total: 0 };
    }

    map[date].total += 1;
    if (log.event_type === 'good') map[date].good += 1;
    else if (log.event_type === 'defect_screw') map[date].defect_screw += 1;
    else if (log.event_type === 'defect_scratch') map[date].defect_scratch += 1;
    else if (log.event_type === 'error') map[date].errors += 1;
  });

  return Object.values(map);
}

export function summarizeProductionLogs(logs: ProductionLog[]): ProductionLogSummary {
  const totalGood = logs.filter(log => log.event_type === 'good').length;
  const totalDefect = logs.filter(log => isDefectEvent(log.event_type)).length;
  const totalError = logs.filter(log => log.event_type === 'error').length;
  const defectRate =
    totalGood + totalDefect > 0
      ? ((totalDefect / (totalGood + totalDefect)) * 100).toFixed(1)
      : '0.0';

  return { totalGood, totalDefect, totalError, defectRate };
}

export function buildQualityAnalytics(logs: ProductionLog[]): QualityAnalyticsResult {
  const dailyDefectRate = buildDailyDefectRate(logs);
  const defectTypeBreakdown = buildDefectTypeBreakdown(logs);
  const hourlyDefects = buildHourlyDefects(logs);
  const weightSpc = buildWeightSpc(logs);
  const processStepDefects = buildProcessStepDefects(logs);
  const kpiSummary = buildKpiSummary(logs);
  const paretoData = buildPareto(logs);

  return {
    dailyDefectRate,
    defectTypeBreakdown,
    hourlyDefects,
    weightSpc,
    processStepDefects,
    kpiSummary,
    paretoData,
  };
}

function buildDailyDefectRate(logs: ProductionLog[]): DailyDefectRate[] {
  const map: Record<string, { good: number; defect: number }> = {};

  logs.forEach(log => {
    if (!isProductionCountEvent(log.event_type)) return;
    const date = formatShortDate(log.created_at);
    if (!map[date]) map[date] = { good: 0, defect: 0 };
    if (log.event_type === 'good') map[date].good += 1;
    else map[date].defect += 1;
  });

  return Object.entries(map).map(([date, value]) => ({
    date,
    good: value.good,
    defect: value.defect,
    total: value.good + value.defect,
    rate: value.good + value.defect > 0 ? (value.defect / (value.good + value.defect)) * 100 : 0,
  }));
}

function buildDefectTypeBreakdown(logs: ProductionLog[]): DefectTypeBreakdown[] {
  let screw = 0;
  let scratch = 0;

  logs.forEach(log => {
    if (log.event_type === 'defect_screw') screw += 1;
    else if (log.event_type === 'defect_scratch') scratch += 1;
  });

  return [
    { type: 'screw', label: '나사 불량', count: screw },
    { type: 'scratch', label: '스크래치 불량', count: scratch },
  ];
}

function buildHourlyDefects(logs: ProductionLog[]): HourlyDefect[] {
  const map: Record<string, number> = {};

  logs.forEach(log => {
    if (!isDefectEvent(log.event_type)) return;
    const date = new Date(log.created_at);
    const key = `${date.getDay()}-${date.getHours()}`;
    map[key] = (map[key] || 0) + 1;
  });

  const result: HourlyDefect[] = [];
  for (let day = 1; day <= 6; day += 1) {
    for (let hour = 0; hour < 24; hour += 1) {
      result.push({ hour, dayOfWeek: day, dayLabel: DAY_LABELS[day], count: map[`${day}-${hour}`] || 0 });
    }
  }

  for (let hour = 0; hour < 24; hour += 1) {
    result.push({ hour, dayOfWeek: 0, dayLabel: DAY_LABELS[0], count: map[`0-${hour}`] || 0 });
  }

  return result;
}

function buildWeightSpc(logs: ProductionLog[]): WeightSpcData {
  const weightLogs = logs.filter(
    log => log.event_type === 'weight_check' && log.weight !== null && log.weight > 0,
  );
  const weights = weightLogs.map(log => log.weight!);
  const mean = weights.length > 0 ? weights.reduce((a, b) => a + b, 0) / weights.length : 0;
  const sd = stdDev(weights, mean);
  const ucl = mean + 3 * sd;
  const lcl = mean - 3 * sd;

  return {
    measurements: weightLogs.map(log => ({
      timestamp: formatShortDate(log.created_at),
      weight: log.weight!,
      outOfControl: log.weight! > ucl || log.weight! < lcl,
    })),
    ucl,
    lcl,
    cl: mean,
  };
}

function buildProcessStepDefects(logs: ProductionLog[]): ProcessStepDefect[] {
  const map: Record<number, number> = {};

  logs.forEach(log => {
    if (!isDefectEvent(log.event_type) || log.process_step === null) return;
    map[log.process_step] = (map[log.process_step] || 0) + 1;
  });

  return PROCESS_STEPS.filter(step => step.no > 0).map(step => ({
    step: step.no,
    stepName: step.short,
    count: map[step.no] || 0,
  }));
}

function buildKpiSummary(logs: ProductionLog[]): KpiSummary {
  const good = logs.filter(log => log.event_type === 'good').length;
  const defects = logs.filter(log => isDefectEvent(log.event_type)).length;
  const errors = logs.filter(log => log.event_type === 'error').length;
  const weights = logs
    .filter(log => log.event_type === 'weight_check' && log.weight !== null && log.weight > 0)
    .map(log => log.weight!);
  const avgWeight = weights.length > 0 ? weights.reduce((a, b) => a + b, 0) / weights.length : 0;
  const total = good + defects;
  const defectRate = total > 0 ? (defects / total) * 100 : 0;

  const mid =
    logs.length > 0
      ? new Date((new Date(logs[0].created_at).getTime() + new Date(logs[logs.length - 1].created_at).getTime()) / 2)
      : new Date();
  const firstHalf = logs.filter(log => new Date(log.created_at) < mid);
  const secondHalf = logs.filter(log => new Date(log.created_at) >= mid);

  const firstGood = firstHalf.filter(log => log.event_type === 'good').length;
  const firstDefect = firstHalf.filter(log => isDefectEvent(log.event_type)).length;
  const firstTotal = firstGood + firstDefect;
  const firstRate = firstTotal > 0 ? (firstDefect / firstTotal) * 100 : 0;

  const secondGood = secondHalf.filter(log => log.event_type === 'good').length;
  const secondDefect = secondHalf.filter(log => isDefectEvent(log.event_type)).length;
  const secondTotal = secondGood + secondDefect;
  const secondRate = secondTotal > 0 ? (secondDefect / secondTotal) * 100 : 0;

  return {
    totalProduced: total,
    totalDefects: defects,
    defectRate,
    avgWeight,
    totalErrors: errors,
    trendDefectRate: secondRate - firstRate,
    trendProduction: secondTotal - firstTotal,
  };
}

function buildPareto(logs: ProductionLog[]): ParetoItem[] {
  const causeMap: Record<string, number> = {};

  logs.forEach(log => {
    if (!isDefectEvent(log.event_type)) return;
    const typeName =
      log.event_type === 'defect_screw'
        ? '나사 불량'
        : log.event_type === 'defect_scratch'
          ? '스크래치 불량'
          : log.defect_type || '기타 불량';
    const step = log.process_step !== null ? PROCESS_STEPS.find(item => item.no === log.process_step) : null;
    const cause = step ? `${typeName} (${step.short})` : typeName;
    causeMap[cause] = (causeMap[cause] || 0) + 1;
  });

  const sorted = Object.entries(causeMap)
    .map(([cause, count]) => ({ cause, count }))
    .sort((a, b) => b.count - a.count);

  const totalDefects = sorted.reduce((sum, item) => sum + item.count, 0);
  let cumulative = 0;

  return sorted.map(item => {
    cumulative += item.count;
    return {
      cause: item.cause,
      count: item.count,
      cumPercent: totalDefects > 0 ? (cumulative / totalDefects) * 100 : 0,
    };
  });
}
