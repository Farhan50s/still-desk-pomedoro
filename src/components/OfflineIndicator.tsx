import { WifiOff, RefreshCw } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

interface OfflineIndicatorProps {
  hasPendingSync?: boolean;
  isSyncing?: boolean;
}

export function OfflineIndicator({
  hasPendingSync = false,
  isSyncing = false,
}: OfflineIndicatorProps) {
  const isOnline = useOnlineStatus();

  if (isOnline && !hasPendingSync && !isSyncing) return null;

  const label = !isOnline
    ? hasPendingSync
      ? 'Offline · changes queued to sync'
      : 'Offline mode · changes stay saved locally'
    : isSyncing
      ? 'Back online · syncing changes...'
      : 'Changes queued · waiting to sync';

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-indicator"
      className={`fixed bottom-nav-offset left-4 z-30 md:bottom-5 inline-flex items-center gap-2 rounded-2xl border bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] shadow-md max-w-[calc(100vw-11rem)] md:max-w-none ${
        !isOnline ? 'border-amber-500/30' : 'border-[var(--accent-focus)]/35'
      }`}
    >
      {!isOnline ? (
        <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
      ) : (
        <RefreshCw
          className={`h-3.5 w-3.5 shrink-0 text-[var(--accent-focus)] ${isSyncing ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
      )}
      <span>{label}</span>
    </div>
  );
}
