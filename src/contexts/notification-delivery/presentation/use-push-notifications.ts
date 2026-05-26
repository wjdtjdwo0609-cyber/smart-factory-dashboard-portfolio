import { useCallback, useEffect, useState } from 'react';
import {
  VAPID_KEY_STORAGE,
  buildDeviceLabel,
  isPushSupported,
  urlBase64ToUint8Array,
} from '../domain/pushNotification';
import {
  deletePushSubscription,
  savePushSubscription,
} from '../infrastructure/supabasePushNotificationRepository';

export function usePushNotifications() {
  const [permission, setPermission] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default',
  );
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    const available = isPushSupported();
    setSupported(available);

    if (available && Notification.permission === 'granted') {
      checkExistingSubscription();
    }
  }, []);

  const checkExistingSubscription = async () => {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setIsSubscribed(!!sub);
    } catch {
      setIsSubscribed(false);
    }
  };

  const getVapidKey = async (): Promise<string> => {
    const cached = localStorage.getItem(VAPID_KEY_STORAGE);
    if (cached) return cached;

    const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
    const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

    const res = await fetch(`https://${projectId}.supabase.co/functions/v1/get-vapid-key`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: anonKey,
      },
    });

    if (!res.ok) throw new Error('Failed to get VAPID key');
    const { publicKey } = await res.json();
    localStorage.setItem(VAPID_KEY_STORAGE, publicKey);
    return publicKey;
  };

  const subscribe = useCallback(async () => {
    if (!supported) return;
    setLoading(true);

    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);

      if (perm !== 'granted') {
        setLoading(false);
        return;
      }

      const vapidKey = await getVapidKey();
      const reg = await navigator.serviceWorker.ready;

      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });

      const json = subscription.toJSON();
      await savePushSubscription({
        endpoint: json.endpoint!,
        p256dh: json.keys!.p256dh!,
        auth: json.keys!.auth!,
        label: buildDeviceLabel(navigator.userAgent, new Date()),
      });

      setIsSubscribed(true);
    } catch (err) {
      console.error('Push subscription failed:', err);
    } finally {
      setLoading(false);
    }
  }, [supported]);

  const unsubscribe = useCallback(async () => {
    setLoading(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await deletePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setIsSubscribed(false);
    } catch (err) {
      console.error('Unsubscribe failed:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  return { permission, isSubscribed, loading, supported, subscribe, unsubscribe };
}
