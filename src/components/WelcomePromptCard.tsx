import { X, ChevronRight, Feather, Sparkles, LogIn } from 'lucide-react';

interface WelcomePromptCardProps {
  onStartFresh: () => void;
  onSignIn: () => void;
  onTryDemo: () => void;
  onDismiss: () => void;
}

export function WelcomePromptCard({
  onStartFresh,
  onSignIn,
  onTryDemo,
  onDismiss,
}: WelcomePromptCardProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to Stilldesk"
      data-testid="welcome-prompt-card"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/32 px-4 backdrop-blur-sm"
      onClick={onDismiss}
    >
      <div
        className="w-full max-w-[496px] rounded-3xl border border-[var(--border)] bg-[var(--surface)]/98 p-6 sm:p-7 shadow-2xl backdrop-blur-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              className="text-[25px] font-medium leading-tight tracking-[-0.02em] text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Welcome to Stilldesk
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
              A distraction-free focus desk that starts simple at Lv. 1 and unlocks tools as you focus.
            </p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close welcome prompt"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={onStartFresh}
            data-testid="welcome-start-fresh"
            className="group flex w-full items-center gap-3.5 rounded-2xl border border-[var(--accent-focus)]/30 bg-[var(--accent-focus-soft)]/75 px-4 py-3.5 text-left transition-colors hover:border-[var(--accent-focus)]/50 hover:bg-[var(--accent-focus-soft)] cursor-pointer"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-focus)] text-white dark:text-[#0f1714]">
              <Feather className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
                Start Fresh (Guest)
              </span>
              <span className="mt-0.5 block text-xs leading-snug text-[var(--text-secondary)]">
                Start at Lv. 1 with an empty desk saved in this browser.
              </span>
            </span>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-[var(--accent-focus)] transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={onTryDemo}
            data-testid="welcome-try-demo"
            className="group flex w-full items-center gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]/75 cursor-pointer"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-subtle)] text-[var(--accent-focus)]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
                Preview Example Overview
              </span>
              <span className="mt-0.5 block text-xs leading-snug text-[var(--text-secondary)]">
                Browse unlocked Lv. 12 layouts and sample data (read-only).
              </span>
            </span>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--text-primary)]"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={onSignIn}
            data-testid="welcome-sign-in"
            className="group flex w-full items-center gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]/75 cursor-pointer"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
              <LogIn className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
                Sign In
              </span>
              <span className="mt-0.5 block text-xs leading-snug text-[var(--text-secondary)]">
                Sync your focus history, tasks, and notes across devices.
              </span>
            </span>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--text-primary)]"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </div>
  );
}
