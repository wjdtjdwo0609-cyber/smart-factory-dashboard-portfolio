import { Play, Square, RotateCcw } from 'lucide-react';
import { usePlcButton } from '@/hooks/use-plc-buttons';
import { usePlcInputStatuses } from '@/contexts/plc-control/presentation/usePlcInputStatuses';

const Led = ({ on, label }: { on: boolean; label: string }) => (
  <div className="flex flex-col items-center gap-1">
    <div
      className={`w-3 h-3 rounded-full border transition-all duration-200 ${
        on
          ? 'bg-success border-success shadow-[0_0_8px_hsl(var(--success))] animate-pulse-glow'
          : 'bg-muted/40 border-border'
      }`}
    />
    <span className={`text-[9px] font-mono leading-none ${on ? 'text-success' : 'text-muted-foreground/60'}`}>
      {label}
    </span>
  </div>
);

/**
 * Start / Stop / Reset PLC 제어 버튼 패널.
 *
 * 클릭 시 해당 X 비트 (X00 / X01 / X04) 를 펄스로 ON.
 * 옆의 LED 는 PLC 의 실제 X 입력 (x0/x1/x4_status) 을 realtime 구독으로 표시.
 */
export default function PlcControlButtons() {
  const start = usePlcButton('x0_start_button');
  const stop = usePlcButton('x1_stop_button');
  const reset = usePlcButton('x4_reset_button');
  const xs = usePlcInputStatuses();

  return (
    <div className="flex items-center gap-3">
      <div className="flex flex-col items-center gap-1.5">
        <button
        type="button"
        onClick={start.click}
        className={`flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium border transition-all
          ${start.pressing
            ? 'bg-primary text-primary-foreground border-primary glow-primary'
            : 'bg-primary/10 text-primary border-primary/30 hover:bg-primary/20'}`}
        title="X0 — Start Button"
      >
        <Play className="w-4 h-4" />
        Start
        </button>
        <Led on={xs.x0_status} label="X00" />
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <button
        type="button"
        onClick={stop.click}
        className={`flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium border transition-all
          ${stop.pressing
            ? 'bg-destructive text-destructive-foreground border-destructive'
            : 'bg-destructive/10 text-destructive border-destructive/30 hover:bg-destructive/20'}`}
        title="X1 — Stop Button"
      >
        <Square className="w-4 h-4" />
        Stop
        </button>
        <Led on={xs.x1_status} label="X01" />
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <button
        type="button"
        onClick={reset.click}
        className={`flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium border transition-all
          ${reset.pressing
            ? 'bg-warning text-warning-foreground border-warning'
            : 'bg-warning/10 text-warning border-warning/30 hover:bg-warning/20'}`}
        title="X4 — Reset Button"
      >
        <RotateCcw className="w-4 h-4" />
        Reset
        </button>
        <Led on={xs.x4_status} label="X04" />
      </div>
    </div>
  );
}
