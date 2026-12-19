import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-nav-offset left-4 z-30 md:bottom-5 inline-flex items-center gap-2 rounded-2xl border border-amber-500/30 bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] shadow-md max-w-[calc(100vw-11rem)] md:max-w-none"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
      <span>Offline mode · changes stay saved locally</span>
    </div>
  );
}
