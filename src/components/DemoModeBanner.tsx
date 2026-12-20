import { ArrowLeft, Eye } from 'lucide-react';

interface DemoModeBannerProps {
  isSignedIn: boolean;
  returnLevel: number | null;
  hasSavedDesk: boolean;
  onExitToReal: () => void;
  onStartFresh: () => void;
  onSignIn: () => void;
}

export function DemoModeBanner({
  isSignedIn,
  returnLevel,
  hasSavedDesk,
  onExitToReal,
  onStartFresh,
  onSignIn,
}: DemoModeBannerProps) {
  const canReturnToReal = isSignedIn || hasSavedDesk;
  const levelPrefix = returnLevel !== null ? `Lv. ${returnLevel} ` : '';
  const returnLabel = isSignedIn
    ? `Back to ${levelPrefix}account`
    : `Back to ${levelPrefix}desk`;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="demo-mode-banner"
      className="sticky top-14 sm:top-16 z-20 border-b border-[var(--accent-focus)]/25 bg-[var(--accent-focus-soft)]/95 backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 sm:px-8 text-xs">
        <div className="inline-flex min-w-0 items-center gap-2 text-[var(--text-primary)]">
          <Eye
            className="h-3.5 w-3.5 shrink-0 text-[var(--accent-focus)]"
            aria-hidden="true"
          />
          <span className="font-semibold">Example Overview · Read-only</span>
          <span className="hidden sm:inline text-[var(--text-secondary)]">
            {canReturnToReal
              ? `· your ${levelPrefix}${isSignedIn ? 'account' : 'desk'} is safely saved`
              : '· previewing all unlocked layouts · nothing is saved or interactive'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canReturnToReal ? (
            <button
              type="button"
              onClick={onExitToReal}
              data-testid="demo-exit-back"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-focus)] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[var(--accent-focus-hover)] cursor-pointer dark:text-[#0f1714]"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              <span>{returnLabel}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onStartFresh}
                data-testid="demo-exit-fresh"
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                Start Fresh
              </button>
              <button
                type="button"
                onClick={onSignIn}
                data-testid="demo-exit-signin"
                className="rounded-lg bg-[var(--accent-focus)] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[var(--accent-focus-hover)] cursor-pointer dark:text-[#0f1714]"
              >
                Sign In
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
