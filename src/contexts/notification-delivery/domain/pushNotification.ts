export const VAPID_KEY_STORAGE = 'vapid-public-key';
export const DEFECT_RATE_THRESHOLD = 5;
export const PUSH_COOLDOWN_MS = 30_000;

export interface PushSubscriptionRecord {
  endpoint: string;
  p256dh: string;
  auth: string;
  label: string;
}

export function isPushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function buildDeviceLabel(userAgent: string, date: Date): string {
  return `${userAgent.includes('Mobile') ? '모바일' : 'PC'} - ${date.toLocaleDateString('ko-KR')}`;
}

export function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const arr = new Uint8Array([...rawData].map(char => char.charCodeAt(0)));
  return arr.buffer as ArrayBuffer;
}
