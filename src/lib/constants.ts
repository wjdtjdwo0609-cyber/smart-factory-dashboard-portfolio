// 공정 단계 정의 (파이썬 브릿지 config.py의 PROCESS_NAMES와 일치)
export const PROCESS_STEPS = [
  { no: 0, name: '대기', short: '대기' },
  { no: 1, name: '소켓 공급 (실린더)', short: '공급' },
  { no: 2, name: '비전 검사 + Robot1 배치', short: '비전검사' },
  { no: 3, name: '컨베이어 이송', short: '이송' },
  { no: 4, name: 'Robot2 불량 제거', short: '불량제거' },
  { no: 5, name: 'Robot3 적재 + 무게 검사', short: '적재' },
  { no: 6, name: '출하 완료', short: '출하' },
] as const;

export const CHART_COLORS = {
  primary: 'hsl(160 84% 39%)',
  destructive: 'hsl(0 72% 51%)',
  warning: 'hsl(38 92% 50%)',
  accent: 'hsl(200 80% 50%)',
  muted: 'hsl(215 14% 55%)',
  info: 'hsl(217 91% 60%)',
} as const;
