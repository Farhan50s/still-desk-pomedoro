import type { TimerMode } from '../types/desk';
import { formatTime, getModeLabel } from './timer';

const DEFAULT_TITLE = 'Stilldesk — Calm Pomodoro Timer & Study Desk';

export function updateDocumentTitle(
  running: boolean,
  remainingSeconds: number,
  mode: TimerMode,
): void {
  if (typeof document === 'undefined') return;
  if (!running) {
    document.title = DEFAULT_TITLE;
    return;
  }
  document.title = `${formatTime(remainingSeconds)} · ${getModeLabel(mode)} — Stilldesk`;
}

export function updateThemeColorMeta(theme: 'light' | 'paper' | 'dark' | boolean): void {
  if (typeof document === 'undefined') return;
  const resolved = typeof theme === 'boolean' ? (theme ? 'dark' : 'light') : theme;
  const color =
    resolved === 'dark' ? '#101513' : resolved === 'paper' ? '#f8f3ea' : '#f4f7f5';
  let meta = document.querySelector<HTMLMetaElement>("meta[name='theme-color']");
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = color;
}

export function updateDynamicFavicon(
  progress: number,
  mode: TimerMode,
  running: boolean,
): void {
  if (typeof document === 'undefined') return;
  const color =
    mode === 'focus' || mode === 'flowtime'
      ? '#346656'
      : mode === 'shortBreak'
        ? '#3e6480'
        : '#635378';
  const r = 13;
  const c = 2 * Math.PI * r;
  const offset = running ? c * (1 - Math.max(0, Math.min(1, progress))) : 0;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
    <circle cx="16" cy="16" r="15" fill="#f4f7f5" />
    <circle cx="16" cy="16" r="${r}" fill="none" stroke="#dde5e0" stroke-width="3" />
    <circle cx="16" cy="16" r="${r}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round"
      stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
      transform="rotate(-90 16 16)" />
    <circle cx="16" cy="16" r="4" fill="${color}" />
  </svg>`;

  const encoded = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.href = encoded;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function sendDeskNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: 'stilldesk-timer',
  };

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.ready
      .then((reg) => {
        if (typeof reg.showNotification === 'function') {
          return reg.showNotification(title, options);
        }
        new Notification(title, options);
        return undefined;
      })
      .catch(() => {
        try {
          new Notification(title, options);
        } catch {
          // Ignore restricted iframe notification contexts
        }
      });
    return;
  }

  try {
    new Notification(title, options);
  } catch {
    // Ignore restricted iframe notification contexts
  }
}

export interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

export async function requestWakeLock(): Promise<WakeLockSentinelLike | null> {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
  };
  if (!nav.wakeLock?.request) return null;
  try {
    return await nav.wakeLock.request('screen');
  } catch {
    return null;
  }
}

export function triggerDownload(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
