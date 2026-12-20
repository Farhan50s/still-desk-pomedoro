import { Sparkles } from 'lucide-react';

interface DemoModeBannerProps {
  onStartFresh: () => void;
  onSignIn: () => void;
}

export function DemoModeBanner({ onStartFresh, onSignIn }: DemoModeBannerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="demo-mode-banner"
      className="border-b border-[var(--accent-focus)]/20 bg-[var(--accent-focus-soft)]/65 backdrop-blur-xs"
    >
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-2 sm:px-8 text-xs">
        <div className="inline-flex min-w-0 items-center gap-2 text-[var(--text-primary)]">
          <Sparkles
            className="h-3.5 w-3.5 shrink-0 text-[var(--accent-focus)]"
            aria-hidden="true"
          />
          <span className="font-medium">Demo Mode</span>
          <span className="hidden sm:inline text-[var(--text-secondary)]">
            · exploring sample data with all Quiet Journey tools unlocked
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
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
        </div>
      </div>
    </div>
  );
}
