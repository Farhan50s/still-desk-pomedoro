import { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  SlidersHorizontal,
  MoreHorizontal,
  Wind,
  Sun,
  Moon,
  Plug,
  ShieldCheck,
  LogOut,
  User as UserIcon,
} from 'lucide-react';
import type { AppView } from '../types/desk';
import type { PublicUser } from '../server/types';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  onEnterZen: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenBreathing: () => void;
  onOpenMcp: () => void;
  onOpenPreferences: () => void;
  user: PublicUser | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  mcpRecentActive: boolean;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'focus', label: 'Focus' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'insights', label: 'Insights' },
  { id: 'notes', label: 'Notes' },
];

export function TopBar({
  activeView,
  onChangeView,
  onEnterZen,
  darkMode,
  onToggleDarkMode,
  onOpenBreathing,
  onOpenMcp,
  onOpenPreferences,
  user,
  onOpenAuth,
  onLogout,
  mcpRecentActive,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const accountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen && !accountOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setAccountOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen, accountOpen]);

  const initial = (user?.displayName || user?.email || 'U').charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-20 w-full border-b border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md">
      <div className="mx-auto flex h-14 sm:h-16 max-w-[1200px] items-center justify-between gap-4 sm:gap-6 px-4 sm:px-8">
        {/* Zone 1: Wordmark */}
        <button
          type="button"
          onClick={() => onChangeView('focus')}
          className="whitespace-nowrap shrink-0 text-[20px] sm:text-[22px] font-medium tracking-[-0.02em] text-[var(--text-primary)] transition-opacity hover:opacity-80 cursor-pointer"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Stilldesk
        </button>

        {/* Zone 2: Desktop primary navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onChangeView(item.id)}
                className={`relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 -bottom-[1px] h-[2px] rounded-full bg-[var(--accent-focus)] transition-all duration-200 ${
                    active ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-50'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single compact right cluster */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Desktop quiet utility buttons */}
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            title={darkMode ? 'Light Mist theme' : 'Evening Pine theme'}
            className="hidden md:flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenMcp}
            aria-label={
              user
                ? `AI and MCP settings (personal token active${mcpRecentActive ? ', recent agent activity' : ''})`
                : 'AI and MCP settings (sign in required)'
            }
            title={
              user
                ? 'Personal MCP token active — open AI & MCP settings'
                : 'Sign in to sync & unlock your personal MCP token'
            }
            className="hidden md:inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {user ? (
              <ShieldCheck className="h-4 w-4 text-[var(--accent-focus)]" aria-hidden="true" />
            ) : (
              <Plug className="h-4 w-4" aria-hidden="true" />
            )}
            <span className="hidden lg:inline">MCP</span>
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                mcpRecentActive
                  ? 'bg-[var(--accent-focus)]'
                  : user
                    ? 'bg-emerald-500/80'
                    : 'bg-[var(--border-strong)]'
              }`}
            />
          </button>

          <button
            type="button"
            onClick={onOpenPreferences}
            aria-label="Open preferences"
            title="Preferences"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>

          {/* Desktop Account / Sign in */}
          <div ref={accountRef} className="relative hidden md:block">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => setAccountOpen((v) => !v)}
                  aria-label={`Account menu for ${user.displayName}`}
                  aria-expanded={accountOpen}
                  aria-haspopup="menu"
                  className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/70 pl-1.5 pr-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--accent-focus)] text-[11px] font-semibold text-white dark:text-[#0f1714]">
                    {initial}
                  </span>
                  <span className="hidden lg:inline max-w-[96px] truncate">
                    {user.displayName}
                  </span>
                </button>

                {accountOpen && (
                  <div
                    role="menu"
                    aria-label="Account menu"
                    className="absolute right-0 mt-2 w-56 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-xl z-40"
                  >
                    <div className="px-3 py-2 border-b border-[var(--border)] mb-1">
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {user.displayName}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {user.email}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountOpen(false);
                        onOpenMcp();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      <Plug className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
                      <span>AI &amp; MCP token</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountOpen(false);
                        onOpenBreathing();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      <Wind className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
                      <span>Guided breathing</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountOpen(false);
                        onLogout();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Log out</span>
                    </button>
                  </div>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                title="Sign in to sync across devices & use MCP"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <UserIcon className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                <span>Sign in</span>
              </button>
            )}
          </div>

          {/* Mobile compact More menu */}
          <div ref={menuRef} className="relative md:hidden">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="More desk actions"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
              {mcpRecentActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent-focus)]"
                />
              )}
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Secondary actions"
                className="absolute right-0 mt-2 w-56 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-xl z-40"
              >
                {user ? (
                  <div className="px-3 py-2 border-b border-[var(--border)] mb-1">
                    <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {user.displayName}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">
                      {user.email}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenAuth();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[var(--accent-focus)] hover:bg-[var(--accent-focus-soft)]/60 transition-colors cursor-pointer"
                  >
                    <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign in to sync &amp; MCP</span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenBreathing();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                >
                  <Wind className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
                  <span>Guided breathing</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onToggleDarkMode();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                >
                  {darkMode ? (
                    <Sun className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
                  )}
                  <span>{darkMode ? 'Light Mist theme' : 'Evening Pine theme'}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenMcp();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Plug className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
                    <span>AI &amp; MCP</span>
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {user ? 'Protected' : 'Sign in'}
                  </span>
                </button>

                <PWAInstallButton variant="row" onAfterAction={() => setMenuOpen(false)} />

                {user && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onLogout();
                    }}
                    className="mt-1 flex w-full items-center gap-2.5 border-t border-[var(--border)] rounded-b-xl px-3 py-2.5 text-left text-xs font-medium text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Log out</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onEnterZen}
            aria-label="Enter Zen Mode"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent-focus)] px-3 sm:px-3.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-all duration-150 hover:bg-[var(--accent-focus-hover)] active:scale-[0.98] cursor-pointer dark:text-[#0f1714]"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Zen</span>
          </button>
        </div>
      </div>
    </header>
  );
}
