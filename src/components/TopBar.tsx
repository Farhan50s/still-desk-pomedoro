import { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  SlidersHorizontal,
  MoreHorizontal,
  Wind,
  Sun,
  Moon,
  BookOpen,
  Plug,
  LogOut,
  Sparkles,
  Volume2,
  VolumeX,
  User as UserIcon,
  Search,
} from 'lucide-react';
import type { AppView, DeskTheme } from '../types/desk';
import type { PublicUser } from '../server/types';
import type { JourneyProgress, UnlockFeatureId } from '../utils/journey';
import { PWAInstallButton } from './PWAInstallButton';
import { NewFeatureTag } from './NewFeatureTag';
import { DemoUnlockBadge } from './DemoUnlockBadge';
import { getFeatureUnlockTooltip } from '../utils/journey';

interface TopBarProps {
  activeView: AppView;
  unlockedViews: Set<AppView>;
  newFeatures?: Set<UnlockFeatureId>;
  onChangeView: (view: AppView) => void;
  zenUnlocked: boolean;
  soundscapeUnlocked?: boolean;
  soundActiveCount?: number;
  soundMuted?: boolean;
  onOpenSoundscape?: () => void;
  commandPaletteUnlocked?: boolean;
  onOpenCommandPalette?: () => void;
  breathingUnlocked: boolean;
  mcpUnlocked: boolean;
  onEnterZen: () => void;
  theme: DeskTheme;
  onCycleTheme: () => void;
  onOpenBreathing: () => void;
  onOpenMcp: () => void;
  onOpenJourney: () => void;
  onOpenPreferences: () => void;
  user: PublicUser | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  mcpRecentActive: boolean;
  journeyProgress: JourneyProgress;
  hasNewUnlock?: boolean;
  levelPulseKey?: number;
  demoMode?: boolean;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'focus', label: 'Focus' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'tags', label: 'Tags' },
  { id: 'insights', label: 'Insights' },
  { id: 'notes', label: 'Notes' },
];

function getThemeMeta(theme: DeskTheme): {
  label: string;
  nextLabel: string;
  Icon: typeof Sun;
} {
  if (theme === 'paper') {
    return { label: 'Warm Paper', nextLabel: 'Evening Pine', Icon: BookOpen };
  }
  if (theme === 'dark') {
    return { label: 'Evening Pine', nextLabel: 'Light Mist', Icon: Moon };
  }
  return { label: 'Light Mist', nextLabel: 'Warm Paper', Icon: Sun };
}

export function TopBar({
  activeView,
  unlockedViews,
  newFeatures,
  onChangeView,
  zenUnlocked,
  soundscapeUnlocked = false,
  soundActiveCount = 0,
  soundMuted = false,
  onOpenSoundscape,
  commandPaletteUnlocked = false,
  onOpenCommandPalette,
  breathingUnlocked,
  mcpUnlocked,
  onEnterZen,
  theme,
  onCycleTheme,
  onOpenBreathing,
  onOpenMcp,
  onOpenJourney,
  onOpenPreferences,
  user,
  onOpenAuth,
  onLogout,
  mcpRecentActive,
  journeyProgress,
  hasNewUnlock = false,
  levelPulseKey = 0,
  demoMode = false,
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
  const visibleNavItems = NAV_ITEMS.filter((item) => unlockedViews.has(item.id));
  const showDesktopTabs = visibleNavItems.length > 1;
  const themeMeta = getThemeMeta(theme);
  const ThemeIcon = themeMeta.Icon;
  const hasMultipleThemes =
    journeyProgress.unlockedAll ||
    journeyProgress.unlockedIds.has('theme:paper') ||
    journeyProgress.unlockedIds.has('theme:dark');

  const ringRadius = 9;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringPct = journeyProgress.unlockedAll
    ? 100
    : Math.max(8, journeyProgress.progressPct);
  const ringOffset = ringCircumference * (1 - ringPct / 100);

  return (
    <header className="sticky top-0 z-20 w-full border-b border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md">
      <div className="mx-auto flex h-14 sm:h-16 max-w-[1200px] items-center justify-between gap-2 sm:gap-5 px-3.5 sm:px-8">
        {/* Zone 1: Wordmark */}
        <button
          type="button"
          onClick={() => onChangeView('focus')}
          className="whitespace-nowrap shrink-0 text-[19px] sm:text-[22px] font-medium tracking-[-0.02em] text-[var(--text-primary)] transition-opacity hover:opacity-80 cursor-pointer"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Stilldesk
        </button>

        {/* Zone 2: Desktop primary navigation (only shown once more than Focus is unlocked) */}
        {showDesktopTabs && (
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-4 lg:gap-6"
          >
            {visibleNavItems.map((item) => {
              const active = activeView === item.id;
              const isNew = item.id !== 'focus' && Boolean(newFeatures?.has(item.id));
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onChangeView(item.id)}
                  className={`relative inline-flex items-center gap-1.5 py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.id !== 'focus' && (
                    <DemoUnlockBadge feature={item.id} show={demoMode} compact />
                  )}
                  {isNew && !demoMode && <NewFeatureTag compact />}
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
        )}

        {/* Zone 3: Single compact right cluster */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Calm top-bar Level pill with mini circular progress ring */}
          <button
            key={levelPulseKey}
            type="button"
            data-testid="topbar-level-pill"
            onClick={onOpenJourney}
            aria-label={`Level ${journeyProgress.currentLevel.level}, ${journeyProgress.currentLevel.title}. ${journeyProgress.xpIntoLevel} of ${journeyProgress.xpRequiredForNext} XP toward Level ${journeyProgress.nextLevel.level}. Open Your Quiet Journey.`}
            title={`Level ${journeyProgress.currentLevel.level} · ${journeyProgress.currentLevel.title} · ${journeyProgress.xpIntoLevel}/${journeyProgress.xpRequiredForNext} XP — click to view Your Journey`}
            className={`relative inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)]/75 pl-1 pr-2.5 sm:pl-1.5 sm:pr-3 text-[11px] sm:text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-focus)]/45 hover:bg-[var(--accent-focus-soft)]/70 whitespace-nowrap shrink-0 cursor-pointer ${
              levelPulseKey > 0 ? 'animate-level-pill-glow' : ''
            }`}
          >
            <span className="relative flex h-6 w-6 shrink-0 items-center justify-center">
              <svg
                viewBox="0 0 24 24"
                className="absolute inset-0 h-full w-full -rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx="12"
                  cy="12"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--border-strong)"
                  strokeWidth="2"
                  strokeOpacity="0.55"
                />
                <circle
                  cx="12"
                  cy="12"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--accent-focus)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-[stroke-dashoffset] duration-700 ease-out"
                />
              </svg>
              <span className="text-[10px] font-bold leading-none text-[var(--accent-focus)] tabular-nums">
                {journeyProgress.currentLevel.level}
              </span>
            </span>
            <span className="tabular-nums font-semibold">
              Lv. {journeyProgress.currentLevel.level}
            </span>
            <span className="hidden xl:inline text-[var(--text-muted)]" aria-hidden="true">
              ·
            </span>
            <span className="hidden xl:inline text-[var(--text-secondary)]">
              {journeyProgress.currentLevel.title}
            </span>
            {hasNewUnlock && (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full border border-[var(--surface)] bg-[var(--accent-focus)]"
              />
            )}
          </button>

          {/* Desktop quick Soundscape toggle */}
          {soundscapeUnlocked && onOpenSoundscape && (
            <button
              type="button"
              onClick={onOpenSoundscape}
              data-testid="topbar-soundscape-btn"
              aria-label={
                soundMuted
                  ? 'Open soundscape (muted)'
                  : soundActiveCount > 0
                    ? `Open soundscape (${soundActiveCount} active)`
                    : 'Open soundscape'
              }
              title={
                demoMode
                  ? `Soundscape drawer — ${getFeatureUnlockTooltip('soundDrawer')}`
                  : soundMuted
                    ? 'Soundscape (muted)'
                    : soundActiveCount > 0
                      ? `Soundscape (${soundActiveCount} active)`
                      : 'Soundscape'
              }
              className="relative hidden md:flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {soundMuted ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
              {!soundMuted && soundActiveCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent-focus)]"
                />
              )}
            </button>
          )}

          {/* Minimalist Command Palette trigger (desktop + mobile) */}
          {commandPaletteUnlocked && onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              data-testid="topbar-command-palette-btn"
              aria-label={
                demoMode
                  ? `Open Command Palette. ${getFeatureUnlockTooltip('commandPalette')}`
                  : 'Open Command Palette (Cmd+K or Ctrl+K)'
              }
              title={
                demoMode
                  ? `Command Palette — ${getFeatureUnlockTooltip('commandPalette')}`
                  : 'Command Palette (⌘K / Ctrl+K)'
              }
              className="inline-flex h-9 w-9 lg:w-auto items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/55 lg:px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <kbd className="hidden lg:inline text-[10px] font-medium text-[var(--text-muted)]">
                ⌘K
              </kbd>
              {demoMode && (
                <span className="hidden xl:inline-flex">
                  <DemoUnlockBadge feature="commandPalette" show compact />
                </span>
              )}
            </button>
          )}

          {/* Desktop 3-theme cycle button */}
          <button
            type="button"
            onClick={onCycleTheme}
            aria-label={
              hasMultipleThemes
                ? `Theme: ${themeMeta.label}. Switch to ${themeMeta.nextLabel}`
                : `Theme: ${themeMeta.label}. More themes unlock at Level 5`
            }
            title={
              hasMultipleThemes
                ? `${themeMeta.label} — click for ${themeMeta.nextLabel}`
                : `${themeMeta.label} — Warm Paper unlocks at Lv. 5`
            }
            className="hidden md:flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <ThemeIcon className="h-4 w-4" aria-hidden="true" />
          </button>

          {/* Desktop Preferences (MCP lives cleanly inside Preferences & Account menu) */}
          <button
            type="button"
            onClick={onOpenPreferences}
            aria-label={
              mcpUnlocked && mcpRecentActive
                ? 'Open preferences (recent AI agent activity)'
                : 'Open preferences'
            }
            title={
              mcpUnlocked
                ? 'Preferences & AI/MCP settings'
                : 'Preferences'
            }
            className="relative hidden md:flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            {mcpUnlocked && mcpRecentActive && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent-focus)]"
              />
            )}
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
                        onOpenJourney();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
                      <span>Your Journey</span>
                    </button>
                    {mcpUnlocked && (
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
                    )}
                    {breathingUnlocked && (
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
                    )}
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
                title="Sign in to sync across devices"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <UserIcon className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                <span>Sign in</span>
              </button>
            )}
          </div>

          {/* Mobile compact More menu (keeps mobile header ultra-clean: Stilldesk · Lv. X · More · Zen) */}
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
              {(mcpRecentActive || (!soundMuted && soundActiveCount > 0)) && (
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
                    <span>Sign in to sync</span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenPreferences();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
                  <span>Preferences</span>
                </button>

                {soundscapeUnlocked && onOpenSoundscape && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenSoundscape();
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      {soundMuted ? (
                        <VolumeX className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
                      )}
                      <span>Soundscape</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <DemoUnlockBadge feature="soundDrawer" show={demoMode} compact />
                      {!soundMuted && soundActiveCount > 0 && (
                        <span className="text-[10px] font-medium text-[var(--accent-focus)] tabular-nums">
                          {soundActiveCount} on
                        </span>
                      )}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenJourney();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
                  <span>Your Journey</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onCycleTheme();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                >
                  <ThemeIcon className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
                  <span>Theme: {themeMeta.label}</span>
                </button>

                {breathingUnlocked && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenBreathing();
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Wind className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
                      <span>Guided breathing</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <DemoUnlockBadge feature="breathing" show={demoMode} compact />
                      {newFeatures?.has('breathing') && !demoMode && <NewFeatureTag compact />}
                    </span>
                  </button>
                )}

                {mcpUnlocked && (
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
                      {newFeatures?.has('mcp') && !demoMode && <NewFeatureTag compact />}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <DemoUnlockBadge feature="mcp" show={demoMode} compact />
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {user ? 'Protected' : 'Sign in'}
                      </span>
                    </span>
                  </button>
                )}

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

          {zenUnlocked && (
            <button
              type="button"
              onClick={onEnterZen}
              aria-label={demoMode ? `Enter Zen Mode. ${getFeatureUnlockTooltip('zen')}` : 'Enter Zen Mode'}
              title={demoMode ? getFeatureUnlockTooltip('zen') : 'Enter Zen Mode'}
              className="relative inline-flex h-9 w-9 min-[420px]:w-auto items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-focus)] px-0 min-[420px]:px-3 sm:px-3.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-all duration-150 hover:bg-[var(--accent-focus-hover)] active:scale-[0.98] cursor-pointer dark:text-[#0f1714]"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden min-[420px]:inline">Zen</span>
              {demoMode && (
                <span className="hidden sm:inline-flex">
                  <DemoUnlockBadge feature="zen" show inverted compact />
                </span>
              )}
              {newFeatures?.has('zen') && !demoMode && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full border border-[var(--surface)] bg-white dark:bg-[#d8efe2]"
                />
              )}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
