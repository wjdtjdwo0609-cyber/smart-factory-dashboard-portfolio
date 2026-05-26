import { lazy, Suspense } from 'react';
import {
  AlertTriangle, Radio, CircleDot, Loader2, Cpu, Camera, Cog, Bot, Layers,
  Factory, ArrowDown, Power, Square, RotateCcw, Box, ScanLine, CheckCircle2, XCircle, Coins,
} from 'lucide-react';
import ActiveOrderBanner from '@/components/ActiveOrderBanner';
import LoadCellLiveCard from '@/components/loadcell/LoadCellLiveCard';
import { useIoStatus } from '@/contexts/factory-operations/presentation/useIoStatus';

// 3D viewer is heavy (Three.js + URDF + meshes). Lazy-load so the rest of the
// page paints immediately and only users who actually land on this page pay for it.
const Indy7Viewer = lazy(() => import('@/components/factory-3d/Indy7Viewer'));

// ────────────────────────────────────────────────────────────
// 표시용 헬퍼 컴포넌트
// ────────────────────────────────────────────────────────────
const Led = ({ on, color = 'primary' }: { on: boolean; color?: 'primary' | 'success' | 'warning' | 'destructive' | 'accent' }) => {
  const cls = on
    ? color === 'success'  ? 'bg-success animate-pulse-glow'
    : color === 'warning'  ? 'bg-warning animate-pulse-glow'
    : color === 'destructive' ? 'bg-destructive animate-pulse-glow'
    : color === 'accent'   ? 'bg-accent animate-pulse-glow'
    : 'bg-primary animate-pulse-glow'
    : 'bg-muted-foreground/15';
  return <span className={`inline-block w-2.5 h-2.5 rounded-full transition-all ${cls}`} />;
};

const IoBadge = ({ label, addr, on, variant = 'default' }: {
  label: string; addr: string; on: boolean; variant?: 'default' | 'error' | 'warning' | 'success';
}) => {
  const palette = {
    default: on ? 'border-primary/60 bg-primary/15 text-primary' : 'border-border bg-secondary/40 text-muted-foreground',
    error: on ? 'border-destructive bg-destructive/15 text-destructive' : 'border-border bg-secondary/40 text-muted-foreground',
    warning: on ? 'border-warning bg-warning/15 text-warning' : 'border-border bg-secondary/40 text-muted-foreground',
    success: on ? 'border-success bg-success/15 text-success' : 'border-border bg-secondary/40 text-muted-foreground',
  };
  return (
    <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border transition-all duration-300 ${palette[variant]}`}>
      <CircleDot className={`w-3 h-3 ${on ? 'animate-pulse-glow' : 'opacity-40'}`} />
      <div className="flex flex-col leading-tight">
        <span className="text-xs font-medium">{label}</span>
        <span className="text-[10px] font-mono opacity-60">{addr}</span>
      </div>
    </div>
  );
};

const ConveyorBar = ({ label, addr, on, arrived }: { label: string; addr: string; on: boolean; arrived?: boolean }) => (
  <div className={`flex-1 min-w-[80px] h-12 rounded border-2 flex items-center justify-center text-xs font-mono font-medium transition-all duration-300 ${
    on ? 'border-primary/70 bg-primary/15 text-primary' : 'border-border bg-secondary/30 text-muted-foreground/60'
  }`}>
    <div className="flex flex-col items-center leading-tight">
      <span className="font-semibold">{label}</span>
      <span className="text-[9px] opacity-70">{addr}</span>
    </div>
    {on && (
      <div className="ml-2 flex gap-0.5">
        {[0,1,2].map(i => (
          <div key={i} className="w-1 h-1 rounded-full bg-primary animate-pulse-glow" style={{ animationDelay: `${i * 0.25}s` }} />
        ))}
      </div>
    )}
    {arrived && (
      <span className="ml-2 text-[10px] text-accent">●</span>
    )}
  </div>
);

const StepPill = ({ id, label, active, branch }: { id: string; label: string; active: boolean; branch?: 'OK'|'NG' }) => {
  const branchCls =
    branch === 'OK' ? 'border-success/60 bg-success/10 text-success'
    : branch === 'NG' ? 'border-destructive/60 bg-destructive/10 text-destructive'
    : '';
  return (
    <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-all whitespace-nowrap ${
      active ? 'border-primary bg-primary/15 text-primary shadow-sm' : `border-border bg-secondary/30 text-muted-foreground ${branchCls}`
    }`}>
      <span className="font-mono text-[10px] opacity-70">{id}</span>
      <span>{label}</span>
    </div>
  );
};

// ────────────────────────────────────────────────────────────
// 메인 페이지
// ────────────────────────────────────────────────────────────
const FactoryLayoutPage = () => {
  const { io, total } = useIoStatus();

  if (!io) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-6 h-6 text-muted-foreground animate-spin" />
      </div>
    );
  }

  const hasEmergency = io.x010_emergency;
  const hasAlarm = io.m500_hmi_alarm;
  const branch = io.branch_route as 'NONE' | 'OK' | 'NG';
  const step = io.current_step;

  const steps: { id: string; label: string }[] = [
    { id: 'STEP 1', label: '자재 공급' },
    { id: 'STEP 2', label: 'Robot1 배치' },
    { id: 'STEP 3', label: 'Vision1' },
    { id: 'STEP 4', label: 'Vision2 양품/불량 판정' },
    { id: 'STEP 5', label: branch === 'NG' ? '5B Robot2 불량품 제거' : '5A Robot3 적재' },
    { id: 'STEP 6', label: '사이클 종료' },
  ];

  return (
    <div className="space-y-5 animate-fade-in">

      <ActiveOrderBanner accent="border-primary/60" />

      {/* 로드셀 디지털 트윈 — Arduino UNO Q + HX711 라이브 게이지 + 판정 */}
      <LoadCellLiveCard />

      {/* 비상정지 / HMI 알람 배너 */}
      {(hasEmergency || hasAlarm) && (
        <div className="card-industrial border-2 border-destructive/50 bg-destructive/5 animate-data-update">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-lg bg-destructive/20">
              <AlertTriangle className="w-6 h-6 text-destructive" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-destructive">
                {hasEmergency ? '🚨 비상정지 활성 (X2)' : '⚠️ HMI 알람 (M500)'}
              </h3>
              <p className="text-sm text-destructive/70">
                {hasEmergency ? '전체 출력이 차단되었습니다. 현장을 확인하세요.' : '부저 / 알람이 발생했습니다.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 시스템 상태 (마스터 + 운전 버튼) */}
      <div className="card-industrial">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 rounded-lg bg-primary/10 border border-primary/20">
            <Radio className="w-5 h-5 text-primary" />
          </div>
          <span className="text-sm font-medium text-muted-foreground uppercase tracking-widest">시스템 상태</span>
          <span className="ml-auto text-xs text-muted-foreground">
            {new Date(io.updated_at).toLocaleString('ko-KR')}
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <IoBadge label="시스템 가동" addr="M0" on={io.m0_system_run || io.m10_system_start} variant="success" />
          <IoBadge label="시작 PB" addr="X0" on={io.x0_start_button} />
          <IoBadge label="정지 PB" addr="X1" on={io.x1_stop_button} variant="warning" />
          <IoBadge label="비상정지" addr="X2 (NC)" on={io.x010_emergency} variant="error" />
          <IoBadge label="HMI 알람" addr="M500" on={io.m500_hmi_alarm} variant="error" />
        </div>
      </div>

      {/* STEP 진행 표시 */}
      <div className="card-industrial">
        <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-widest mb-3">공정 단계 (현재 STEP {step})</h3>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {steps.map((s, i) => (
            <div key={s.id} className="flex items-center gap-2">
              <StepPill
                id={s.id}
                label={s.label}
                active={step === i + 1}
                branch={s.id === 'STEP 5' && branch !== 'NONE' ? branch : undefined}
              />
              {i < steps.length - 1 && <span className="text-muted-foreground/40">→</span>}
            </div>
          ))}
        </div>
        {branch !== 'NONE' && (
          <p className={`mt-3 text-xs font-medium ${branch === 'OK' ? 'text-success' : 'text-destructive'}`}>
            {branch === 'OK' ? '✓ 정상 루트 (M100 SET)' : '✗ 불량 루트 (M200 SET) — Step_NG = ' + io.m400_step_ng}
          </p>
        )}
      </div>

      {/* 컨베이어 6대 */}
      <div className="card-industrial">
        <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-widest mb-3">컨베이어 라인 (CONV 1~6)</h3>
        <div className="flex items-center gap-1.5 flex-wrap">
          <ConveyorBar label="C1" addr="Y120" on={io.y030_conv1} arrived={io.x004_conv1_arrival} />
          <span className="text-muted-foreground/30">▶</span>
          <ConveyorBar label="C2" addr="Y220" on={io.y031_conv2} />
          <span className="text-muted-foreground/30">▶</span>
          <ConveyorBar label="C3" addr="Y320" on={io.y032_conv3} arrived={io.x005_conv3_arrival} />
          <span className="text-muted-foreground/30">▶</span>
          <ConveyorBar label="C4" addr="Y420" on={io.y033_conv4} arrived={io.x006_conv4_arrival} />
          <span className="text-muted-foreground/30">▶</span>
          <ConveyorBar label="C5" addr="Y520" on={io.y034_conv5} />
          <span className="text-muted-foreground/30">▶</span>
          <ConveyorBar label="C6 (공급)" addr="Y20" on={io.y035_conv6} />
        </div>
        <p className="text-[11px] text-muted-foreground mt-2">
          C1 → C2 → C3 → (정상: C4·C5·C6 / 불량: C3에서 R2 제거 후 보충 루프)
        </p>
      </div>

      {/* 공정 블록 (Supply / Robot1+V1 / V2 / Branch / Loadcell+Elevator) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* STEP 1 SUPPLY */}
        <div className="card-industrial border-l-4 border-l-accent/60">
          <div className="flex items-center gap-2 mb-3">
            <Box className="w-4 h-4 text-accent" />
            <h4 className="text-sm font-semibold">STEP 1 — 자재 공급 (PLC1)</h4>
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <IoBadge label="실린더 전진" addr="Y150" on={io.y020_supply_cylinder} />
              <span className="text-muted-foreground/40">→</span>
              <IoBadge label="전진 완료" addr="X110" on={io.x007_cyl_fwd_done} variant="success" />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <IoBadge label="실린더 후진" addr="Y151" on={io.y_cyl_rev} />
              <span className="text-muted-foreground/40">→</span>
              <IoBadge label="후진 완료" addr="X111" on={io.x008_cyl_rev_done} variant="success" />
            </div>
          </div>
        </div>

        {/* STEP 2-3 R1 + V1 */}
        <div className="card-industrial border-l-4 border-l-primary/60">
          <div className="flex items-center gap-2 mb-3">
            <Bot className="w-4 h-4 text-primary" />
            <h4 className="text-sm font-semibold">STEP 2-3 — Robot1 + Vision1 (PLC2)</h4>
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <IoBadge label="Robot1 기동" addr="Y250" on={io.y040_robot1} />
              <span className="text-muted-foreground/40">→</span>
              <IoBadge label="R1 완료 (M10)" addr="X210" on={io.x013_robot1_done} variant="success" />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Camera className="w-3 h-3 text-warning" />
              <IoBadge label="V1 정상 (M20)" addr="X213" on={io.m20_v1_ok} variant="success" />
              <IoBadge label="V1 불량 (M21)" addr="X214" on={io.m21_v1_ng} variant="error" />
            </div>
          </div>
        </div>

        {/* STEP 4 V2 */}
        <div className="card-industrial border-l-4 border-l-warning/60">
          <div className="flex items-center gap-2 mb-3">
            <ScanLine className="w-4 h-4 text-warning" />
            <h4 className="text-sm font-semibold">STEP 4 — Vision2 양품/불량 판정 (PLC3)</h4>
          </div>
          <div className="space-y-2">
            {/* 판정 결과 배너 — 양품이면 5A 적재, 불량이면 Robot2 제거(5B) */}
            <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border-2 text-sm font-semibold ${
              io.x016_v2_ok
                ? 'border-success/60 bg-success/10 text-success'
                : io.x017_v2_ng
                  ? 'border-destructive/60 bg-destructive/10 text-destructive animate-pulse-glow'
                  : 'border-border bg-secondary/30 text-muted-foreground'
            }`}>
              {io.x016_v2_ok ? (
                <><CheckCircle2 className="w-4 h-4" /> 양품 판정 → 정상 루트 (STEP 5A 적재)</>
              ) : io.x017_v2_ng ? (
                <><XCircle className="w-4 h-4" /> 불량 판정 → Robot2 제거 대상 (STEP 5B)</>
              ) : (
                <><ScanLine className="w-4 h-4" /> 검사 대기 — 제품 진입 시 판정</>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <IoBadge label="V2 정상 (X016)" addr="X311" on={io.x016_v2_ok} variant="success" />
              <IoBadge label="V2 불량 (X017)" addr="X312" on={io.x017_v2_ng} variant="error" />
            </div>
            {io.x017_v2_ng && (
              <div className="text-xs text-destructive font-mono">
                불량 좌표 D400 = {io.d400_bad_idx} · 유형 D300 = {[
                  '없음','핀벤딩','크랙','이물질','치수편차'
                ][io.d300_defect_type] ?? io.d300_defect_type}
              </div>
            )}
          </div>
        </div>

        {/* STEP 5B Robot2 + 보충루프 */}
        <div className={`card-industrial border-l-4 ${branch === 'NG' ? 'border-l-destructive ring-1 ring-destructive/30' : 'border-l-destructive/40 opacity-80'}`}>
          <div className="flex items-center gap-2 mb-3">
            <RotateCcw className="w-4 h-4 text-destructive" />
            <h4 className="text-sm font-semibold">STEP 5B — Robot2 불량품 제거 / 보충 루프 (PLC4)</h4>
          </div>
          <div className="space-y-2">
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Vision2가 <span className="text-destructive font-medium">불량</span> 판정한 제품을 Robot2가 라인에서 제거 → 보충 트레이 투입 후 재검사 루프.
            </p>
            {branch === 'NG' && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg border-2 border-destructive/60 bg-destructive/10 text-destructive text-sm font-semibold animate-pulse-glow">
                <RotateCcw className="w-4 h-4" /> 불량품 제거 진행 중 (불량 루트 활성)
              </div>
            )}
            <div className="flex items-center gap-2 flex-wrap">
              <IoBadge label="Robot2 기동" addr="Y450/Y451" on={io.y041_robot2} variant="warning" />
              <IoBadge label="R2 완료 (M11)" addr="X410" on={io.x014_robot2_done} variant="success" />
            </div>
            <div className="flex items-center gap-2 flex-wrap text-[11px]">
              <span className={`px-2 py-0.5 rounded font-mono border ${io.m400_step_ng > 0 ? 'border-destructive/50 bg-destructive/10 text-destructive' : 'border-border'}`}>
                Step_NG = {io.m400_step_ng}
              </span>
              {io.m410_supplement && (
                <span className="px-2 py-0.5 rounded font-mono border border-purple-500/50 bg-purple-500/10 text-purple-400">
                  보충 트레이 ON
                </span>
              )}
            </div>
          </div>
        </div>

        {/* STEP 5A R3 + 로드셀 */}
        <div className={`card-industrial border-l-4 ${branch === 'OK' ? 'border-l-success ring-1 ring-success/30' : 'border-l-success/40 opacity-80'}`}>
          <div className="flex items-center gap-2 mb-3">
            <Cog className="w-4 h-4 text-success" />
            <h4 className="text-sm font-semibold">STEP 5A — Robot3 + 로드셀 (PLC5)</h4>
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <IoBadge label="스토퍼 상승" addr="Y530" on={io.y_stopper_up} />
              <IoBadge label="상승 완료" addr="X506" on={io.x010_stopper_up_done} variant="success" />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <IoBadge label="Robot3 기동" addr="Y550" on={io.y042_robot3} />
              <IoBadge label="R3 완료 (M12)" addr="X510" on={io.x015_robot3_done} variant="success" />
              <IoBadge label="로드셀 (X018)" addr="X520" on={io.x018_loadcell_done} variant="success" />
            </div>
            <div className="flex items-center gap-3 mt-2">
              <div className={`px-3 py-2 rounded-lg border-2 transition-all ${
                io.d502_weight_g > 0 ? 'border-accent/40 bg-accent/10' : 'border-border bg-secondary/30'
              }`}>
                <p className="text-[10px] text-muted-foreground">실측 D502</p>
                <p className="text-lg font-bold font-mono text-accent">
                  {Number(io.d502_weight_g || io.d200_weight).toFixed(1)}<span className="text-xs ml-1">g</span>
                </p>
              </div>
              {io.d504_weight_expected > 0 && (
                <div className="px-3 py-2 rounded-lg border border-border bg-secondary/30">
                  <p className="text-[10px] text-muted-foreground">예상 D504</p>
                  <p className="text-sm font-mono">{Number(io.d504_weight_expected).toFixed(1)}g</p>
                </div>
              )}
              {io.d506_weight_tolerance > 0 && (
                <div className="px-3 py-2 rounded-lg border border-border bg-secondary/30">
                  <p className="text-[10px] text-muted-foreground">허용 ±D506</p>
                  <p className="text-sm font-mono">{Number(io.d506_weight_tolerance).toFixed(1)}g</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* STEP 5A-3 엘리베이터 */}
        <div className={`card-industrial border-l-4 ${branch === 'OK' ? 'border-l-accent' : 'border-l-accent/40 opacity-80'}`}>
          <div className="flex items-center gap-2 mb-3">
            <Layers className="w-4 h-4 text-accent" />
            <h4 className="text-sm font-semibold">STEP 5A-3 — 엘리베이터 적재 (PLC6)</h4>
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <IoBadge label="서브모터" addr="Y650" on={io.y_submotor || io.y050_elevator} />
              <IoBadge label="위치 도달 (X009)" addr="X621" on={io.x009_submotor_pos} variant="success" />
            </div>
            <div className="px-3 py-2 rounded-lg border border-border bg-secondary/30 inline-block">
              <p className="text-[10px] text-muted-foreground">엘리베이터 현재 단 D610</p>
              <p className="text-base font-bold font-mono text-accent">{io.d610_elev_pos}</p>
            </div>
          </div>
        </div>
      </div>

      {/* 3D 로봇 셀 — Indy7 3대 시각화 */}
      <div className="card-industrial">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-widest">3D 로봇 셀 (Indy7 x 3)</h3>
          <span className="text-[10px] text-muted-foreground font-mono">URDF · Neuromeka</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { id: 1, label: 'Robot 1 — 투입',     address: 'Y040', signal: io.y040_robot1, pose: [0,     -0.2,  0.6,  0, 0.7,  0] },
            { id: 2, label: 'Robot 2 — 불량 제거', address: 'Y041', signal: io.y041_robot2, pose: [0.6,  -0.4,  0.9,  0, 0.5,  0] },
            { id: 3, label: 'Robot 3 — 적재',     address: 'Y042', signal: io.y042_robot3, pose: [-0.4, -0.3,  1.0,  0, 0.6,  0] },
          ].map((r) => (
            <div key={r.address} className={`rounded-lg border overflow-hidden transition-all duration-300 ${
              r.signal ? 'border-primary/60 bg-primary/5 glow-primary' : 'border-border bg-secondary/10'
            }`}>
              <div className="flex items-center justify-between px-3 py-2 border-b border-border/50 bg-black/20">
                <div className="flex items-center gap-2">
                  <CircleDot className={`w-3 h-3 ${r.signal ? 'text-primary animate-pulse-glow' : 'text-muted-foreground/40'}`} />
                  <span className="text-xs font-medium">{r.label}</span>
                </div>
                <span className="text-[10px] font-mono text-muted-foreground">{r.address}</span>
              </div>
              <Suspense fallback={
                <div className="h-[280px] flex items-center justify-center text-muted-foreground text-xs">
                  <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading 3D...
                </div>
              }>
                <Indy7Viewer robotId={r.id} joints={r.pose} active={r.signal} height={280} />
              </Suspense>
            </div>
          ))}
        </div>
      </div>

      {/* SCADA 카드 (정상/불량/가격) */}
      <div className="card-industrial">
        <div className="flex items-center gap-2 mb-3">
          <Factory className="w-4 h-4 text-pink-400" />
          <h3 className="text-sm font-medium text-pink-400 uppercase tracking-widest">SCADA 카드 (M300/M301 + 가격)</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className={`p-4 rounded-lg border-2 transition-all ${io.m300_scada_ok ? 'border-success/60 bg-success/10 animate-pulse-glow' : 'border-border bg-secondary/30'}`}>
            <div className="flex items-center gap-2 mb-1">
              <CheckCircle2 className={`w-4 h-4 ${io.m300_scada_ok ? 'text-success' : 'text-muted-foreground'}`} />
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">STATUS · M300</p>
            </div>
            <p className={`text-2xl font-bold font-mono ${io.m300_scada_ok ? 'text-success' : 'text-muted-foreground'}`}>
              {io.m300_scada_ok ? '정상 ✓' : '대기'}
            </p>
          </div>

          <div className="p-4 rounded-lg border-2 border-warning/30 bg-warning/5">
            <div className="flex items-center gap-2 mb-1">
              <Coins className="w-4 h-4 text-warning" />
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">PRICE · D116/D118</p>
            </div>
            <p className="text-2xl font-bold font-mono text-warning">
              ₩ {Number(io.d116_unit_price ?? io.unit_price ?? 0).toLocaleString()}
            </p>
            <p className="text-[10px] text-muted-foreground mt-1">
              누적 매출 ₩ {Number(io.d118_total_price ?? 0).toLocaleString()}
            </p>
          </div>

          <div className={`p-4 rounded-lg border-2 transition-all ${io.m301_scada_ng ? 'border-destructive/60 bg-destructive/10 animate-pulse-glow' : 'border-border bg-secondary/30'}`}>
            <div className="flex items-center gap-2 mb-1">
              <XCircle className={`w-4 h-4 ${io.m301_scada_ng ? 'text-destructive' : 'text-muted-foreground'}`} />
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">NG · M301</p>
            </div>
            <p className={`text-2xl font-bold font-mono ${io.m301_scada_ng ? 'text-destructive' : 'text-muted-foreground'}`}>
              {io.m301_scada_ng ? '불량 ✗' : '대기'}
            </p>
          </div>
        </div>
      </div>

      {/* D 레지스터 카운터 */}
      <div className="card-industrial">
        <div className="flex items-center gap-2 mb-3">
          <Cpu className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-widest">생산 카운터 (D 레지스터)</h3>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="p-3 rounded-lg border border-border bg-secondary/30">
            <p className="text-[10px] text-muted-foreground">목표 (D100)</p>
            <p className="text-xl font-bold font-mono">{(io.d100_target_qty ?? 0).toLocaleString()}</p>
          </div>
          <div className="p-3 rounded-lg border border-border bg-secondary/30">
            <p className="text-[10px] text-muted-foreground">잔량 (D101)</p>
            <p className="text-xl font-bold font-mono text-warning">{(io.d101_current_qty ?? 0).toLocaleString()}</p>
          </div>
          <div className="p-3 rounded-lg border border-success/30 bg-success/5">
            <p className="text-[10px] text-muted-foreground">정상 (D102)</p>
            <p className="text-xl font-bold font-mono text-success">{(total.ok ?? 0).toLocaleString()}</p>
          </div>
          <div className="p-3 rounded-lg border border-destructive/30 bg-destructive/5">
            <p className="text-[10px] text-muted-foreground">불량 (D103)</p>
            <p className="text-xl font-bold font-mono text-destructive">{(total.ng ?? 0).toLocaleString()}</p>
          </div>
          <div className="p-3 rounded-lg border border-warning/30 bg-warning/5">
            <p className="text-[10px] text-muted-foreground">불량률</p>
            <p className="text-xl font-bold font-mono text-warning">{total.defectRate.toFixed(2)}%</p>
          </div>
        </div>
        {io.d104_cycle_ms > 0 && (
          <p className="text-[11px] text-muted-foreground mt-2">
            직전 사이클 {io.d104_cycle_ms}ms · 제품 코드 {io.d112_product_type} · 소켓 {io.d114_socket_count}개
          </p>
        )}
      </div>

      {/* I/O 매트릭스 (선택적 상세) */}
      <div className="card-industrial">
        <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-widest mb-3">I/O 매트릭스</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-1 text-xs">
          {[
            // X 입력
            { addr: 'X0', desc: '시작 PB', val: io.x0_start_button },
            { addr: 'X1', desc: '정지 PB', val: io.x1_stop_button },
            { addr: 'X2', desc: '비상정지', val: io.x010_emergency, err: true },
            { addr: 'X4', desc: '리셋', val: io.x4_reset_button },
            { addr: 'X004', desc: 'CONV1 도착', val: io.x004_conv1_arrival },
            { addr: 'X005', desc: 'CONV3 도착', val: io.x005_conv3_arrival },
            { addr: 'X006', desc: 'CONV4 도착', val: io.x006_conv4_arrival },
            { addr: 'X007', desc: '실린더 전진완', val: io.x007_cyl_fwd_done },
            { addr: 'X008', desc: '실린더 후진완', val: io.x008_cyl_rev_done },
            { addr: 'X009', desc: '서브모터 위치', val: io.x009_submotor_pos },
            { addr: 'X010', desc: '스토퍼 상승완', val: io.x010_stopper_up_done },
            { addr: 'X011', desc: '스토퍼 하강완', val: io.x011_stopper_down_done },
            { addr: 'X012', desc: '공정 진입', val: io.x012_process_entry },
            { addr: 'X013', desc: 'R1 완료 (M10)', val: io.x013_robot1_done },
            { addr: 'X014', desc: 'R2 완료 (M11)', val: io.x014_robot2_done },
            { addr: 'X015', desc: 'R3 완료 (M12)', val: io.x015_robot3_done },
            { addr: 'X016', desc: 'V2 정상', val: io.x016_v2_ok },
            { addr: 'X017', desc: 'V2 불량', val: io.x017_v2_ng, err: true },
            { addr: 'X018', desc: '로드셀 완료', val: io.x018_loadcell_done },
            // M 메모리
            { addr: 'M0',  desc: '시스템 가동', val: io.m0_system_run },
            { addr: 'M20', desc: 'V1 정상', val: io.m20_v1_ok },
            { addr: 'M21', desc: 'V1 불량', val: io.m21_v1_ng, err: true },
            { addr: 'M100', desc: '정상 루트', val: io.m100_route_ok },
            { addr: 'M200', desc: '불량 루트', val: io.m200_route_ng, err: true },
            { addr: 'M300', desc: 'SCADA 정상', val: io.m300_scada_ok },
            { addr: 'M301', desc: 'SCADA 불량', val: io.m301_scada_ng, err: true },
            { addr: 'M410', desc: '보충 플래그', val: io.m410_supplement },
          ].map((r) => (
            <div key={r.addr} className="flex items-center justify-between gap-2 py-1 border-b border-border/30">
              <div className="flex items-center gap-2 min-w-0">
                <Led on={r.val} color={r.err ? 'destructive' : 'primary'} />
                <span className="font-mono text-accent text-[11px]">{r.addr}</span>
                <span className="text-muted-foreground truncate">{r.desc}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};

export default FactoryLayoutPage;
