/**
 * Predictive-maintenance signals for the load cell + Arduino link.
 *
 * Treats the load cell + HX711 + USB as a piece of equipment with its own
 * health KPIs. Surfaces what's about to need attention before it fails.
 */

import { Activity, AlertTriangle, ShieldCheck, Gauge, Plug, Cable } from 'lucide-react';
import { useLoadCellHealth, useLoadCellLive } from '@/hooks/use-loadcell';

function describeDrift(ratio: number | null | undefined): { label: string; cls: string } {
  if (ratio == null) return { label: '데이터 부족', cls: 'text-muted-foreground' };
  if (ratio < 1.2)  return { label: '정상',            cls: 'text-success' };
  if (ratio < 1.5)  return { label: '주의',            cls: 'text-warning' };
  return                 { label: '점검 필요',         cls: 'text-destructive' };
}

function describeDrops(n: number): { label: string; cls: string } {
  if (n === 0)  return { label: '없음',  cls: 'text-success' };
  if (n < 5)    return { label: '경미',  cls: 'text-warning' };
  return              { label: '잦음',    cls: 'text-destructive' };
}

function timeSince(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 0) return '—';
  const sec = ms / 1000;
  if (sec < 60) return `${sec.toFixed(0)}초 전`;
  if (sec < 3600) return `${Math.floor(sec / 60)}분 전`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}시간 전`;
  return `${Math.floor(sec / 86400)}일 전`;
}

export default function LoadCellHealthCard() {
  const health = useLoadCellHealth();
  const { data: live } = useLoadCellLive();

  const drift = describeDrift(health?.noise_drift_ratio);
  const drops = describeDrops(health?.drop_events ?? 0);
  const failureRate = (() => {
    const t = live?.total_samples ?? 0;
    const f = live?.total_failures ?? 0;
    return t > 0 ? (f / t) * 100 : 0;
  })();
  const failureCls = failureRate >= 5
    ? 'text-destructive' : failureRate >= 1 ? 'text-warning' : 'text-success';

  return (
    <div className="card-industrial">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2 rounded-lg bg-accent/10 border border-accent/20">
          <ShieldCheck className="w-5 h-5 text-accent" />
        </div>
        <div>
          <span className="text-sm font-medium text-muted-foreground uppercase tracking-widest">
            로드셀 헬스 — 예지보존 시그널
          </span>
          <p className="text-[10px] text-muted-foreground/60">
            노이즈 드리프트 / 통신 끊김 / 실패율 — 트렌드가 악화되면 셀 노후 또는 케이블 문제
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        <KpiTile
          icon={<Gauge className="w-4 h-4" />}
          label="노이즈 드리프트"
          big={drift.label}
          bigCls={drift.cls}
          subValue={
            health?.noise_std_g_recent != null && health?.noise_std_g_baseline != null
              ? `최근 std ${health.noise_std_g_recent.toFixed(3)} g  /  기준 ${health.noise_std_g_baseline.toFixed(3)} g`
              : '데이터 수집중'
          }
        />
        <KpiTile
          icon={<Cable className="w-4 h-4" />}
          label="통신 끊김"
          big={drops.label}
          bigCls={drops.cls}
          subValue={`총 ${health?.drop_events ?? 0}회 / 재연결 ${health?.reconnect_total ?? 0}회`}
        />
        <KpiTile
          icon={<Activity className="w-4 h-4" />}
          label="샘플 실패율"
          big={`${failureRate.toFixed(2)}%`}
          bigCls={failureCls}
          subValue={`성공 ${(live?.total_samples ?? 0).toLocaleString()} / 실패 ${(live?.total_failures ?? 0).toLocaleString()}`}
        />
        <KpiTile
          icon={<Plug className="w-4 h-4" />}
          label="브리지 가동"
          big={live?.uptime_s != null ? formatUptime(live.uptime_s) : '—'}
          bigCls="text-foreground"
          subValue={live?.adapter ?? '어댑터 미상'}
        />
        <KpiTile
          icon={<ShieldCheck className="w-4 h-4" />}
          label="최근 양품"
          big={timeSince(health?.last_pass_at)}
          bigCls="text-success"
          subValue={health?.last_pass_at ? new Date(health.last_pass_at).toLocaleTimeString() : '아직 없음'}
        />
        <KpiTile
          icon={<AlertTriangle className="w-4 h-4" />}
          label="최근 불량"
          big={timeSince(health?.last_ng_at)}
          bigCls={health?.last_ng_at ? 'text-destructive' : 'text-muted-foreground'}
          subValue={health?.last_ng_at ? new Date(health.last_ng_at).toLocaleTimeString() : '아직 없음'}
        />
      </div>

      {health?.noise_drift_ratio != null && health.noise_drift_ratio >= 1.5 && (
        <div className="mt-4 px-4 py-3 rounded-lg border border-destructive/40 bg-destructive/10 text-destructive text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" />
          노이즈가 기준 대비 <b>{(health.noise_drift_ratio * 100 - 100).toFixed(0)}%</b> 증가했어 — 셀 캘리브 재실시 또는 셀 교체 후보.
        </div>
      )}
    </div>
  );
}

function KpiTile({ icon, label, big, bigCls, subValue }: { icon: any; label: string; big: string; bigCls: string; subValue: string }) {
  return (
    <div className="rounded-lg border border-border/60 bg-secondary/30 px-4 py-3">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
        {icon}{label}
      </div>
      <div className={`mt-1 text-xl font-bold ${bigCls}`}>{big}</div>
      <div className="text-[11px] text-muted-foreground/80 font-mono mt-0.5">{subValue}</div>
    </div>
  );
}

function formatUptime(s: number): string {
  if (s < 60) return `${s.toFixed(0)}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${Math.floor(s % 60)}s`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
}
