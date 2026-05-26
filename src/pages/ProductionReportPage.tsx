import { useState } from 'react';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import { CHART_COLORS } from '@/lib/constants';
import { Loader2, Download, TrendingUp, Package, AlertTriangle, Target } from 'lucide-react';
import {
  buildProductionReportCsv,
} from '@/contexts/production-report/application/productionReport';
import {
  useProductionReport,
} from '@/contexts/production-report/presentation/useProductionReport';
import type { Granularity, RangeKey } from '@/contexts/production-report/domain/report';

const ProductionReportPage = () => {
  const [range, setRange] = useState<RangeKey>('30d');
  const [gran, setGran] = useState<Granularity>('day');
  const { loading, error, series, kpi, defectBreakdown, orderStats, productMix } = useProductionReport(range, gran);

  const exportCsv = () => {
    const csv = buildProductionReportCsv(series);
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `production_report_${range}_${gran}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const PIE_COLORS = [
    CHART_COLORS.destructive,
    CHART_COLORS.warning,
    CHART_COLORS.accent,
    CHART_COLORS.info,
    CHART_COLORS.muted,
  ];

  return (
    <div className="space-y-6">
      {/* 헤더 + 컨트롤 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <TrendingUp className="w-6 h-6 text-primary" />
            생산 리포트
          </h2>
          <p className="text-sm text-muted-foreground mt-1">기간별 생산량 · 불량률 추이 및 주문/제품 통계</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="flex bg-secondary rounded-lg p-1">
            {(['7d', '30d', '90d'] as RangeKey[]).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                  range === r ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {r === '7d' ? '7일' : r === '30d' ? '30일' : '90일'}
              </button>
            ))}
          </div>
          <div className="flex bg-secondary rounded-lg p-1">
            {(['day', 'week', 'month'] as Granularity[]).map((g) => (
              <button
                key={g}
                onClick={() => setGran(g)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                  gran === g ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {g === 'day' ? '일별' : g === 'week' ? '주별' : '월별'}
              </button>
            ))}
          </div>
          <button
            onClick={exportCsv}
            disabled={!series.length}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-primary/10 text-primary border border-primary/30 hover:bg-primary/20 transition-all disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" />
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {/* KPI 카드 */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard icon={<Package className="w-4 h-4" />} label="총 생산" value={kpi.total.toLocaleString()} accent="primary" />
            <KpiCard icon={<Target className="w-4 h-4" />} label="양품" value={kpi.good.toLocaleString()} accent="primary" />
            <KpiCard icon={<AlertTriangle className="w-4 h-4" />} label="불량" value={kpi.defect.toLocaleString()} accent="destructive" />
            <KpiCard icon={<TrendingUp className="w-4 h-4" />} label="평균 불량률" value={`${kpi.rate.toFixed(2)}%`} accent={kpi.rate >= 5 ? 'destructive' : 'primary'} />
          </div>

          {/* 생산량 추이 */}
          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="text-sm font-semibold text-foreground mb-4">생산량 추이 ({gran === 'day' ? '일별' : gran === 'week' ? '주별' : '월별'})</h3>
            <div className="h-72">
              {series.length === 0 ? (
                <EmptyState />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="key" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <Tooltip contentStyle={{ background: 'hsl(var(--background))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="good" name="양품" stackId="a" fill={CHART_COLORS.primary} />
                    <Bar dataKey="defect" name="불량" stackId="a" fill={CHART_COLORS.destructive} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* 불량률 추이 */}
          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="text-sm font-semibold text-foreground mb-4">불량률 추이 (%)</h3>
            <div className="h-64">
              {series.length === 0 ? (
                <EmptyState />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="key" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} unit="%" />
                    <Tooltip contentStyle={{ background: 'hsl(var(--background))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }} />
                    <Line type="monotone" dataKey="rate" name="불량률" stroke={CHART_COLORS.destructive} strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* 불량 유형 + 제품 분포 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-xl border border-border bg-card p-5">
              <h3 className="text-sm font-semibold text-foreground mb-4">불량 유형 분포</h3>
              <div className="h-64">
                {defectBreakdown.length === 0 ? (
                  <EmptyState text="불량 데이터 없음" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={defectBreakdown} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={85} label={(e) => `${e.name} (${e.value})`}>
                        {defectBreakdown.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                      </Pie>
                      <Tooltip contentStyle={{ background: 'hsl(var(--background))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-5">
              <h3 className="text-sm font-semibold text-foreground mb-4">제품별 주문량</h3>
              <div className="h-64">
                {productMix.length === 0 ? (
                  <EmptyState text="주문 데이터 없음" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={productMix} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                      <YAxis type="category" dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} width={90} />
                      <Tooltip contentStyle={{ background: 'hsl(var(--background))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }} />
                      <Bar dataKey="value" name="목표 수량" fill={CHART_COLORS.accent} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* System A vs B 비교 */}
          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="text-sm font-semibold text-foreground mb-4">System A vs System B (주문 기준)</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(['A', 'B'] as const).map((sys) => {
                const s = orderStats[sys];
                return (
                  <div key={sys} className="rounded-lg border border-border/60 bg-secondary/30 p-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-bold tracking-wider text-muted-foreground">SYSTEM {sys}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/30">{s.total} 건</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <Stat label="목표 합계" value={s.qty.toLocaleString()} />
                      <Stat label="완료" value={s.done} accent="primary" />
                      <Stat label="진행중" value={s.doing} accent="info" />
                      <Stat label="대기" value={s.wait} accent="muted" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

const KpiCard = ({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: string; accent: 'primary' | 'destructive' | 'muted' }) => {
  const cls = accent === 'destructive'
    ? 'border-destructive/30 bg-destructive/5 text-destructive'
    : accent === 'muted'
    ? 'border-border bg-secondary/30 text-muted-foreground'
    : 'border-primary/30 bg-primary/5 text-primary';
  return (
    <div className={`rounded-xl border p-4 ${cls}`}>
      <div className="flex items-center gap-2 text-xs font-medium opacity-80">
        {icon}
        {label}
      </div>
      <div className="text-2xl font-bold mt-2 text-foreground tabular-nums">{value}</div>
    </div>
  );
};

const Stat = ({ label, value, accent }: { label: string; value: string | number; accent?: 'primary' | 'info' | 'muted' }) => {
  const cls = accent === 'primary' ? 'text-primary' : accent === 'info' ? 'text-info' : accent === 'muted' ? 'text-muted-foreground' : 'text-foreground';
  return (
    <div className="flex items-center justify-between bg-background/50 rounded-md px-2.5 py-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={`text-sm font-semibold tabular-nums ${cls}`}>{value}</span>
    </div>
  );
};

const EmptyState = ({ text = '데이터 없음' }: { text?: string }) => (
  <div className="h-full flex items-center justify-center text-sm text-muted-foreground">{text}</div>
);

export default ProductionReportPage;
