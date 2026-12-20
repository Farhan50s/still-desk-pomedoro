import { useState } from 'react';
import { X, LogIn, UserPlus } from 'lucide-react';
import type { PublicUser } from '../server/types';
import type { ServerDeskSnapshot } from '../mcp/types';
import type { DeskData } from '../types/desk';

interface AuthModalProps {
  initialMode?: 'login' | 'signup';
  guestDesk: DeskData;
  defaultImportGuest?: boolean;
  onSuccess: (payload: {
    user: PublicUser;
    snapshot: ServerDeskSnapshot;
    mcpToken?: string;
    isNewSignup: boolean;
  }) => void;
  onClose: () => void;
}

export function AuthModal({
  initialMode = 'login',
  guestDesk,
  defaultImportGuest = false,
  onSuccess,
  onClose,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [importGuest, setImportGuest] = useState(
    Boolean(defaultImportGuest && guestDesk.tasks.length > 0),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guestTaskCount = guestDesk.tasks.length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint = mode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const body: Record<string, unknown> = { email, password };
      if (mode === 'signup') {
        body.displayName = displayName;
        if (importGuest) {
          body.importGuestDesk = { desk: guestDesk };
        }
      }
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Stilldesk',
        },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as {
        error?: string;
        user?: PublicUser;
        snapshot?: ServerDeskSnapshot;
        mcpToken?: string;
      };
      if (!res.ok || !data.user || !data.snapshot) {
        setError(data.error || 'Could not complete request. Please try again.');
        return;
      }
      onSuccess({
        user: data.user,
        snapshot: data.snapshot,
        mcpToken: data.mcpToken,
        isNewSignup: mode === 'signup',
      });
    } catch {
      setError('Unable to reach the server right now. Guest Mode remains available offline.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'signup' ? 'Create Stilldesk account' : 'Sign in to Stilldesk'}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl pb-safe sm:pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              className="text-2xl font-medium tracking-[-0.02em] text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {mode === 'signup' ? 'Create your space' : 'Welcome back'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              Sync across devices and unlock your private, revocable MCP token.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode toggle */}
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-[var(--surface-subtle)] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-lg py-2 text-xs font-medium transition-colors cursor-pointer ${
              mode === 'login'
                ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Log in
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`rounded-lg py-2 text-xs font-medium transition-colors cursor-pointer ${
              mode === 'signup'
                ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Sign up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          {mode === 'signup' && (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Display name <span className="text-[var(--text-muted)]">(optional)</span>
              </span>
              <input
                type="text"
                autoComplete="name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Maya"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-focus)] focus:bg-[var(--surface)] focus:outline-none"
              />
            </label>
          )}

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-focus)] focus:bg-[var(--surface)] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Password</span>
            <input
              type="password"
              required
              minLength={mode === 'signup' ? 8 : 1}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-focus)] focus:bg-[var(--surface)] focus:outline-none"
            />
          </label>

          {mode === 'signup' && guestTaskCount > 0 && (
            <label className="flex items-start gap-2.5 rounded-2xl bg-[var(--accent-focus-soft)]/60 p-3 text-xs text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={importGuest}
                onChange={(e) => setImportGuest(e.target.checked)}
                className="mt-0.5 accent-[var(--accent-focus)]"
              />
              <span>
                Import my current Guest Mode desk ({guestTaskCount}{' '}
                {guestTaskCount === 1 ? 'task' : 'tasks'}, notes &amp; settings)
              </span>
            </label>
          )}

          {error && (
            <p role="alert" className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-focus)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-focus-hover)] disabled:opacity-50 cursor-pointer dark:text-[#0f1714]"
          >
            {mode === 'signup' ? (
              <>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'Creating account...' : 'Create account'}</span>
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'Signing in...' : 'Log in'}</span>
              </>
            )}
          </button>
        </form>

        <p className="mt-4 text-center text-[11px] text-[var(--text-muted)]">
          No account needed to use Stilldesk. Guest Mode stays privately in your browser.
        </p>
      </div>
    </div>
  );
}
