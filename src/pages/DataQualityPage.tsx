import { useState } from 'react';
import { Calendar, TrendingUp, Activity, Target, BarChart3, Clock, Weight, Loader2, AlertTriangle } from 'lucide-react';
import { useDataQuality, type DateRange } from '@/hooks/use-data-quality';
import KpiSummaryCards from '@/components/data-quality/KpiSummaryCards';
import DefectRateTrendChart from '@/components/data-quality/DefectRateTrendChart';
import DefectTypeBreakdownChart from '@/components/data-quality/DefectTypeBreakdownChart';
import HourlyHeatmapChart from '@/components/data-quality/HourlyHeatmapChart';
import WeightSpcChart from '@/components/data-quality/WeightSpcChart';
import ProcessStepDefectChart from '@/components/data-quality/ProcessStepDefectChart';
import ParetoChart from '@/components/data-quality/ParetoChart';
import LoadCellCountsCard from '@/components/loadcell/LoadCellCountsCard';
import LoadCellHealthCard from '@/components/loadcell/LoadCellHealthCard';
import LoadCellRecentVerdicts from '@/components/loadcell/LoadCellRecentVerdicts';

const DataQualityPage = () => {
  const [dateRange, setDateRange] = useState<DateRange>('30d');
  const {
    loading,
    error,
    dailyDefectRate,
    defectTypeBreakdown,
    hourlyDefects,
    weightSpc,
    processStepDefects,
    kpiSummary,
    paretoData,
  } = useDataQuality(dateRange);

  return (
    <div className="space-y-5 animate-fade-in">

      {/* 필터 바 */}
      <div className="card-industrial">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 rounded-lg bg-accent/10 border border-accent/20">
            <TrendingUp className="w-5 h-5 text-accent" />
          </div>
          <span className="text-sm font-medium text-muted-foreground uppercase tracking-widest">품질 분석 대시보드</span>
          {loading && <Loader2 className="w-4 h-4 text-muted-foreground animate-spin ml-auto" />}
        </div>

        <div className="flex items-center gap-1 bg-secondary rounded-lg p-1 w-fit">
          <Calendar className="w-4 h-4 text-muted-foreground ml-2" />
          {(['7d', '30d', '90d'] as const).map(d => (
            <button
              key={d}
              onClick={() => setDateRange(d)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                dateRange === d ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {d === '7d' ? '7일' : d === '30d' ? '30일' : '90일'}
            </button>
          ))}
        </div>
      </div>

      {/* 에러 배너 */}
      {error && (
        <div className="card-industrial border-2 border-destructive/50 bg-destructive/5">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-destructive" />
            <p className="text-sm text-destructive">{error}</p>
          </div>
        </div>
      )}

      {/* KPI 요약 카드 */}
      <KpiSummaryCards data={kpiSummary} />

      {/* 로드셀 — 누적 양품/불량 + 헬스 (예지보존) */}
      <LoadCellCountsCard />
      <LoadCellHealthCard />
      <LoadCellRecentVerdicts limit={15} />

      {/* 차트 그리드 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        {/* 불량률 추이 */}
        <div className="card-industrial">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-destructive/10 border border-destructive/20">
              <Activity className="w-5 h-5 text-destructive" />
            </div>
            <div>
              <span className="text-sm font-medium text-muted-foreground uppercase tracking-widest">일별 불량률 추이</span>
              <p className="text-[10px] text-muted-foreground/60">목표 2% 이하 · 경고 5% 이상</p>
            </div>
          </div>
          {loading
            ? <div className="flex items-center justify-center h-[280px]"><Loader2 className="w-6 h-6 text-muted-foreground animate-spin" /></div>
            : <DefectRateTrendChart data={dailyDefectRate} />
          }
        </div>

        {/* 불량 유형 분포 */}
        <div className="card-industrial">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-warning/10 border border-warning/20">
              <Target className="w-5 h-5 text-warning" />
            </div>
            <div>
              <span className="text-sm font-medium text-muted-foreground uppercase tracking-widest">불량 유형 분포</span>
              <p className="text-[10px] text-muted-foreground/60">나사 불량 vs 스크래치 불량</p>
            </div>
          </div>
          {loading
            ? <div className="flex items-center justify-center h-[280px]"><Loader2 className="w-6 h-6 text-muted-foreground animate-spin" /></div>
            : <DefectTypeBreakdownChart data={defectTypeBreakdown} />
          }
        </div>

        {/* 시간대별 불량 히트맵 */}
        <div className="card-industrial">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-destructive/10 border border-destructive/20">
              <Clock className="w-5 h-5 text-destructive" />
            </div>
            <div>
              <span className="text-sm font-medium text-muted-foreground uppercase tracking-widest">시간대별 불량 히트맵</span>
              <p className="text-[10px] text-muted-foreground/60">요일 × 시간 불량 집중도</p>
            </div>
          </div>
          {loading
            ? <div className="flex items-center justify-center h-[280px]"><Loader2 className="w-6 h-6 text-muted-foreground animate-spin" /></div>
            : <HourlyHeatmapChart data={hourlyDefects} />
          }
        </div>

        {/* 무게 SPC 관리도 */}
        <div className="card-industrial">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-accent/10 border border-accent/20">
              <Weight className="w-5 h-5 text-accent" />
            </div>
            <div>
              <span className="text-sm font-medium text-muted-foreground uppercase tracking-widest">무게 SPC 관리도</span>
              <p className="text-[10px] text-muted-foreground/60">X̄ 관리도 · ±3σ 관리 한계</p>
            </div>
          </div>
          {loading
            ? <div className="flex items-center justify-center h-[280px]"><Loader2 className="w-6 h-6 text-muted-foreground animate-spin" /></div>
            : <WeightSpcChart data={weightSpc} />
          }
        </div>

        {/* 공정별 불량 분석 */}
        <div className="card-industrial">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-info/10 border border-info/20">
              <BarChart3 className="w-5 h-5 text-info" />
            </div>
            <div>
              <span className="text-sm font-medium text-muted-foreground uppercase tracking-widest">공정별 불량 분석</span>
              <p className="text-[10px] text-muted-foreground/60">어떤 공정에서 불량이 집중되는가</p>
            </div>
          </div>
          {loading
            ? <div className="flex items-center justify-center h-[280px]"><Loader2 className="w-6 h-6 text-muted-foreground animate-spin" /></div>
            : <ProcessStepDefectChart data={processStepDefects} />
          }
        </div>

        {/* 파레토 분석 */}
        <div className="card-industrial">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-warning/10 border border-warning/20">
              <TrendingUp className="w-5 h-5 text-warning" />
            </div>
            <div>
              <span className="text-sm font-medium text-muted-foreground uppercase tracking-widest">파레토 분석</span>
              <p className="text-[10px] text-muted-foreground/60">80/20 법칙 · 핵심 불량 원인 식별</p>
            </div>
          </div>
          {loading
            ? <div className="flex items-center justify-center h-[280px]"><Loader2 className="w-6 h-6 text-muted-foreground animate-spin" /></div>
            : <ParetoChart data={paretoData} />
          }
        </div>
      </div>
    </div>
  );
};

export default DataQualityPage;
