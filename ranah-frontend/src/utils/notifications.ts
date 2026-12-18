export interface RanahNotificationItem {
  id: string;
  title: string;
  body: string;
  time: string;
  read: boolean;
}

const STORAGE_KEY = 'ranah_notifications_v1';

export function getStoredNotifications(): RanahNotificationItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [
    {
      id: 'welcome-1',
      title: 'Selamat datang di RANAH',
      body: 'Aktifkan notifikasi perangkat untuk pengingat Eco Challenge & update analisis.',
      time: 'Baru saja',
      read: false,
    },
  ];
}

export function saveNotifications(items: RanahNotificationItem[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 20)));
  } catch {}
}

export async function requestNativeNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  return await Notification.requestPermission();
}

export async function pushRanahNotification(title: string, body: string) {
  const item: RanahNotificationItem = {
    id: `n-${Date.now()}`,
    title,
    body,
    time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    read: false,
  };

  // Persist & notify in-app Bell Center
  const current = getStoredNotifications();
  saveNotifications([item, ...current]);
  window.dispatchEvent(new CustomEvent<RanahNotificationItem>('ranah-notify', { detail: item }));

  // Fire real OS / Mobile native notification if permission granted
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, {
          body,
          icon: '/icon.svg',
          badge: '/icon.svg',
        });
      } else {
        new Notification(title, { body, icon: '/icon.svg' });
      }
    } catch {
      // In-app notification already delivered
    }
  }
}
