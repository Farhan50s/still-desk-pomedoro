import { ShieldCheck, X } from 'lucide-react';

interface GuestBackupBannerProps {
  level: number;
  onProtectProgress: () => void;
  onDismiss: () => void;
}

export function GuestBackupBanner({
  level,
  onProtectProgress,
  onDismiss,
}: GuestBackupBannerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="guest-backup-nudge"
      className="border-b border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-xs"
    >
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 sm:px-8 text-xs">
        <div className="inline-flex min-w-0 items-center gap-2 text-[var(--text-primary)]">
          <ShieldCheck
            className="h-3.5 w-3.5 shrink-0 text-[var(--accent-focus)]"
            aria-hidden="true"
          />
          <span className="text-[var(--text-secondary)]">
            You&apos;ve reached{' '}
            <strong className="font-semibold text-[var(--text-primary)] tabular-nums">
              Level {level}
            </strong>{' '}
            as a guest — save your progress to an account so it stays protected.
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onProtectProgress}
            data-testid="guest-backup-cta"
            className="rounded-lg bg-[var(--accent-focus)] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[var(--accent-focus-hover)] cursor-pointer dark:text-[#0f1714]"
          >
            Save with account
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss save progress reminder"
            data-testid="guest-backup-dismiss"
            className="flex h-6 w-6 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
