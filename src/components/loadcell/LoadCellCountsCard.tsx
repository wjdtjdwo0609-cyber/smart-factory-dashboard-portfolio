/**
 * Cumulative PASS / NG counts by product class, with defect rate.
 * Lives on the Quality Analysis page.
 */

import { CheckCircle2, XCircle, Coins, TrendingDown } from 'lucide-react';
import { useLoadCellHealth, useLoadCellVerdicts } from '@/hooks/use-loadcell';

export default function LoadCellCountsCard() {
  const health = useLoadCellHealth();
  const recent = useLoadCellVerdicts(200);

  const pass8 = health?.pass_8pin ?? 0;
  const pass12 = health?.pass_12pin ?? 0;
  const ngTotal = health?.ng_total ?? 0;
  const passTotal = pass8 + pass12;
  const grandTotal = passTotal + ngTotal;
  const defectRatePct = grandTotal > 0 ? (ngTotal / grandTotal) * 100 : 0;

  // 24h rolling defect rate from the recent stream
  const now = Date.now();
  const last24h = recent.filter(v => now - new Date(v.ts).getTime() <= 24 * 3600_000);
  const last24Ng = last24h.filter(v => v.verdict === 'NG').length;
  const last24Total = last24h.length;
  const last24Rate = last24Total > 0 ? (last24Ng / last24Total) * 100 : 0;

  return (
    <div className="card-industrial">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2 rounded-lg bg-primary/10 border border-primary/20">
          <Coins className="w-5 h-5 text-primary" />
        </div>
        <span className="text-sm font-medium text-muted-foreground uppercase tracking-widest">
          로드셀 누적 — 양품 / 불량
        </span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Tile
          label="8핀 양품"
          value={pass8}
          icon={<CheckCircle2 className="w-4 h-4 text-success" />}
          cls="border-success/30 bg-success/5 text-success"
        />
        <Tile
          label="12핀 양품"
          value={pass12}
          icon={<CheckCircle2 className="w-4 h-4 text-success" />}
          cls="border-success/30 bg-success/5 text-success"
        />
        <Tile
          label="불량 (덜어냄)"
          value={ngTotal}
          icon={<XCircle className="w-4 h-4 text-destructive" />}
          cls="border-destructive/30 bg-destructive/5 text-destructive"
        />
        <Tile
          label="불량률 (전체)"
          value={`${defectRatePct.toFixed(2)}%`}
          icon={<TrendingDown className="w-4 h-4 text-warning" />}
          cls={
            defectRatePct >= 5 ? 'border-destructive/40 bg-destructive/10 text-destructive'
            : defectRatePct >= 2 ? 'border-warning/40 bg-warning/10 text-warning'
            : 'border-success/30 bg-success/5 text-success'
          }
        />
      </div>

      <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        <Detail label="24h 판정수" value={last24Total.toLocaleString()} />
        <Detail label="24h 불량" value={last24Ng.toLocaleString()} />
        <Detail label="24h 불량률" value={`${last24Rate.toFixed(2)}%`} />
        <Detail label="범위 외 NG" value={(health?.ng_outside_range ?? 0).toLocaleString()} />
      </div>
    </div>
  );
}

function Tile({ label, value, icon, cls }: { label: string; value: any; icon: any; cls: string }) {
  return (
    <div className={`rounded-lg border ${cls} px-3 py-3`}>
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider opacity-80">
        {icon}{label}
      </div>
      <div className="mt-1 text-2xl font-bold font-mono">{typeof value === 'number' ? value.toLocaleString() : value}</div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between px-3 py-2 rounded border border-border/60 bg-secondary/30">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono font-semibold">{value}</span>
    </div>
  );
}
