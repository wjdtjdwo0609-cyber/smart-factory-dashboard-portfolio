export type PlcInputStatusKey = 'x0_status' | 'x1_status' | 'x4_status';

export type PlcInputStatusMap = Record<PlcInputStatusKey, boolean>;

export const EMPTY_PLC_INPUT_STATUS: PlcInputStatusMap = {
  x0_status: false,
  x1_status: false,
  x4_status: false,
};

export function pickPlcInputStatuses(row: Record<string, unknown>): PlcInputStatusMap {
  return {
    x0_status: !!row.x0_status,
    x1_status: !!row.x1_status,
    x4_status: !!row.x4_status,
  };
}
