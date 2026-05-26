/**
 * LoadCell live card — main digital-twin tile for the FactoryLayout page.
 * Shows: connection / health pills, big weight, gauge, live verdict.
 */

import { Radio, AlertTriangle, CheckCircle2, XCircle, MinusCircle, Activity } from 'lucide-react';
import { useLoadCellLive, useLoadCellSamples } from '@/hooks/use-loadcell';
import LoadCellGauge from './LoadCellGauge';
import LoadCellTrendChart from './LoadCellTrendChart';

const RANGES = [
  { name: '8pin',  min: 47.53, max: 50.47, color: 'hsl(142 71% 45%)' },
  { name: '12pin', min: 80.51, max: 85.49, color: 'hsl(217 91% 60%)' },
];

function ConnectionPill({ state }: { state: string }) {
  const map: Record<string, [string, string]> = {
    CONNECTED:    ['연결됨',       'bg-success/15 border-success/40 text-success'],
    CONNECTING:   ['연결 중…',      'bg-warning/15 border-warning/40 text-warning'],
    DISCONNECTED: ['연결 없음',     'bg-secondary border-border text-muted-foreground'],
    ERROR:        ['연결 오류',     'bg-destructive/15 border-destructive/40 text-destructive'],
  };
  const [label, cls] = map[state] || ['상태 불명', 'bg-secondary border-border text-muted-foreground'];
  return <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${cls}`}>{label}</span>;
}

function HealthPill({ state }: { state: string }) {
  const map: Record<string, [string, string]> = {
    LIVE:  ['실시간 수신', 'bg-success/15 border-success/40 text-success'],
    STALE: ['데이터 지연', 'bg-warning/15 border-warning/40 text-warning'],
    DEAD:  ['데이터 끊김', 'bg-destructive/15 border-destructive/40 text-destructive'],
  };
  const [label, cls] = map[state] || ['수신 대기', 'bg-secondary border-border text-muted-foreground'];
  return <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${cls}`}>{label}</span>;
}

function VerdictBadge({ verdict, productClass }: { verdict: string; productClass: string | null }) {
  const cfg: Record<string, { icon: any; label: string; cls: string }> = {
    PASS:      { icon: CheckCircle2, label: `양품${productClass ? ' — ' + productClass : ''}`,
                 cls: 'bg-success/15 border-success/50 text-success' },
    NG:        { icon: XCircle,      label: '불량',
                 cls: 'bg-destructive/15 border-destructive/50 text-destructive animate-pulse-glow' },
    UNCERTAIN: { icon: AlertTriangle, label: '불확실',
                 cls: 'bg-warning/15 border-warning/50 text-warning' },
    IDLE:      { icon: MinusCircle,  label: '대기',
                 cls: 'bg-secondary border-border text-muted-foreground' },
  };
  const c = cfg[verdict] || cfg.IDLE;
  const Icon = c.icon;
  return (
    <div className={`rounded-xl border-2 px-6 py-5 flex items-center gap-4 ${c.cls}`}>
      <Icon className="w-10 h-10 shrink-0" />
      <div className="text-3xl font-bold tracking-wide">{c.label}</div>
    </div>
  );
}

export default function LoadCellLiveCard() {
  const { data } = useLoadCellLive();
  const samples = useLoadCellSamples(60, 1500);

  if (!data) {
    return (
      <div className="card-industrial">
        <div className="flex items-center gap-3 mb-3">
          <Radio className="w-5 h-5 text-primary" />
          <span className="text-sm font-medium text-muted-foreground uppercase tracking-widest">
            로드셀 실시간 — 데이터 대기중
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          loadcell_bridge.py 가 실행 중인지 확인하세요. (plc_bridge/run_loadcell_bridge.command)
        </p>
      </div>
    );
  }

  const w = data.weight_g ?? 0;
  const dev = data.deviation_g;
  const devPct = data.deviation_pct;

  return (
    <div className="card-industrial">
      {/* header */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="p-2 rounded-lg bg-primary/10 border border-primary/20">
          <Radio className="w-5 h-5 text-primary" />
        </div>
        <span className="text-sm font-medium text-muted-foreground uppercase tracking-widest mr-auto">
          로드셀 디지털 트윈
        </span>
        <ConnectionPill state={data.connection} />
        <HealthPill state={data.health} />
        {data.adapter && (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-mono bg-secondary border border-border text-muted-foreground">
            {data.adapter}
          </span>
        )}
      </div>

      {/* body — gauge + verdict + numbers */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="flex flex-col items-center">
          <LoadCellGauge weight_g={w} ranges={RANGES} matched={data.product_class} />
          <div className="mt-1 text-center">
            <div className="text-4xl font-bold font-mono tracking-tight">
              {w >= 0 ? '+' : ''}{w.toFixed(2)} <span className="text-xl text-muted-foreground">g</span>
            </div>
            {data.range_nominal_g != null && dev != null && (
              <div className="text-xs text-muted-foreground mt-1">
                기준 {data.range_nominal_g.toFixed(0)} g · 편차 {dev >= 0 ? '+' : ''}{dev.toFixed(2)} g
                {devPct != null && <> ({devPct >= 0 ? '+' : ''}{devPct.toFixed(2)}%)</>}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <VerdictBadge verdict={data.verdict} productClass={data.product_class} />

          <div className="grid grid-cols-2 gap-2 text-xs">
            <Stat label="총 샘플" value={data.total_samples?.toLocaleString() ?? '-'} />
            <Stat label="실패" value={data.total_failures?.toLocaleString() ?? '-'} />
            <Stat label="연속 실패" value={String(data.consecutive_failures ?? 0)} />
            <Stat label="재연결" value={String(data.reconnect_attempts ?? 0)} />
            <Stat label="목표 Hz" value={(data.sample_hz_target ?? 0).toFixed(1)} />
            <Stat label="최근 샘플 경과" value={formatAge(data.last_sample_age_s)} />
          </div>
        </div>
      </div>

      {/* trend chart */}
      <div className="mt-5">
        <div className="flex items-center gap-2 mb-2">
          <Activity className="w-4 h-4 text-accent" />
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-widest">
            최근 60초 무게 추이
          </span>
        </div>
        <LoadCellTrendChart samples={samples} ranges={RANGES} />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between px-3 py-1.5 rounded border border-border/60 bg-secondary/30">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono font-semibold">{value}</span>
    </div>
  );
}

function formatAge(s: number | null | undefined) {
  if (s == null || !isFinite(s)) return '—';
  if (s < 1) return `${(s * 1000).toFixed(0)} ms`;
  if (s < 60) return `${s.toFixed(1)} s`;
  return `${Math.floor(s / 60)}m ${Math.floor(s % 60)}s`;
}
