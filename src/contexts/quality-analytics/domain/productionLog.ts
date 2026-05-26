export interface ProductionLog {
  id: string;
  order_id: string | null;
  event_type: string;
  process_step: number | null;
  description: string | null;
  defect_type: string | null;
  weight: number | null;
  created_at: string;
}

export type DateRange = '7d' | '30d' | '90d';
export type ProductionLogDateRange = 'today' | '7d' | '30d';
export type ProductionEventFilter = 'all' | string;

export interface DailySummary {
  date: string;
  good: number;
  defect_screw: number;
  defect_scratch: number;
  errors: number;
  total: number;
}

export const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'] as const;

export const PROCESS_STEPS = [
  { no: 0, name: '대기', short: '대기' },
  { no: 1, name: '소켓 공급 (실린더)', short: '공급' },
  { no: 2, name: '비전 검사 + Robot1 배치', short: '비전검사' },
  { no: 3, name: '컨베이어 이송', short: '이송' },
  { no: 4, name: 'Robot2 불량 제거', short: '불량제거' },
  { no: 5, name: 'Robot3 적재 + 무게 검사', short: '적재' },
  { no: 6, name: '출하 완료', short: '출하' },
] as const;

export function getDateFromRange(range: DateRange | ProductionLogDateRange): string {
  const now = new Date();
  if (range === 'today') {
    now.setHours(0, 0, 0, 0);
  } else {
    const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
    now.setDate(now.getDate() - days);
    now.setHours(0, 0, 0, 0);
  }
  return now.toISOString();
}

export function formatShortDate(dateStr: string): string {
  const date = new Date(dateStr);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

export function isDefectEvent(eventType: string): boolean {
  return eventType.startsWith('defect');
}

export function isProductionCountEvent(eventType: string): boolean {
  return eventType === 'good' || isDefectEvent(eventType);
}
