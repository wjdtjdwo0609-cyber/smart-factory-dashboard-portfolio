export type Verdict = 'PASS' | 'NG' | 'UNCERTAIN' | 'IDLE';
export type ConnectionState = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'ERROR';
export type HealthState = 'LIVE' | 'STALE' | 'DEAD';

export interface LoadCellLive {
  id: number;
  weight_g: number;
  verdict: Verdict;
  product_class: string | null;
  range_min_g: number | null;
  range_max_g: number | null;
  range_nominal_g: number | null;
  deviation_g: number | null;
  deviation_pct: number | null;
  connection: ConnectionState;
  health: HealthState;
  adapter: string | null;
  sample_hz_target: number | null;
  last_sample_age_s: number | null;
  uptime_s: number | null;
  total_samples: number;
  total_failures: number;
  consecutive_failures: number;
  reconnect_attempts: number;
  updated_at: string;
}

export interface LoadCellHealth {
  id: number;
  pass_8pin: number;
  pass_12pin: number;
  ng_total: number;
  ng_outside_range: number;
  ng_low_confidence: number;
  noise_std_g_recent: number | null;
  noise_std_g_baseline: number | null;
  noise_drift_ratio: number | null;
  drop_events: number;
  reconnect_total: number;
  last_reconnect_at: string | null;
  bridge_started_at: string | null;
  last_pass_at: string | null;
  last_ng_at: string | null;
  updated_at: string;
}

export interface LoadCellVerdict {
  id: number;
  ts: string;
  verdict: 'PASS' | 'NG' | 'UNCERTAIN';
  weight_g: number;
  product_class: string | null;
  range_nominal_g: number | null;
  deviation_g: number | null;
  deviation_pct: number | null;
  reason: string | null;
  confidence: number;
}

export interface LoadCellSample {
  id: number;
  ts: string;
  weight_g: number;
}
