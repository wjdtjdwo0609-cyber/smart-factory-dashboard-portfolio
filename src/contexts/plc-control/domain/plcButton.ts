export type PlcButtonColumn =
  | 'x0_start_button'
  | 'x1_stop_button'
  | 'x4_reset_button';

export const PLC_BUTTON_PULSE_MS = 1500;

export function isPlcButtonColumn(value: string): value is PlcButtonColumn {
  return value === 'x0_start_button' || value === 'x1_stop_button' || value === 'x4_reset_button';
}
