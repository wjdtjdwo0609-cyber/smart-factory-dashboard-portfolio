import { useEffect, useRef } from 'react';
import {
  DEFECT_RATE_THRESHOLD,
  PUSH_COOLDOWN_MS,
  isPushSupported,
} from '../domain/pushNotification';
import {
  fetchFactoryPushState,
  fetchIoPushState,
  sendPushNotification,
  subscribePushTriggerRows,
} from '../infrastructure/supabasePushNotificationRepository';

async function sendPush(title: string, body: string, data?: Record<string, unknown>) {
  try {
    await sendPushNotification(title, body, data);
  } catch (error) {
    console.warn('[push trigger] failed:', error);
  }
}

export function usePushTriggers() {
  const lastSentRef = useRef<Record<string, number>>({});
  const prev = useRef<{ defect: number; emergency: boolean; alarm: boolean; good: number } | null>(null);
  const initialized = useRef(false);

  const canSend = (key: string) => {
    const now = Date.now();
    const last = lastSentRef.current[key] ?? 0;
    if (now - last < PUSH_COOLDOWN_MS) return false;
    lastSentRef.current[key] = now;
    return true;
  };

  useEffect(() => {
    if (!isPushSupported()) return;

    let active = true;

    (async () => {
      const factory = await fetchFactoryPushState();
      if (factory && active) {
        prev.current = {
          defect: factory.defect_qty ?? 0,
          emergency: false,
          alarm: false,
          good: ((factory as any).blue_qty ?? 0) + ((factory as any).green_qty ?? 0) || factory.good_qty || 0,
        };
      }

      const io = await fetchIoPushState();
      if (io && active && prev.current) {
        prev.current.emergency = !!io.x010_emergency;
        prev.current.alarm = !!io.m500_hmi_alarm;
      }
      initialized.current = true;
    })();

    const unsubscribe = subscribePushTriggerRows(
      row => {
        if (!initialized.current) return;
        const cur = prev.current;
        const good = (row.blue_qty ?? 0) + (row.green_qty ?? 0) || row.good_qty || 0;
        const defect = row.defect_qty ?? 0;
        const total = good + defect;
        const rate = total > 0 ? (defect / total) * 100 : 0;

        if (cur) {
          if (defect > cur.defect && rate >= DEFECT_RATE_THRESHOLD && canSend('defectRate')) {
            sendPush('⚠️ 불량률 경고', `불량률 ${rate.toFixed(1)}% — 양품 ${good}, 불량 ${defect}`, { kind: 'defect_rate' });
          }

          const milestone = Math.floor(good / 100);
          const prevMilestone = Math.floor(cur.good / 100);
          if (milestone > prevMilestone && good > 0 && canSend(`milestone:${milestone}`)) {
            sendPush('🎉 생산 마일스톤', `양품 ${milestone * 100}개 달성`, { kind: 'milestone', count: milestone * 100 });
          }
        }

        prev.current = {
          defect,
          good,
          emergency: cur?.emergency ?? false,
          alarm: cur?.alarm ?? false,
        };
      },
      row => {
        if (!initialized.current) return;
        const cur = prev.current;
        if (!cur) return;

        if (row.x010_emergency && !cur.emergency && canSend('emergency')) {
          sendPush('🚨 비상정지', 'X2 비상정지가 활성되었습니다. 즉시 현장을 확인하세요.', { kind: 'emergency' });
        }
        if (row.m500_hmi_alarm && !cur.alarm && canSend('alarm')) {
          sendPush('⚠️ HMI 알람', 'M500 HMI 알람이 발생했습니다.', { kind: 'alarm' });
        }
        cur.emergency = !!row.x010_emergency;
        cur.alarm = !!row.m500_hmi_alarm;
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
}
