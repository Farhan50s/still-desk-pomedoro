import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'row';
  onAfterAction?: () => void;
}

export function PWAInstallButton({
  variant = 'compact',
  onAfterAction,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={async () => {
          await install();
          onAfterAction?.();
        }}
        className={
          variant === 'row'
            ? 'flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer'
            : 'inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--accent-focus)] hover:bg-[var(--accent-focus-soft)] transition-colors cursor-pointer whitespace-nowrap shrink-0'
        }
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Install app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'row'
              ? 'flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer'
              : 'inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap shrink-0'
          }
        >
          <Share className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Add to Home</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install Stilldesk on iOS"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <h3
                  className="text-xl font-medium text-[var(--text-primary)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Add Stilldesk to Home Screen
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                <li>
                  1. Tap the <strong className="text-[var(--text-primary)]">Share</strong> button in your Safari toolbar.
                </li>
                <li>
                  2. Scroll down and choose{' '}
                  <strong className="text-[var(--text-primary)]">Add to Home Screen</strong>.
                </li>
                <li>
                  3. Tap <strong className="text-[var(--text-primary)]">Add</strong> to launch Stilldesk full-screen, offline-ready.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => {
                  setShowIOSGuide(false);
                  onAfterAction?.();
                }}
                className="mt-5 w-full rounded-xl bg-[var(--accent-focus)] py-2.5 text-xs font-semibold text-white cursor-pointer dark:text-[#0f1714]"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
