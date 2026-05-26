/**
 * Live-updating table of recent verdicts.
 */

import { useMemo } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, History } from 'lucide-react';
import { useLoadCellVerdicts } from '@/hooks/use-loadcell';

export default function LoadCellRecentVerdicts({ limit = 20 }: { limit?: number }) {
  const all = useLoadCellVerdicts(Math.max(limit, 100));
  const rows = useMemo(() => all.slice(0, limit), [all, limit]);

  return (
    <div className="card-industrial">
      <div className="flex items-center gap-3 mb-3">
        <div className="p-2 rounded-lg bg-accent/10 border border-accent/20">
          <History className="w-5 h-5 text-accent" />
        </div>
        <span className="text-sm font-medium text-muted-foreground uppercase tracking-widest">
          최근 판정 히스토리
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border/60">
              <th className="text-left py-2 px-2">시각</th>
              <th className="text-left py-2 px-2">판정</th>
              <th className="text-left py-2 px-2">클래스</th>
              <th className="text-right py-2 px-2">무게(g)</th>
              <th className="text-right py-2 px-2">편차</th>
              <th className="text-left py-2 px-2">사유</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={6} className="text-center py-6 text-muted-foreground text-xs">
                아직 판정이 기록되지 않았어요.
              </td></tr>
            )}
            {rows.map(v => (
              <tr key={v.id} className="border-b border-border/30">
                <td className="py-1.5 px-2 text-xs font-mono">
                  {new Date(v.ts).toLocaleTimeString()}
                </td>
                <td className="py-1.5 px-2">
                  <VerdictPill verdict={v.verdict} />
                </td>
                <td className="py-1.5 px-2 text-xs">{v.product_class ?? '—'}</td>
                <td className="py-1.5 px-2 text-right font-mono font-semibold">
                  {v.weight_g.toFixed(2)}
                </td>
                <td className="py-1.5 px-2 text-right font-mono text-xs">
                  {v.deviation_pct != null
                    ? `${v.deviation_pct >= 0 ? '+' : ''}${v.deviation_pct.toFixed(2)}%`
                    : '—'}
                </td>
                <td className="py-1.5 px-2 text-xs text-muted-foreground">
                  {v.reason ?? '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function VerdictPill({ verdict }: { verdict: 'PASS' | 'NG' | 'UNCERTAIN' }) {
  const cfg = {
    PASS: { Icon: CheckCircle2, cls: 'bg-success/15 border-success/40 text-success', label: '양품' },
    NG: { Icon: XCircle, cls: 'bg-destructive/15 border-destructive/40 text-destructive', label: '불량' },
    UNCERTAIN: { Icon: AlertTriangle, cls: 'bg-warning/15 border-warning/40 text-warning', label: '불확실' },
  }[verdict];
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>
      <cfg.Icon className="w-3 h-3" />
      {cfg.label}
    </span>
  );
}
