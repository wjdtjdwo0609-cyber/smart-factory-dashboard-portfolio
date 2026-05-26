/**
 * /twin — Full-screen "TwinForge"-style presentation.
 *
 * One screen: dense KPI bar (top), 3D simulator (center, iframe of the
 * DockerRos web sim in ?embed=1 mode), live load-cell verdict + gauge
 * (left), real-time alerts + AI hints + recent verdicts (right), trend +
 * counts (bottom). All data is live from Supabase via the loadcell hooks.
 *
 * No app chrome — built for a demo display / screen recording.
 */

import { type ReactNode, useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertTriangle, CheckCircle2, XCircle, MinusCircle, Cpu,
  Gauge, ShieldCheck, Boxes, TrendingDown, Radio, Sparkles, Cable,
  type LucideIcon,
} from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, ResponsiveContainer, ReferenceArea, Tooltip,
} from 'recharts';
import {
  useLoadCellLive, useLoadCellHealth, useLoadCellVerdicts, useLoadCellSamples,
  type LoadCellHealth, type LoadCellLive, type Verdict,
} from '@/hooks/use-loadcell';

const RANGES = [
  { name: '8pin',  min: 46.55, max: 51.45, nominal: 49, color: 'hsl(142 71% 45%)' },
  { name: '12pin', min: 78.85, max: 87.15, nominal: 83, color: 'hsl(217 91% 60%)' },
];

const SIM_URL_DEFAULT = 'http://localhost:8090/?embed=1';

type KpiTone = 'ok' | 'bad' | 'warn';

interface CountSummary {
  p8: number;
  p12: number;
  ng: number;
  total: number;
  rate: number;
}

interface AlertItem {
  level: 'red' | 'amber' | 'green';
  msg: string;
}

interface Recommendation {
  title: string;
  body: string;
}

export default function TwinPresentation() {
  const { data: live } = useLoadCellLive();
  const health = useLoadCellHealth();
  const verdicts = useLoadCellVerdicts(60);
  const samples = useLoadCellSamples(60, 1500);

  const [simUrl, setSimUrl] = useState(SIM_URL_DEFAULT);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const saved = localStorage.getItem('twinSimUrl');
    if (saved) setSimUrl(saved);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const counts = useMemo(() => {
    const p8 = health?.pass_8pin ?? 0;
    const p12 = health?.pass_12pin ?? 0;
    const ng = health?.ng_total ?? 0;
    const total = p8 + p12 + ng;
    return { p8, p12, ng, total, rate: total ? (ng / total) * 100 : 0 };
  }, [health]);

  const last24 = useMemo(() => {
    const cut = now - 24 * 3600_000;
    const r = verdicts.filter(v => new Date(v.ts).getTime() >= cut);
    const ng = r.filter(v => v.verdict === 'NG').length;
    return { total: r.length, ng, rate: r.length ? (ng / r.length) * 100 : 0 };
  }, [verdicts, now]);

  const alerts = useMemo(() => buildAlerts(live, health, counts), [live, health, counts]);
  const recos = useMemo(() => buildRecommendations(live, health, counts), [live, health, counts]);

  const w = live?.weight_g ?? 0;
  const verdict = live?.verdict ?? 'IDLE';

  const linkBad = !live || live.connection === 'ERROR'
    || live.connection === 'DISCONNECTED' || live.health === 'DEAD';

  return (
    <div className="twin-root">
      <style>{TWIN_CSS}</style>

      {linkBad && (
        <div className="twin-disconnect">
          <span style={{ fontSize: 20 }}>⚠</span>
          <span>로드셀 연결 끊김 — Arduino USB / 브리지 확인</span>
          <span style={{ fontWeight: 500, opacity: 0.85, fontSize: 13 }}>
            {live ? `(${live.connection}` : '(데이터 없음'}
            {live && live.reconnect_attempts ? ` · 재연결 ${live.reconnect_attempts}회` : ''}
            {live ? ')' : ')'}
          </span>
        </div>
      )}

      {/* ── Header ── */}
      <header className="twin-head">
        <div className="brand">
          <div className="logo"><Boxes size={20} /></div>
          <div>
            <div className="t1">Smart Factory · Digital Twin</div>
            <div className="t2">로드셀 품질 라인 · 실시간</div>
          </div>
        </div>
        <div className="head-right">
          <Pill ok={live?.connection === 'CONNECTED'}
                label={live?.connection === 'CONNECTED' ? '연결됨' : (live?.connection ?? '연결 대기')} />
          <Pill ok={live?.health === 'LIVE'}
                label={live?.health === 'LIVE' ? '데이터 수신중' : (live?.health ?? '대기')} />
          <span className="clock">{new Date(now).toLocaleTimeString('ko-KR')}</span>
        </div>
      </header>

      {/* ── KPI strip ── */}
      <div className="kpi-strip">
        <Kpi label="현재 무게" value={`${w >= 0 ? '+' : ''}${w.toFixed(2)} g`}
             sub={live?.product_class ? `→ ${live.product_class}` : '범위 밖 / 대기'} icon={<Gauge size={16} />} />
        <Kpi label="양품 (8핀)" value={counts.p8.toLocaleString()} sub="누적" tone="ok" icon={<CheckCircle2 size={16} />} />
        <Kpi label="양품 (12핀)" value={counts.p12.toLocaleString()} sub="누적" tone="ok" icon={<CheckCircle2 size={16} />} />
        <Kpi label="불량 (덜어냄)" value={counts.ng.toLocaleString()} sub="누적" tone="bad" icon={<XCircle size={16} />} />
        <Kpi label="불량률" value={`${counts.rate.toFixed(2)}%`} sub={`24h ${last24.rate.toFixed(1)}%`}
             tone={counts.rate >= 5 ? 'bad' : counts.rate >= 2 ? 'warn' : 'ok'} icon={<TrendingDown size={16} />} />
        <Kpi label="셀 노이즈" value={health?.noise_std_g_recent != null ? `${health.noise_std_g_recent.toFixed(3)} g` : '—'}
             sub={driftLabel(health?.noise_drift_ratio)} tone={driftTone(health?.noise_drift_ratio)} icon={<Activity size={16} />} />
        <Kpi label="가동" value={live?.uptime_s != null ? fmtUptime(live.uptime_s) : '—'}
             sub={live?.adapter ?? '어댑터'} icon={<Cpu size={16} />} />
      </div>

      {/* ── Main grid ── */}
      <div className="twin-grid">
        {/* left */}
        <aside className="col-left">
          <Panel title="실시간 판정" icon={<ShieldCheck size={14} />}>
            <VerdictBig verdict={verdict} productClass={live?.product_class ?? null} weight={w}
                        nominal={live?.range_nominal_g ?? null} devPct={live?.deviation_pct ?? null} />
            <div className="bands">
              {RANGES.map(r => (
                <div key={r.name} className={`band ${live?.product_class === r.name ? 'hit' : ''}`}>
                  <span>{r.name} · {r.nominal} g ±5%</span>
                  <b>{r.min.toFixed(1)}–{r.max.toFixed(1)} g</b>
                </div>
              ))}
            </div>
          </Panel>
          <Panel title="셀 헬스" icon={<Cable size={14} />}>
            <Mini label="통신 끊김" value={`${health?.drop_events ?? 0}회`} />
            <Mini label="재연결" value={`${health?.reconnect_total ?? 0}회`} />
            <Mini label="샘플 실패율" value={failRate(live)} />
            <Mini label="최근 양품" value={since(health?.last_pass_at, now)} />
            <Mini label="최근 불량" value={since(health?.last_ng_at, now)} />
          </Panel>
        </aside>

        {/* center: 3D sim */}
        <main className="col-center">
          <div className="sim-frame">
            <iframe title="3D Digital Twin" src={simUrl} />
            <div className="sim-tag"><Radio size={12} /> 3D SIMULATOR · DockerRos</div>
          </div>
        </main>

      </div>

      {/* ── Bottom: trend + recent + alerts + reco ── */}
      <div className="twin-bottom">
        <Panel title="최근 60초 무게 추이" icon={<Activity size={14} />} className="bp">
          <div style={{ height: 90 }}>
            <TrendChart samples={samples} />
          </div>
        </Panel>
        <Panel title="최근 판정 (라이브)" icon={<Boxes size={14} />} className="bp">
          <div className="vtable">
            {verdicts.slice(0, 8).map(v => (
              <div key={v.id} className="vrow">
                <span className="vt">{new Date(v.ts).toLocaleTimeString('ko-KR')}</span>
                <span className={`vv v-${v.verdict}`}>
                  {v.verdict === 'PASS' ? '양품' : v.verdict === 'NG' ? '불량' : '불확실'}
                </span>
                <span className="vc">{v.product_class ?? '—'}</span>
                <span className="vg">{v.weight_g.toFixed(2)} g</span>
                <span className="vd">{v.deviation_pct != null ? `${v.deviation_pct >= 0 ? '+' : ''}${v.deviation_pct.toFixed(2)}%` : ''}</span>
              </div>
            ))}
            {verdicts.length === 0 && <div className="empty">판정 데이터 대기중</div>}
          </div>
        </Panel>
        <Panel title="실시간 알람" icon={<AlertTriangle size={14} />} className="bp">
          <div className="alert-list">
            {alerts.length === 0 && <div className="empty">알람 없음 — 정상</div>}
            {alerts.map((a, i) => (
              <div key={i} className={`alert a-${a.level}`}>
                <span className="dot" /><span className="msg">{a.msg}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="AI 추천" icon={<Sparkles size={14} />} className="bp">
          <div className="reco-list">
            {recos.map((r, i) => (
              <div key={i} className="reco">
                <div className="r-title">{r.title}</div>
                <div className="r-body">{r.body}</div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

/* ───────────────────────── sub-components ───────────────────────── */

function Pill({ ok, label }: { ok: boolean; label: string }) {
  return <span className={`hpill ${ok ? 'on' : 'off'}`}>{label}</span>;
}

function Kpi({ label, value, sub, tone, icon }:
  { label: string; value: string; sub?: string; tone?: KpiTone; icon?: ReactNode }) {
  return (
    <div className={`kpi ${tone ?? ''}`}>
      <div className="k-l">{icon}{label}</div>
      <div className="k-v">{value}</div>
      {sub && <div className="k-s">{sub}</div>}
    </div>
  );
}

function Panel({ title, icon, children, className }:
  { title: string; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className ?? ''}`}>
      <div className="p-h">{icon}<span>{title}</span></div>
      <div className="p-b">{children}</div>
    </section>
  );
}

function VerdictBig({ verdict, productClass, weight, nominal, devPct }:
  { verdict: string; productClass: string | null; weight: number; nominal: number | null; devPct: number | null }) {
  const cfg: Record<Verdict, { Icon: LucideIcon; label: string; cls: string }> = {
    PASS: { Icon: CheckCircle2, label: `양품${productClass ? ' · ' + productClass : ''}`, cls: 'vb-pass' },
    NG: { Icon: XCircle, label: '불량', cls: 'vb-ng' },
    UNCERTAIN: { Icon: AlertTriangle, label: '불확실', cls: 'vb-unc' },
    IDLE: { Icon: MinusCircle, label: '대기', cls: 'vb-idle' },
  };
  const verdictKey: Verdict = verdict in cfg ? (verdict as Verdict) : 'IDLE';
  const c = cfg[verdictKey];
  return (
    <div className={`vbig ${c.cls}`}>
      <c.Icon size={34} />
      <div>
        <div className="vb-label">{c.label}</div>
        <div className="vb-sub">
          {weight.toFixed(2)} g
          {nominal != null && devPct != null && ` · 기준 ${nominal.toFixed(0)} g · ${devPct >= 0 ? '+' : ''}${devPct.toFixed(2)}%`}
        </div>
      </div>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return <div className="mini"><span>{label}</span><b>{value}</b></div>;
}

function TrendChart({ samples }: { samples: { ts: string; weight_g: number }[] }) {
  if (samples.length < 2) {
    return <div className="empty" style={{ height: '100%' }}>샘플 수신 대기…</div>;
  }
  const t0 = new Date(samples[0].ts).getTime();
  const data = samples.map(s => ({ t: (new Date(s.ts).getTime() - t0) / 1000, w: s.weight_g }));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 4, right: 8, bottom: 4, left: 4 }}>
        <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']}
               tick={{ fontSize: 9, fill: '#7c8aa5' }} tickFormatter={(v) => `${v.toFixed(0)}s`} />
        <YAxis tick={{ fontSize: 9, fill: '#7c8aa5' }} domain={['auto', 'auto']} width={34} />
        <Tooltip contentStyle={{ background: '#0e1525', border: '1px solid #243049', borderRadius: 6, fontSize: 11 }}
                 formatter={(v: unknown) => [`${Number(v).toFixed(2)} g`, '무게']}
                 labelFormatter={(v: unknown) => `${Number(v).toFixed(1)} s`} />
        {RANGES.map(r => (
          <ReferenceArea key={r.name} y1={r.min} y2={r.max} fill={r.color} fillOpacity={0.08} ifOverflow="extendDomain" />
        ))}
        <Line type="monotone" dataKey="w" stroke="#5fa8ff" strokeWidth={1.8} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/* ───────────────────────── derived signals ───────────────────────── */

function buildAlerts(live: LoadCellLive | null, health: LoadCellHealth | null, counts: CountSummary) {
  const a: AlertItem[] = [];
  if (live && live.connection !== 'CONNECTED')
    a.push({ level: 'red', msg: `로드셀 연결 끊김 (${live.connection})` });
  if (live && live.health === 'DEAD')
    a.push({ level: 'red', msg: '데이터 수신 중단 — 브리지/시뮬 점검' });
  else if (live && live.health === 'STALE')
    a.push({ level: 'amber', msg: '데이터 지연 — 샘플 간격 증가' });
  if (health?.noise_drift_ratio != null && health.noise_drift_ratio >= 1.5)
    a.push({ level: 'red', msg: `셀 노이즈 ${((health.noise_drift_ratio - 1) * 100).toFixed(0)}% 증가 — 점검 필요` });
  else if (health?.noise_drift_ratio != null && health.noise_drift_ratio >= 1.2)
    a.push({ level: 'amber', msg: '셀 노이즈 상승 추세 — 모니터링' });
  if (counts.rate >= 5)
    a.push({ level: 'red', msg: `불량률 ${counts.rate.toFixed(1)}% — 목표(2%) 초과` });
  else if (counts.rate >= 2)
    a.push({ level: 'amber', msg: `불량률 ${counts.rate.toFixed(1)}% — 경고선 접근` });
  if ((health?.drop_events ?? 0) > 0)
    a.push({ level: 'amber', msg: `통신 끊김 ${health.drop_events}회 누적` });
  return a;
}

function buildRecommendations(live: LoadCellLive | null, health: LoadCellHealth | null, counts: CountSummary) {
  const r: Recommendation[] = [];
  if (health?.noise_drift_ratio != null && health.noise_drift_ratio >= 1.3) {
    r.push({ title: '셀 재캘리브레이션 권고',
             body: `노이즈가 기준 대비 ${((health.noise_drift_ratio - 1) * 100).toFixed(0)}% 상승. 영점 재설정 또는 셀 교체 검토.` });
  }
  if (counts.rate >= 3) {
    r.push({ title: '공급 부품 점검',
             body: `누적 불량률 ${counts.rate.toFixed(1)}%. 무게 편차 분포 확인 — 자재 로트 또는 치공구 의심.` });
  }
  if ((live?.total_failures ?? 0) > 0 && (live?.total_samples ?? 1) > 0) {
    const fr = (live.total_failures / live.total_samples) * 100;
    if (fr > 1) r.push({ title: '시리얼 링크 안정화',
                         body: `샘플 실패율 ${fr.toFixed(2)}%. USB 케이블/허브, HX711 배선 점검.` });
  }
  if (r.length === 0)
    r.push({ title: '정상 운전', body: '모든 지표 정상 범위. 예정된 캘리브레이션 주기만 유지하세요.' });
  return r;
}

/* ───────────────────────── helpers ───────────────────────── */

function fmtUptime(s: number) {
  if (s < 60) return `${s.toFixed(0)}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${Math.floor(s % 60)}s`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return `${Math.floor(s / 86400)}d`;
}
function since(iso: string | null | undefined, now: number) {
  if (!iso) return '—';
  const s = (now - new Date(iso).getTime()) / 1000;
  if (s < 0) return '—';
  if (s < 60) return `${s.toFixed(0)}초 전`;
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  return `${Math.floor(s / 86400)}일 전`;
}
function failRate(live: LoadCellLive | null | undefined) {
  const t = live?.total_samples ?? 0, f = live?.total_failures ?? 0;
  return t ? `${((f / t) * 100).toFixed(2)}%` : '—';
}
function driftLabel(r: number | null | undefined) {
  if (r == null) return '데이터 수집중';
  if (r < 1.2) return '정상';
  if (r < 1.5) return '주의';
  return '점검 필요';
}
function driftTone(r: number | null | undefined): KpiTone | undefined {
  if (r == null) return undefined;
  if (r < 1.2) return 'ok';
  if (r < 1.5) return 'warn';
  return 'bad';
}

/* ───────────────────────── styling ───────────────────────── */

const TWIN_CSS = `
.twin-root { position: fixed; inset: 0; background: radial-gradient(1200px 600px at 50% 0%, #0f1a2e 0%, #070b14 60%);
  color: #dde4f0; font-family: -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
  display: flex; flex-direction: column; overflow: hidden; }
.twin-disconnect { display: flex; align-items: center; gap: 12px; background: #c0392b; color: #fff;
  padding: 11px 22px; font-weight: 700; font-size: 15px; box-shadow: 0 2px 12px rgba(192,57,43,.5);
  animation: twdb 1.4s ease-in-out infinite; }
@keyframes twdb { 50% { background: #e74c3c; } }
.twin-head { display: flex; align-items: center; justify-content: space-between; padding: 10px 18px;
  border-bottom: 1px solid #1c2740; background: rgba(8,12,20,.7); }
.twin-head .brand { display: flex; align-items: center; gap: 12px; }
.twin-head .logo { width: 38px; height: 38px; border-radius: 10px; display: grid; place-items: center;
  background: linear-gradient(135deg, #1d3a66, #2a5fb0); color: #cfe0ff; }
.twin-head .t1 { font-size: 15px; font-weight: 700; letter-spacing: .3px; }
.twin-head .t2 { font-size: 11px; color: #7c8aa5; }
.head-right { display: flex; align-items: center; gap: 8px; }
.hpill { padding: 5px 11px; border-radius: 999px; font-size: 11px; font-weight: 700; border: 1px solid; }
.hpill.on { background: rgba(34,197,94,.14); border-color: rgba(34,197,94,.4); color: #6ee7a8; }
.hpill.off { background: rgba(148,163,184,.12); border-color: #2a3550; color: #93a0b8; }
.clock { font-family: ui-monospace, monospace; font-size: 12px; color: #93a0b8; margin-left: 4px; }

.kpi-strip { display: grid; grid-template-columns: repeat(8, 1fr); gap: 10px; padding: 12px 18px; }
.kpi { background: linear-gradient(180deg, #0e1626, #0b121e); border: 1px solid #1c2740; border-radius: 12px; padding: 10px 12px; }
.kpi .k-l { display: flex; align-items: center; gap: 6px; font-size: 10px; text-transform: uppercase;
  letter-spacing: 1px; color: #7c8aa5; }
.kpi .k-v { font-size: 22px; font-weight: 800; font-family: ui-monospace, monospace; margin-top: 4px; }
.kpi .k-s { font-size: 11px; color: #93a0b8; margin-top: 2px; }
.kpi.ok .k-v { color: #6ee7a8; } .kpi.bad .k-v { color: #ff8a9b; } .kpi.warn .k-v { color: #ffce6b; }

.twin-grid { flex: 1; display: grid; grid-template-columns: 300px 1fr; gap: 12px; padding: 0 18px; min-height: 0; }
.col-left, .col-right { display: flex; flex-direction: column; gap: 12px; min-height: 0; }
.col-center { min-height: 0; }
.sim-frame { position: relative; height: 100%; border: 1px solid #243049; border-radius: 14px; overflow: hidden;
  background: #070b14; box-shadow: 0 0 0 1px rgba(80,130,220,.1) inset; }
.sim-frame iframe { width: 100%; height: 100%; border: 0; display: block; }
.sim-tag { position: absolute; left: 12px; top: 12px; display: flex; align-items: center; gap: 6px;
  font-size: 11px; font-weight: 700; color: #8fb4ff; background: rgba(8,12,20,.7);
  border: 1px solid #243049; padding: 5px 10px; border-radius: 999px; }

.panel { background: linear-gradient(180deg, #0e1626, #0b121e); border: 1px solid #1c2740;
  border-radius: 14px; display: flex; flex-direction: column; min-height: 0; }
.panel .p-h { display: flex; align-items: center; gap: 7px; padding: 10px 13px; border-bottom: 1px solid #1c2740;
  font-size: 11px; text-transform: uppercase; letter-spacing: 1.2px; color: #8aa0c0; font-weight: 700; }
.panel .p-b { padding: 12px 13px; overflow: auto; }
.col-left .panel:first-child { flex: 1; }

.vbig { display: flex; align-items: center; gap: 14px; padding: 16px; border-radius: 12px; border: 2px solid; }
.vbig .vb-label { font-size: 24px; font-weight: 800; }
.vbig .vb-sub { font-size: 12px; opacity: .8; margin-top: 3px; font-family: ui-monospace, monospace; }
.vb-pass { background: rgba(34,197,94,.12); border-color: rgba(34,197,94,.45); color: #6ee7a8; }
.vb-ng { background: rgba(239,68,68,.12); border-color: rgba(239,68,68,.5); color: #ff8a9b;
  animation: ngp 1.2s ease-in-out infinite; }
.vb-unc { background: rgba(245,158,11,.12); border-color: rgba(245,158,11,.4); color: #ffce6b; }
.vb-idle { background: rgba(148,163,184,.1); border-color: #2a3550; color: #93a0b8; }
@keyframes ngp { 50% { box-shadow: 0 0 0 3px rgba(239,68,68,.35); } }

.bands { margin-top: 12px; display: flex; flex-direction: column; gap: 6px; }
.band { display: flex; justify-content: space-between; font-size: 11px; padding: 6px 9px; border-radius: 7px;
  background: rgba(148,163,184,.07); border-left: 3px solid #2a3550; color: #93a0b8; }
.band.hit { background: rgba(34,197,94,.14); border-left-color: #22c55e; color: #6ee7a8; }
.band b { font-family: ui-monospace, monospace; }

.mini { display: flex; justify-content: space-between; font-size: 12px; padding: 6px 0;
  border-bottom: 1px dashed #1c2740; }
.mini span { color: #93a0b8; } .mini b { font-family: ui-monospace, monospace; }

.alert-list, .reco-list { display: flex; flex-direction: column; gap: 8px; }
.alert { display: flex; align-items: center; gap: 9px; font-size: 12px; padding: 8px 10px; border-radius: 8px;
  border: 1px solid #1c2740; background: rgba(148,163,184,.05); }
.alert .dot { width: 7px; height: 7px; border-radius: 50%; flex: none; }
.a-red { border-color: rgba(239,68,68,.4); } .a-red .dot { background: #ef4444; box-shadow: 0 0 6px #ef4444; }
.a-amber { border-color: rgba(245,158,11,.4); } .a-amber .dot { background: #f59e0b; }
.a-green .dot { background: #22c55e; }
.reco { padding: 9px 11px; border-radius: 8px; background: rgba(80,130,220,.07); border: 1px solid #243049; }
.reco .r-title { font-size: 12px; font-weight: 700; color: #9ec2ff; }
.reco .r-body { font-size: 11px; color: #93a0b8; margin-top: 3px; line-height: 1.5; }
.empty { font-size: 12px; color: #6b778e; text-align: center; padding: 18px 0; }

.twin-bottom { display: grid; grid-template-columns: 0.8fr 1fr 1fr 1fr; gap: 12px; padding: 12px 18px 14px; }
.twin-bottom .bp .p-b { padding: 10px 13px; }
.vtable { display: flex; flex-direction: column; gap: 3px; }
.vrow { display: grid; grid-template-columns: 70px 50px 50px 1fr 64px; gap: 8px; font-size: 12px;
  padding: 5px 4px; border-bottom: 1px solid #161f33; align-items: center; }
.vrow .vt { color: #7c8aa5; font-family: ui-monospace, monospace; }
.vrow .vv { font-weight: 700; }
.v-PASS { color: #6ee7a8; } .v-NG { color: #ff8a9b; } .v-UNCERTAIN { color: #ffce6b; }
.vrow .vc { color: #93a0b8; } .vrow .vg, .vrow .vd { font-family: ui-monospace, monospace; text-align: right; }
.vrow .vd { color: #7c8aa5; }
@media (max-width: 1280px) {
  .kpi-strip { grid-template-columns: repeat(4, 1fr); }
  .twin-grid { grid-template-columns: 260px 1fr; }
  .twin-bottom { grid-template-columns: 0.9fr 1fr 1fr 1fr; }
}
`;
