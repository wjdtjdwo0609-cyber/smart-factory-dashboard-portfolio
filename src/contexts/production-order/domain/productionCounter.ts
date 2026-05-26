export interface ProductionCounterSnapshot {
  good: number;
  defect: number;
}

export function producedSinceBaseline(currentGood: number, baselineGood: number | null | undefined): number {
  if (baselineGood == null) return 0;
  return Math.max(0, currentGood - baselineGood);
}
