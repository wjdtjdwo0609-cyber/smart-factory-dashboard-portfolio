export interface BridgeSettings {
  id: number;
  plc_ip: string;
  plc_port: number;
  opcua_endpoint: string;
  opcua_namespace: string;
  io_sync_interval: number;
  poll_interval: number;
  order_sync_interval: number;
  use_d110_process: boolean;
  bridge_enabled: boolean;
  updated_at: string;
}

export type BridgeSettingsForm = Omit<BridgeSettings, 'id' | 'updated_at'>;

export interface ProductLabels {
  blueLabel: string;
  greenLabel: string;
}

export const FACTORY_DEFAULTS: BridgeSettingsForm = {
  plc_ip: '192.168.1.10',
  plc_port: 1025,
  opcua_endpoint: 'opc.tcp://0.0.0.0:4840/smartfactory/server/',
  opcua_namespace: 'http://smartfactory.local/plc',
  io_sync_interval: 0.02,
  poll_interval: 1.0,
  order_sync_interval: 5.0,
  use_d110_process: false,
  bridge_enabled: true,
};

export const BRIDGE_TIMEOUT_MS = 5000;

export function toBridgeSettingsForm(settings: BridgeSettings): BridgeSettingsForm {
  return {
    plc_ip: settings.plc_ip,
    plc_port: settings.plc_port,
    opcua_endpoint: settings.opcua_endpoint,
    opcua_namespace: settings.opcua_namespace,
    io_sync_interval: Number(settings.io_sync_interval),
    poll_interval: Number(settings.poll_interval),
    order_sync_interval: Number(settings.order_sync_interval),
    use_d110_process: settings.use_d110_process,
    bridge_enabled: settings.bridge_enabled,
  };
}

export function validateBridgeSettings(form: BridgeSettingsForm): string | null {
  const ipPattern = /^(\d{1,3}\.){3}\d{1,3}$|^[a-zA-Z0-9.-]+$/;
  if (!ipPattern.test(form.plc_ip.trim())) return 'PLC IP 형식이 올바르지 않습니다.';
  if (form.plc_port < 1 || form.plc_port > 65535) return 'PLC 포트는 1~65535 범위여야 합니다.';
  if (!form.opcua_endpoint.startsWith('opc.tcp://')) return 'OPC UA 엔드포인트는 opc.tcp:// 로 시작해야 합니다.';
  if (form.io_sync_interval < 0.01 || form.io_sync_interval > 5) return 'I/O 동기 주기는 0.01~5초 사이여야 합니다.';
  if (form.poll_interval < 0.5 || form.poll_interval > 60) return 'Supabase 폴링 주기는 0.5~60초 사이여야 합니다.';
  if (form.order_sync_interval < 1 || form.order_sync_interval > 300) return '주문 동기 주기는 1~300초 사이여야 합니다.';
  return null;
}

export function isBridgeSettingsDirty(form: BridgeSettingsForm, saved: BridgeSettings | null): boolean {
  if (!saved) return false;

  return (
    form.plc_ip !== saved.plc_ip ||
    form.plc_port !== saved.plc_port ||
    form.opcua_endpoint !== saved.opcua_endpoint ||
    form.opcua_namespace !== saved.opcua_namespace ||
    Number(form.io_sync_interval) !== Number(saved.io_sync_interval) ||
    Number(form.poll_interval) !== Number(saved.poll_interval) ||
    Number(form.order_sync_interval) !== Number(saved.order_sync_interval) ||
    form.use_d110_process !== saved.use_d110_process ||
    form.bridge_enabled !== saved.bridge_enabled
  );
}

export function normalizeProductLabels(labels: ProductLabels): ProductLabels {
  return {
    blueLabel: labels.blueLabel.trim() || 'Blue',
    greenLabel: labels.greenLabel.trim() || 'Green',
  };
}
