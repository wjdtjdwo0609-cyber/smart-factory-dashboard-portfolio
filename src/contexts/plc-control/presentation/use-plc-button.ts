import { useCallback, useState } from 'react';
import { PLC_BUTTON_PULSE_MS, type PlcButtonColumn } from '../domain/plcButton';
import { setPlcMomentaryButton } from '../infrastructure/supabasePlcCommandRepository';

export type { PlcButtonColumn } from '../domain/plcButton';

/**
 * 웹 → PLC 모멘터리 버튼 hook.
 *
 * 흐름:
 *   useState(true) → io_status 의 cmd 컬럼 update
 *   → 브릿지가 polling
 *   → OPC/PLC 입력 비트 ON 인식
 */
export function usePlcButton(column: PlcButtonColumn) {
  const [pressing, setPressing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = useCallback(
    async (value: boolean) => {
      setError(null);

      try {
        await setPlcMomentaryButton(column, value);
        setPressing(value);
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'PLC 버튼 업데이트에 실패했습니다.';
        setError(message);
        console.error(`PLC button ${column} update 실패:`, err);
        return false;
      }
    },
    [column],
  );

  const press = useCallback(() => set(true), [set]);
  const release = useCallback(() => set(false), [set]);

  const click = useCallback(async () => {
    const ok = await set(true);
    if (!ok) return;

    setTimeout(() => {
      set(false).catch(() => undefined);
    }, PLC_BUTTON_PULSE_MS);
  }, [set]);

  return { pressing, error, press, release, click };
}
