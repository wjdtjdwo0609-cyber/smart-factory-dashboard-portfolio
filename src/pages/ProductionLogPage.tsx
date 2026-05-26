import { useState } from 'react';
import { BarChart3, Calendar, Filter, Loader2, CheckCircle2, XCircle, AlertTriangle, Scale } from 'lucide-react';
import { useProductionLogs } from '@/contexts/quality-analytics/presentation/useProductionLogs';
import type { ProductionLogDateRange } from '@/contexts/quality-analytics/domain/productionLog';

const EVENT_CONFIG: Record<string, { icon: React.ReactNode; label: string; className: string }> = {
  good: { icon: <CheckCircle2 className="w-3.5 h-3.5" />, label: '양품', className: 'text-primary border-primary/30 bg-primary/10' },
  defect_screw: { icon: <XCircle className="w-3.5 h-3.5" />, label: '나사 불량', className: 'text-destructive border-destructive/30 bg-destructive/10' },
  defect_scratch: { icon: <XCircle className="w-3.5 h-3.5" />, label: '스크래치 불량', className: 'text-warning border-warning/30 bg-warning/10' },
  error: { icon: <AlertTriangle className="w-3.5 h-3.5" />, label: '에러', className: 'text-destructive border-destructive/30 bg-destructive/10' },
  weight_check: { icon: <Scale className="w-3.5 h-3.5" />, label: '중량 검사', className: 'text-accent border-accent/30 bg-accent/10' },
  process_change: { icon: <BarChart3 className="w-3.5 h-3.5" />, label: '공정 변경', className: 'text-info border-info/30 bg-info/10' },
};

const ProductionLogPage = () => {
  const [filter, setFilter] = useState<string>('all');
  const [dateRange, setDateRange] = useState<ProductionLogDateRange>('today');
  const { logs, loading, error, summary, totals } = useProductionLogs(filter, dateRange);
  const { totalGood, totalDefect, totalError, defectRate } = totals;

  return (
    <div className="space-y-5 animate-fade-in">

      {/* 필터 바 */}
      <div className="card-industrial">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 rounded-lg bg-accent/10 border border-accent/20">
            <BarChart3 className="w-5 h-5 text-accent" />
          </div>
          <span className="text-sm font-medium text-muted-foreground uppercase tracking-widest">생산 이력 & 리포트</span>
        </div>

        <div className="flex flex-wrap gap-3">
          {/* 기간 필터 */}
          <div className="flex items-center gap-1 bg-secondary rounded-lg p-1">
            <Calendar className="w-4 h-4 text-muted-foreground ml-2" />
            {(['today', '7d', '30d'] as const).map(d => (
              <button
                key={d}
                onClick={() => setDateRange(d)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  dateRange === d ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {d === 'today' ? '오늘' : d === '7d' ? '7일' : '30일'}
              </button>
            ))}
          </div>

          {/* 유형 필터 */}
          <div className="flex items-center gap-1 bg-secondary rounded-lg p-1">
            <Filter className="w-4 h-4 text-muted-foreground ml-2" />
            {[
              { key: 'all', label: '전체' },
              { key: 'good', label: '양품' },
              { key: 'defect_screw', label: '나사불량' },
              { key: 'defect_scratch', label: '스크래치' },
              { key: 'error', label: '에러' },
            ].map(f => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  filter === f.key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="card-industrial border-2 border-destructive/50 bg-destructive/5">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-destructive" />
            <p className="text-sm text-destructive">{error}</p>
          </div>
        </div>
      )}

      {/* 요약 카드 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card-industrial border border-primary/20 bg-primary/5">
          <p className="text-xs text-muted-foreground mb-1">양품</p>
          <p className="text-2xl font-bold font-mono text-primary">{totalGood}</p>
        </div>
        <div className="card-industrial border border-destructive/20 bg-destructive/5">
          <p className="text-xs text-muted-foreground mb-1">불량 합계</p>
          <p className="text-2xl font-bold font-mono text-destructive">{totalDefect}</p>
        </div>
        <div className="card-industrial border border-border">
          <p className="text-xs text-muted-foreground mb-1">불량률</p>
          <p className={`text-2xl font-bold font-mono ${parseFloat(defectRate) > 5 ? 'text-destructive' : parseFloat(defectRate) > 2 ? 'text-warning' : 'text-primary'}`}>
            {defectRate}%
          </p>
        </div>
        <div className="card-industrial border border-destructive/20 bg-destructive/5">
          <p className="text-xs text-muted-foreground mb-1">에러 발생</p>
          <p className="text-2xl font-bold font-mono text-destructive">{totalError}</p>
        </div>
      </div>

      {/* 일별 요약 테이블 */}
      {summary.length > 0 && (
        <div className="card-industrial">
          <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-widest mb-4">일별 요약</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="text-left py-2 px-4">날짜</th>
                  <th className="text-right py-2 px-4">양품</th>
                  <th className="text-right py-2 px-4">나사 불량</th>
                  <th className="text-right py-2 px-4">스크래치</th>
                  <th className="text-right py-2 px-4">에러</th>
                  <th className="text-right py-2 px-4">불량률</th>
                </tr>
              </thead>
              <tbody>
                {summary.map(s => {
                  const totalDefects = s.defect_screw + s.defect_scratch;
                  const rate = (s.good + totalDefects) > 0 ? ((totalDefects / (s.good + totalDefects)) * 100).toFixed(1) : '0.0';
                  return (
                    <tr key={s.date} className="border-b border-border/30 hover:bg-secondary/30 transition-colors">
                      <td className="py-2 px-4 font-medium">{s.date}</td>
                      <td className="py-2 px-4 text-right font-mono text-primary">{s.good}</td>
                      <td className="py-2 px-4 text-right font-mono text-destructive">{s.defect_screw}</td>
                      <td className="py-2 px-4 text-right font-mono text-warning">{s.defect_scratch}</td>
                      <td className="py-2 px-4 text-right font-mono text-destructive">{s.errors}</td>
                      <td className="py-2 px-4 text-right font-mono">
                        <span className={parseFloat(rate) > 5 ? 'text-destructive' : parseFloat(rate) > 2 ? 'text-warning' : 'text-primary'}>
                          {rate}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 상세 로그 */}
      <div className="card-industrial">
        <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-widest mb-4">
          상세 로그 <span className="text-xs font-normal">({logs.length}건)</span>
        </h3>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 text-muted-foreground animate-spin" />
          </div>
        ) : logs.length === 0 ? (
          <p className="text-muted-foreground text-center py-8">해당 기간의 생산 로그가 없습니다.</p>
        ) : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-card">
                <tr className="border-b border-border text-muted-foreground">
                  <th className="text-left py-2 px-3">시간</th>
                  <th className="text-left py-2 px-3">유형</th>
                  <th className="text-left py-2 px-3">공정</th>
                  <th className="text-left py-2 px-3">설명</th>
                  <th className="text-right py-2 px-3">무게</th>
                </tr>
              </thead>
              <tbody>
                {logs.map(log => {
                  const config = EVENT_CONFIG[log.event_type] || EVENT_CONFIG.process_change;
                  return (
                    <tr key={log.id} className="border-b border-border/20 hover:bg-secondary/30 transition-colors">
                      <td className="py-2 px-3 font-mono text-muted-foreground whitespace-nowrap">
                        {new Date(log.created_at).toLocaleString('ko-KR')}
                      </td>
                      <td className="py-2 px-3">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-medium ${config.className}`}>
                          {config.icon}
                          {config.label}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono">{log.process_step !== null ? `Step ${log.process_step}` : '-'}</td>
                      <td className="py-2 px-3 text-muted-foreground">{log.description || '-'}</td>
                      <td className="py-2 px-3 text-right font-mono text-accent">{log.weight ? `${Number(log.weight).toFixed(1)}g` : '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProductionLogPage;
