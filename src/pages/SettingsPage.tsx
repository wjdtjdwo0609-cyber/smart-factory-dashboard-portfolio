import { toast } from 'sonner';
import {
  Settings, Save, RotateCcw, Loader2, AlertTriangle,
  Network, Activity, Cpu, Power, Wifi, WifiOff, Palette,
} from 'lucide-react';
import {
  useBridgeOnline,
  useBridgeSettings,
  useProductLabels,
} from '@/contexts/bridge-configuration';

// ──────────────────────────────────────────────
//  컴포넌트
// ──────────────────────────────────────────────

const SettingsPage = () => {
  const {
    savedSettings,
    form,
    setForm,
    loading,
    saving,
    isDirty,
    save,
    restoreDefaults,
  } = useBridgeSettings();
  const bridgeOnline = useBridgeOnline();
  const {
    labels,
    setLabels,
    saving: savingLabels,
    isDirty: isLabelsDirty,
    save: saveLabels,
  } = useProductLabels();

  const blueLabel = labels.blueLabel;
  const greenLabel = labels.greenLabel;
  const setBlueLabel = (value: string) => setLabels(prev => ({ ...prev, blueLabel: value }));
  const setGreenLabel = (value: string) => setLabels(prev => ({ ...prev, greenLabel: value }));

  // ── 저장 ──
  const handleSave = async () => {
    try {
      await save();
      toast.success('설정이 저장되었습니다. 브릿지가 다음 폴링 주기에 자동 적용합니다.');
    } catch (error) {
      const message = error instanceof Error ? error.message : '알 수 없는 오류';
      toast.error('저장 실패: ' + message);
      return;
    }
  };

  const handleSaveLabels = async () => {
    try {
      await saveLabels();
      toast.success('라벨이 저장되었습니다.');
    } catch (error) {
      const message = error instanceof Error ? error.message : '알 수 없는 오류';
      toast.error(message);
      return;
    }
  };

  // ── 기본값 복원 ──
  const handleRestoreDefaults = () => {
    if (!confirm('모든 항목을 공장 기본값으로 되돌릴까요? (저장 버튼을 눌러야 적용됩니다)')) return;
    restoreDefaults();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 text-muted-foreground animate-spin" />
      </div>
    );
  }

  const lastUpdated = savedSettings
    ? new Date(savedSettings.updated_at).toLocaleString('ko-KR')
    : '-';

  return (
    <div className="space-y-6 animate-fade-in">
      {/* 헤더 */}
      <div className="card-industrial">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-accent/10 border border-accent/20">
              <Settings className="w-5 h-5 text-accent" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-foreground">설정</h2>
              <p className="text-xs text-muted-foreground">
                브릿지 / 제품 라벨 등 시스템 설정 · 마지막 수정: {lastUpdated}
              </p>
            </div>
          </div>

          {/* 브릿지 상태 뱃지 */}
          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium border ${
              bridgeOnline
                ? 'text-success border-success/30 bg-success/10'
                : 'text-destructive border-destructive/30 bg-destructive/10'
            }`}
          >
            {bridgeOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
            {bridgeOnline ? '브릿지 온라인' : '브릿지 오프라인'}
          </div>
        </div>

        {/* 안내 배너 */}
        <div className="mt-4 flex items-start gap-2 p-3 rounded-lg border border-warning/30 bg-warning/5 text-sm">
          <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
          <div className="text-muted-foreground">
            <span className="text-warning font-medium">주기 값</span>은 즉시 적용되지만,
            <span className="text-warning font-medium"> PLC IP/포트</span>나
            <span className="text-warning font-medium"> OPC UA 엔드포인트</span>를 바꾸면
            브릿지가 자동으로 재연결합니다 (약 2~5초 소요).
          </div>
        </div>
      </div>

      {/* 제품 색상 라벨 */}
      <SectionCard
        icon={<Palette className="w-4 h-4 text-primary" />}
        title="제품 색상 라벨"
        description="대시보드에 표시되는 이름만 바뀝니다. PLC D 주소 (D20=파란색, D21=초록색, D22=불량) 매핑은 그대로 유지됩니다."
      >
        <Field label="파란색 라벨" hint="D20 카운터의 표시 이름">
          <input
            type="text"
            value={blueLabel}
            onChange={(e) => setBlueLabel(e.target.value)}
            className={inputCls}
            placeholder="Blue"
          />
        </Field>
        <Field label="초록색 라벨" hint="D21 카운터의 표시 이름">
          <input
            type="text"
            value={greenLabel}
            onChange={(e) => setGreenLabel(e.target.value)}
            className={inputCls}
            placeholder="Green"
          />
        </Field>
        <div className="flex items-center justify-end gap-3 pt-1">
          {isLabelsDirty && (
            <span className="text-xs text-warning">저장되지 않은 변경사항이 있습니다</span>
          )}
          <button
            onClick={handleSaveLabels}
            disabled={!isLabelsDirty || savingLabels}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:brightness-110 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {savingLabels ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            라벨 저장
          </button>
        </div>
      </SectionCard>

      {/* PLC 접속 */}
      <SectionCard
        icon={<Network className="w-4 h-4 text-primary" />}
        title="PLC 접속 (MC Protocol)"
        description="실제 PLC의 Ethernet 모듈 IP / GX Simulator3 가상 이더넷 포트"
      >
        <Field label="IP 주소" hint="예: 192.168.1.10  ·  시뮬레이터: 127.0.0.1">
          <input
            type="text"
            value={form.plc_ip}
            onChange={(e) => setForm({ ...form, plc_ip: e.target.value })}
            className={inputCls}
            placeholder="192.168.1.10"
          />
        </Field>
        <Field label="포트" hint="MC Protocol TCP (현장 PLC: 1025 · GX Sim3: 사용자 지정)">
          <input
            type="number"
            min={1}
            max={65535}
            value={form.plc_port}
            onChange={(e) => setForm({ ...form, plc_port: parseInt(e.target.value || '0', 10) })}
            className={inputCls}
            placeholder="5000"
          />
        </Field>
      </SectionCard>

      {/* OPC UA */}
      <SectionCard
        icon={<Activity className="w-4 h-4 text-primary" />}
        title="OPC UA 서버 (Factory I/O 연동)"
        description="opcua_bridge.py 사용 시에만 적용됨. bridge.py 단독 사용 시 무시."
      >
        <Field label="엔드포인트" hint="opc.tcp://0.0.0.0:4840/... 형식">
          <input
            type="text"
            value={form.opcua_endpoint}
            onChange={(e) => setForm({ ...form, opcua_endpoint: e.target.value })}
            className={inputCls}
          />
        </Field>
        <Field label="네임스페이스 URI">
          <input
            type="text"
            value={form.opcua_namespace}
            onChange={(e) => setForm({ ...form, opcua_namespace: e.target.value })}
            className={inputCls}
          />
        </Field>
      </SectionCard>

      {/* 동기화 주기 */}
      <SectionCard
        icon={<Cpu className="w-4 h-4 text-primary" />}
        title="동기화 주기 (초)"
        description="너무 짧으면 PLC/DB 부하가 늘어납니다. 권장값을 참고하세요."
      >
        <Field label="I/O 동기 (Factory I/O ↔ PLC)" hint="권장 0.02 (= 20ms) · opcua_bridge 전용">
          <input
            type="number"
            step={0.01}
            min={0.01}
            max={5}
            value={form.io_sync_interval}
            onChange={(e) => setForm({ ...form, io_sync_interval: parseFloat(e.target.value || '0') })}
            className={inputCls}
          />
        </Field>
        <Field label="Supabase 폴링" hint="권장 1.0초 · 너무 빠르면 DB 부하↑">
          <input
            type="number"
            step={0.1}
            min={0.5}
            max={60}
            value={form.poll_interval}
            onChange={(e) => setForm({ ...form, poll_interval: parseFloat(e.target.value || '0') })}
            className={inputCls}
          />
        </Field>
        <Field label="주문 동기" hint="권장 5.0초">
          <input
            type="number"
            step={0.5}
            min={1}
            max={300}
            value={form.order_sync_interval}
            onChange={(e) => setForm({ ...form, order_sync_interval: parseFloat(e.target.value || '0') })}
            className={inputCls}
          />
        </Field>
      </SectionCard>

      {/* 동작 모드 */}
      <SectionCard
        icon={<Power className="w-4 h-4 text-primary" />}
        title="동작 모드"
        description="브릿지의 핵심 동작을 토글합니다."
      >
        <Toggle
          checked={form.use_d110_process}
          onChange={(v) => setForm({ ...form, use_d110_process: v })}
          label="D110 공정 단계 사용"
          description="ON: PLC의 D110 레지스터를 직접 읽음 · OFF: I/O 신호 기반으로 추정"
        />
        <Toggle
          checked={form.bridge_enabled}
          onChange={(v) => setForm({ ...form, bridge_enabled: v })}
          label="브릿지 활성화"
          description="OFF로 두면 브릿지가 데이터 동기화를 일시정지합니다 (Supabase 쓰기 중단)"
          danger={!form.bridge_enabled}
        />
      </SectionCard>

      {/* 액션 바 (브릿지 설정 저장) */}
      <div className="card-industrial">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <button
            onClick={handleRestoreDefaults}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-muted-foreground text-sm hover:text-foreground transition-all"
          >
            <RotateCcw className="w-4 h-4" />
            기본값 복원
          </button>

          <div className="flex items-center gap-3">
            {isDirty && (
              <span className="text-xs text-warning">저장되지 않은 변경사항이 있습니다</span>
            )}
            <button
              onClick={handleSave}
              disabled={!isDirty || saving}
              className="flex items-center gap-2 px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:brightness-110 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              브릿지 설정 저장
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ──────────────────────────────────────────────
//  서브 컴포넌트
// ──────────────────────────────────────────────

const inputCls =
  'w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm font-mono text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/50 outline-none';

interface SectionCardProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  children: React.ReactNode;
}

const SectionCard = ({ icon, title, description, children }: SectionCardProps) => (
  <div className="card-industrial">
    <div className="flex items-start gap-3 mb-4">
      <div className="p-2 rounded-lg bg-primary/10 border border-primary/20">{icon}</div>
      <div>
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
      </div>
    </div>
    <div className="space-y-3">{children}</div>
  </div>
);

interface FieldProps {
  label: string;
  hint?: string;
  children: React.ReactNode;
}

const Field = ({ label, hint, children }: FieldProps) => (
  <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-2 md:items-center">
    <div>
      <label className="text-sm font-medium text-foreground">{label}</label>
      {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
    </div>
    <div>{children}</div>
  </div>
);

interface ToggleProps {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
  danger?: boolean;
}

const Toggle = ({ checked, onChange, label, description, danger }: ToggleProps) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    className={`w-full flex items-start justify-between gap-3 p-3 rounded-lg border transition-all text-left ${
      checked
        ? danger
          ? 'border-destructive/30 bg-destructive/5'
          : 'border-primary/30 bg-primary/5'
        : 'border-border bg-secondary/50 hover:bg-secondary'
    }`}
  >
    <div>
      <div className="text-sm font-medium text-foreground">{label}</div>
      {description && <div className="text-xs text-muted-foreground mt-0.5">{description}</div>}
    </div>
    <div
      className={`relative w-10 h-6 rounded-full transition-colors shrink-0 ${
        checked ? (danger ? 'bg-destructive' : 'bg-primary') : 'bg-muted'
      }`}
    >
      <div
        className={`absolute top-0.5 w-5 h-5 rounded-full bg-background shadow-sm transition-transform ${
          checked ? 'translate-x-[18px]' : 'translate-x-0.5'
        }`}
      />
    </div>
  </button>
);

export default SettingsPage;
