import { useMemo } from 'react';
import {
  Factory, TrendingUp, AlertTriangle, Activity, Bot, Camera, ScanLine, Coins, ClipboardList, Lightbulb, Sparkles,
} from 'lucide-react';
import { useFactoryDashboard } from '@/contexts/factory-operations/presentation/useFactoryDashboard';
import type { DefectRow } from '@/contexts/factory-operations/domain/factoryStatus';

// ────────────────────────────────────────────────────────────
// 개선 제안 엔진 (규칙 기반)
//   - 입력: defect_analytics 누적 카운터
//   - 출력: 우선순위 정렬된 제안 목록
// ────────────────────────────────────────────────────────────
type Suggestion = {
  severity: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
  hint: string;
};

const computeSuggestions = (d: DefectRow | null, totalProduced: number): Suggestion[] => {
  if (!d) return [];
  const out: Suggestion[] = [];
  const totalNg =
    d.ng_v1_count + d.ng_v2_count + d.ng_loadcell_count +
    d.ng_robot1_count + d.ng_robot2_count + d.ng_robot3_count + d.ng_other_count;
  if (totalNg === 0) {
    return [{
      severity: 'low',
      title: '✓ 현재 불량 미발생',
      detail: '누적된 NG 이벤트가 없습니다. 라인이 안정적으로 가동 중입니다.',
      hint: '주기적으로 비전 카메라 렌즈, 컨베이어 벨트 장력, 스토퍼 셀프 정렬을 점검하세요.',
    }];
  }

  const ratio = (n: number) => (n / Math.max(1, totalNg)) * 100;
  const overallDefectRate = totalProduced > 0 ? (totalNg / totalProduced) * 100 : 0;

  // 1) 단계별 비중이 높은 곳
  const stageCounts: { key: keyof DefectRow; label: string; pct: number; raw: number }[] = [
    { key: 'ng_v1_count',       label: 'Vision1 (배치 검사)',  pct: ratio(d.ng_v1_count),       raw: d.ng_v1_count },
    { key: 'ng_v2_count',       label: 'Vision2 (정밀 검사)',  pct: ratio(d.ng_v2_count),       raw: d.ng_v2_count },
    { key: 'ng_loadcell_count', label: '로드셀 (무게)',         pct: ratio(d.ng_loadcell_count), raw: d.ng_loadcell_count },
    { key: 'ng_robot1_count',   label: 'Robot1 배치 실패',      pct: ratio(d.ng_robot1_count),   raw: d.ng_robot1_count },
    { key: 'ng_robot2_count',   label: 'Robot2 제거 실패',      pct: ratio(d.ng_robot2_count),   raw: d.ng_robot2_count },
    { key: 'ng_robot3_count',   label: 'Robot3 적재 실패',      pct: ratio(d.ng_robot3_count),   raw: d.ng_robot3_count },
  ];
  const dominant = stageCounts.filter((s) => s.pct >= 30 && s.raw >= 3).sort((a, b) => b.pct - a.pct);

  for (const s of dominant) {
    const hintMap: Record<string, string> = {
      ng_v1_count: 'Robot1 픽앤플레이스 좌표 정밀도 + 트레이 정렬 검사. V1 카메라 노출/조명 점검.',
      ng_v2_count: 'V2 정밀 임계값 조정 가능성. 핀 벤딩 vs 크랙 vs 이물질 비중 확인 필요 — 아래 유형별 표 참조.',
      ng_loadcell_count: '로드셀 영점(Tare) 보정. 트레이 무게 일관성 + 소켓 단위중량 D504 재산출.',
      ng_robot1_count: 'Robot1 그리퍼 마모/장력 점검. 매거진 잔량 부족 가능성.',
      ng_robot2_count: 'D400 좌표 정확도 검토. R2 전용 보충 트레이 진입 타이밍 확인.',
      ng_robot3_count: '로드셀 적재 위치 재캘리브레이션. 엘리베이터 D610 / D612 정합성 점검.',
    };
    out.push({
      severity: s.pct >= 50 ? 'high' : 'medium',
      title: `${s.label} 비중 ${s.pct.toFixed(0)}%`,
      detail: `누적 ${s.raw}건 — 전체 NG 중 가장 큰 비율을 차지합니다.`,
      hint: hintMap[s.key as string] ?? '',
    });
  }

  // 2) 유형별 (Vision2 세부) 분석
  const typeTotal = d.defect_pin_bend + d.defect_crack + d.defect_foreign + d.defect_dim;
  if (typeTotal > 0) {
    const types = [
      { name: '핀 벤딩', n: d.defect_pin_bend, hint: '소켓 픽업 시 그리퍼 압력 상한 점검. Robot1 모션 가속 ↓.' },
      { name: '크랙', n: d.defect_crack, hint: '실린더 푸시 압력 검토. Conv1 → Conv2 전이 충격 완화.' },
      { name: '이물질', n: d.defect_foreign, hint: '공급실린더 + 매거진 청소. 비전 검사 영역의 광원 안정성 확인.' },
      { name: '치수 편차', n: d.defect_dim, hint: '사출/공급 로트 점검. V2 임계값 D300 분류 코드 점검.' },
    ];
    const top = types.filter((t) => t.n > 0).sort((a, b) => b.n - a.n)[0];
    if (top && top.n / typeTotal >= 0.4) {
      out.push({
        severity: 'medium',
        title: `Vision2 불량 유형 — "${top.name}" 우세`,
        detail: `핀벤딩 ${d.defect_pin_bend} · 크랙 ${d.defect_crack} · 이물질 ${d.defect_foreign} · 치수 ${d.defect_dim}`,
        hint: top.hint,
      });
    }
  }

  // 3) 보충 루프 빈도
  if (totalProduced >= 20 && d.supplement_runs / Math.max(1, totalProduced) >= 0.15) {
    out.push({
      severity: 'medium',
      title: `보충 루프 발생률 ${((d.supplement_runs / totalProduced) * 100).toFixed(1)}%`,
      detail: `${totalProduced}건 중 ${d.supplement_runs}회 보충 트레이 사용`,
      hint: '보충 루프가 잦을수록 사이클 시간이 약 +22초 증가. Vision2 임계값 / Robot1 정확도 우선 점검.',
    });
  }

  // 4) 전반적 불량률
  if (totalProduced >= 30) {
    if (overallDefectRate >= 10) {
      out.unshift({
        severity: 'high',
        title: `⚠ 전체 불량률 ${overallDefectRate.toFixed(1)}% (목표 5% 이하)`,
        detail: `누적 ${totalProduced}건 중 ${totalNg}건 불량.`,
        hint: '상위 단계부터 순서대로 점검: Vision1 → Vision2 → 로드셀.',
      });
    } else if (overallDefectRate >= 5) {
      out.unshift({
        severity: 'medium',
        title: `전체 불량률 ${overallDefectRate.toFixed(1)}% (개선 여지 있음)`,
        detail: `누적 ${totalProduced}건 중 ${totalNg}건 불량.`,
        hint: '비전 임계값 미세조정 + 매일 로드셀 영점 보정 권장.',
      });
    }
  }

  return out.length > 0 ? out : [{
    severity: 'low',
    title: '안정 운영 중',
    detail: '특이 패턴 미감지.',
    hint: '주기 점검 — 카메라 렌즈, 그리퍼 패드, 컨베이어 벨트.',
  }];
};

// ────────────────────────────────────────────────────────────
// 메인 페이지
// ────────────────────────────────────────────────────────────
const DashboardPage = () => {
  const { io, defects, activeOrder, summary, orderPct } = useFactoryDashboard();
  const suggestions = useMemo(() => computeSuggestions(defects, summary.total), [defects, summary.total]);

  return (
    <div className="space-y-5 animate-fade-in">

      {/* 종합 KPI */}
      <div className="card-industrial">
        <div className="flex items-center gap-3 mb-5">
          <div className="p-2 rounded-lg bg-primary/10 border border-primary/20">
            <Factory className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="text-base font-semibold">공장 종합 현황 (v2.0)</h2>
            <p className="text-xs text-muted-foreground">실시간 누적 카운터 · 최근 갱신 {io ? new Date(io.updated_at).toLocaleTimeString('ko-KR') : '-'}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
          <div className="p-4 rounded-lg border border-success/30 bg-success/5">
            <div className="flex items-center gap-2 mb-1">
              <TrendingUp className="w-4 h-4 text-success" />
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">정상 누적 (D102)</p>
            </div>
            <p className="text-3xl font-bold font-mono text-success">{summary.ok.toLocaleString()}</p>
          </div>

          <div className="p-4 rounded-lg border border-destructive/30 bg-destructive/5">
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle className="w-4 h-4 text-destructive" />
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">불량 누적 (D103)</p>
            </div>
            <p className="text-3xl font-bold font-mono text-destructive">{summary.ng.toLocaleString()}</p>
          </div>

          <div className="p-4 rounded-lg border border-warning/30 bg-warning/5">
            <div className="flex items-center gap-2 mb-1">
              <Activity className="w-4 h-4 text-warning" />
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">불량률</p>
            </div>
            <p className="text-3xl font-bold font-mono text-warning">{summary.rate.toFixed(2)}%</p>
            <p className="text-[10px] text-muted-foreground mt-1">총 생산 {summary.total.toLocaleString()}개 기준</p>
          </div>

          <div className="p-4 rounded-lg border border-accent/30 bg-accent/5">
            <div className="flex items-center gap-2 mb-1">
              <Coins className="w-4 h-4 text-accent" />
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">누적 매출 (D118)</p>
            </div>
            <p className="text-2xl font-bold font-mono text-accent">
              ₩ {Number(io?.d118_total_price ?? 0).toLocaleString()}
            </p>
            <p className="text-[10px] text-muted-foreground mt-1">
              단가 ₩ {Number(io?.d116_unit_price ?? 0).toLocaleString()}
            </p>
          </div>
        </div>

        {activeOrder && (
          <div className="p-3 rounded-lg border border-border bg-secondary/40">
            <div className="flex items-center gap-2 text-xs">
              <ClipboardList className="w-3.5 h-3.5 text-muted-foreground" />
              <span className="font-semibold">{activeOrder.product_type}</span>
              <span className="text-muted-foreground">
                · {(activeOrder.produced_qty ?? 0).toLocaleString()} / {(activeOrder.target_qty ?? 0).toLocaleString()}
              </span>
              <span className="ml-auto text-muted-foreground">{orderPct.toFixed(0)}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-secondary mt-2 overflow-hidden">
              <div className="h-full bg-primary transition-all" style={{ width: `${orderPct}%` }} />
            </div>
          </div>
        )}
      </div>

      {/* 단계별 NG 분포 */}
      {defects && (
        <div className="card-industrial">
          <div className="flex items-center gap-2 mb-3">
            <Sparkles className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-widest">단계별 불량 분포</h3>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
            <NgCard icon={<Camera className="w-3.5 h-3.5" />} label="Vision1 (배치)" count={defects.ng_v1_count} />
            <NgCard icon={<ScanLine className="w-3.5 h-3.5" />} label="Vision2 (정밀)" count={defects.ng_v2_count} />
            <NgCard icon={<Activity className="w-3.5 h-3.5" />} label="로드셀 (무게)" count={defects.ng_loadcell_count} />
            <NgCard icon={<Bot className="w-3.5 h-3.5" />} label="Robot1 / 2 / 3" count={defects.ng_robot1_count + defects.ng_robot2_count + defects.ng_robot3_count} />
          </div>

          <div className="text-xs text-muted-foreground">
            세부 유형 (V2): 핀벤딩 <strong className="text-foreground">{defects.defect_pin_bend}</strong> ·
            크랙 <strong className="text-foreground">{defects.defect_crack}</strong> ·
            이물질 <strong className="text-foreground">{defects.defect_foreign}</strong> ·
            치수 <strong className="text-foreground">{defects.defect_dim}</strong> ·
            (legacy) 스크래치 {defects.defect_scratch} · 나사풀림 {defects.defect_screw}
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            보충 루프 발생: <strong className="text-foreground">{defects.supplement_runs}</strong>회
          </div>
        </div>
      )}

      {/* 디지털 트윈 — 개선 제안 엔진 */}
      <div className="card-industrial border-l-4 border-l-primary/60">
        <div className="flex items-center gap-2 mb-3">
          <Lightbulb className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-medium text-primary uppercase tracking-widest">디지털 트윈 — 개선 제안</h3>
          <span className="ml-auto text-[10px] text-muted-foreground">규칙 기반 · 실시간</span>
        </div>

        <div className="space-y-3">
          {suggestions.map((s, i) => (
            <SuggestionCard key={i} {...s} />
          ))}
        </div>

        <p className="text-[10px] text-muted-foreground mt-3 leading-relaxed">
          ※ 본 제안은 누적 NG 카운터(공정별 / 유형별)와 보충 루프 빈도를 기반으로 산출됩니다. PLC가 새 데이터를 송신할 때마다 자동 갱신.
        </p>
      </div>
    </div>
  );
};

// ────────────────────────────────────────────────────────────
// Sub Components
// ────────────────────────────────────────────────────────────
const NgCard = ({ icon, label, count }: { icon: React.ReactNode; label: string; count: number }) => (
  <div className={`p-3 rounded-lg border ${count > 0 ? 'border-destructive/30 bg-destructive/5' : 'border-border bg-secondary/30'}`}>
    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground mb-1">
      {icon}
      <span className="uppercase tracking-wider">{label}</span>
    </div>
    <p className={`text-xl font-bold font-mono ${count > 0 ? 'text-destructive' : 'text-muted-foreground'}`}>{count}</p>
  </div>
);

const SuggestionCard = ({ severity, title, detail, hint }: Suggestion) => {
  const palette =
    severity === 'high'   ? 'border-destructive/50 bg-destructive/5'
  : severity === 'medium' ? 'border-warning/50 bg-warning/5'
                          : 'border-success/40 bg-success/5';
  const sevLabel =
    severity === 'high'   ? <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-destructive/15 text-destructive border border-destructive/30">HIGH</span>
  : severity === 'medium' ? <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-warning/15 text-warning border border-warning/30">MED</span>
                          : <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-success/15 text-success border border-success/30">LOW</span>;
  return (
    <div className={`p-3 rounded-lg border ${palette}`}>
      <div className="flex items-center gap-2 mb-1">
        {sevLabel}
        <span className="text-sm font-semibold">{title}</span>
      </div>
      <p className="text-xs text-muted-foreground mb-1">{detail}</p>
      {hint && (
        <p className="text-xs text-foreground">
          <span className="text-primary font-medium">↳ 점검 포인트: </span>
          {hint}
        </p>
      )}
    </div>
  );
};

export default DashboardPage;
