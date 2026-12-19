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
} from 'lucide-react';
import type { AppView } from '../types/desk';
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
  mcpAuthRequired: boolean;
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
  mcpAuthRequired,
  mcpRecentActive,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-20 w-full border-b border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md">
      <div className="mx-auto flex h-14 sm:h-16 max-w-[1200px] items-center justify-between gap-4 sm:gap-8 px-4 sm:px-8">
        {/* Zone 1: Single wordmark */}
        <button
          type="button"
          onClick={() => onChangeView('focus')}
          className="whitespace-nowrap shrink-0 text-[20px] sm:text-[22px] font-medium tracking-[-0.02em] text-[var(--text-primary)] transition-opacity hover:opacity-80 cursor-pointer"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Stilldesk
        </button>

        {/* Zone 2: Clean single-line navigation links (desktop only; mobile uses fixed bottom nav) */}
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

        {/* Zone 3: Desktop Zen Mode; Mobile compact action cluster */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenPreferences}
            aria-label="Open preferences"
            className="flex md:hidden h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>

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
                className="absolute right-0 mt-2 w-52 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-xl z-40"
              >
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
                  <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                    {mcpAuthRequired && (
                      <ShieldCheck className="h-3 w-3 text-[var(--accent-focus)]" aria-hidden="true" />
                    )}
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        mcpRecentActive
                          ? 'bg-[var(--accent-focus)]'
                          : mcpAuthRequired
                            ? 'bg-emerald-500'
                            : 'bg-amber-500/80'
                      }`}
                    />
                    <span>{mcpAuthRequired ? 'Protected' : 'Open'}</span>
                  </span>
                </button>

                <PWAInstallButton variant="row" onAfterAction={() => setMenuOpen(false)} />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onEnterZen}
            aria-label="Enter Zen Mode"
            className="inline-flex h-9 items-center gap-1.5 sm:gap-2 rounded-xl bg-[var(--accent-focus)] px-3 sm:px-4 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-all duration-150 hover:bg-[var(--accent-focus-hover)] active:scale-[0.98] cursor-pointer dark:text-[#0f1714]"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sm:hidden">Zen</span>
            <span className="hidden sm:inline">Zen Mode</span>
          </button>
        </div>
      </div>
    </header>
  );
}
