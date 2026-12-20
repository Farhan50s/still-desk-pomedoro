import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  Timer,
  CheckSquare,
  Tag,
  BarChart3,
  BookOpen,
  Maximize2,
  Volume2,
  VolumeX,
  Wind,
  Sun,
  Moon,
  Sparkles,
  SlidersHorizontal,
  CornerDownLeft,
} from 'lucide-react';
import type { AppView, DeskTheme, Task, TimerMode } from '../types/desk';

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  isRunning: boolean;
  mode: TimerMode;
  theme: DeskTheme;
  ambientMuted: boolean;
  unlockedViews: Set<AppView>;
  flowtimeUnlocked: boolean;
  zenUnlocked: boolean;
  soundscapeUnlocked: boolean;
  breathingUnlocked: boolean;
  paperThemeUnlocked?: boolean;
  darkThemeUnlocked?: boolean;
  tasks: Task[];
  activeTaskId: string | null;
  onToggleRun: () => void;
  onReset: () => void;
  onSkip: () => void;
  onSelectMode: (mode: TimerMode) => void;
  onChangeView: (view: AppView) => void;
  onSelectTask: (taskId: string) => void;
  onEnterZen: () => void;
  onOpenSoundscape: () => void;
  onToggleMute: () => void;
  onOpenBreathing: () => void;
  onSetTheme: (theme: DeskTheme) => void;
  onOpenJourney: () => void;
  onOpenPreferences: () => void;
}

interface PaletteCommand {
  id: string;
  group: 'Timer' | 'Navigate' | 'Calm' | 'Appearance' | 'Tasks';
  label: string;
  hint?: string;
  keywords: string;
  Icon: typeof Timer;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  isRunning,
  mode,
  theme,
  ambientMuted,
  unlockedViews,
  flowtimeUnlocked,
  zenUnlocked,
  soundscapeUnlocked,
  breathingUnlocked,
  paperThemeUnlocked = true,
  darkThemeUnlocked = true,
  tasks,
  activeTaskId,
  onToggleRun,
  onReset,
  onSkip,
  onSelectMode,
  onChangeView,
  onSelectTask,
  onEnterZen,
  onOpenSoundscape,
  onToggleMute,
  onOpenBreathing,
  onSetTheme,
  onOpenJourney,
  onOpenPreferences,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const commands = useMemo<PaletteCommand[]>(() => {
    const items: PaletteCommand[] = [
      {
        id: 'timer-toggle',
        group: 'Timer',
        label: isRunning ? 'Pause timer' : 'Start timer',
        hint: 'Space',
        keywords: 'start pause resume play stop timer focus break',
        Icon: isRunning ? Pause : Play,
        run: onToggleRun,
      },
      {
        id: 'timer-reset',
        group: 'Timer',
        label: 'Reset timer',
        hint: 'R',
        keywords: 'reset restart clear timer',
        Icon: RotateCcw,
        run: onReset,
      },
    ];

    if (mode !== 'flowtime') {
      items.push({
        id: 'timer-skip',
        group: 'Timer',
        label: 'Skip to next phase',
        hint: 'S',
        keywords: 'skip next phase break focus',
        Icon: SkipForward,
        run: onSkip,
      });
    }

    items.push(
      {
        id: 'mode-focus',
        group: 'Timer',
        label: 'Switch to Focus',
        hint: '1',
        keywords: 'focus pomodoro work session',
        Icon: Timer,
        run: () => onSelectMode('focus'),
      },
      {
        id: 'mode-short',
        group: 'Timer',
        label: 'Switch to Short Break',
        hint: '2',
        keywords: 'short break rest pause',
        Icon: Timer,
        run: () => onSelectMode('shortBreak'),
      },
      {
        id: 'mode-long',
        group: 'Timer',
        label: 'Switch to Long Break',
        hint: '3',
        keywords: 'long break rest recharge',
        Icon: Timer,
        run: () => onSelectMode('longBreak'),
      },
    );

    if (flowtimeUnlocked) {
      items.push({
        id: 'mode-flow',
        group: 'Timer',
        label: 'Switch to Flowtime',
        keywords: 'flowtime open ended stopwatch',
        Icon: Timer,
        run: () => onSelectMode('flowtime'),
      });
    }

    // Navigation (unlocked views only)
    const navDefs: Array<{ id: AppView; label: string; Icon: typeof Timer; keywords: string }> = [
      { id: 'focus', label: 'Go to Focus', Icon: Timer, keywords: 'home timer focus desk' },
      { id: 'tasks', label: 'Go to Tasks', Icon: CheckSquare, keywords: 'tasks checklist todo queue' },
      { id: 'tags', label: 'Go to Tags', Icon: Tag, keywords: 'tags labels categories' },
      { id: 'insights', label: 'Go to Insights', Icon: BarChart3, keywords: 'insights stats charts streak peak hours' },
      { id: 'notes', label: 'Go to Notes', Icon: BookOpen, keywords: 'notes journal reflections' },
    ];
    for (const nav of navDefs) {
      if (unlockedViews.has(nav.id)) {
        items.push({
          id: `nav-${nav.id}`,
          group: 'Navigate',
          label: nav.label,
          keywords: nav.keywords,
          Icon: nav.Icon,
          run: () => onChangeView(nav.id),
        });
      }
    }

    items.push(
      {
        id: 'open-journey',
        group: 'Navigate',
        label: 'Open Your Quiet Journey',
        keywords: 'journey level progress unlocks roadmap',
        Icon: Sparkles,
        run: onOpenJourney,
      },
      {
        id: 'open-prefs',
        group: 'Navigate',
        label: 'Open Preferences',
        keywords: 'settings preferences durations notifications mcp',
        Icon: SlidersHorizontal,
        run: onOpenPreferences,
      },
    );

    // Calm tools
    if (zenUnlocked) {
      items.push({
        id: 'calm-zen',
        group: 'Calm',
        label: 'Enter Zen Mode',
        hint: 'Z',
        keywords: 'zen fullscreen calm backdrop photo',
        Icon: Maximize2,
        run: onEnterZen,
      });
    }
    if (soundscapeUnlocked) {
      items.push(
        {
          id: 'calm-soundscape',
          group: 'Calm',
          label: 'Open Soundscape mixer',
          keywords: 'sound ambient rain fireplace noise mixer audio',
          Icon: Volume2,
          run: onOpenSoundscape,
        },
        {
          id: 'calm-mute',
          group: 'Calm',
          label: ambientMuted ? 'Unmute ambient audio' : 'Mute ambient audio',
          hint: 'M',
          keywords: 'mute unmute silence sound audio',
          Icon: ambientMuted ? Volume2 : VolumeX,
          run: onToggleMute,
        },
      );
    }
    if (breathingUnlocked) {
      items.push({
        id: 'calm-breathing',
        group: 'Calm',
        label: 'Open Guided breathing',
        keywords: 'breathe breathing pacer calm inhale exhale',
        Icon: Wind,
        run: onOpenBreathing,
      });
    }

    // Appearance themes (unlocked only)
    items.push({
      id: 'theme-light',
      group: 'Appearance',
      label: 'Theme: Light Mist',
      hint: theme === 'light' ? 'Active' : undefined,
      keywords: 'theme light mist bright',
      Icon: Sun,
      run: () => onSetTheme('light'),
    });
    if (paperThemeUnlocked) {
      items.push({
        id: 'theme-paper',
        group: 'Appearance',
        label: 'Theme: Warm Paper',
        hint: theme === 'paper' ? 'Active' : undefined,
        keywords: 'theme paper warm sepia cream reading',
        Icon: BookOpen,
        run: () => onSetTheme('paper'),
      });
    }
    if (darkThemeUnlocked) {
      items.push({
        id: 'theme-dark',
        group: 'Appearance',
        label: 'Theme: Evening Pine',
        hint: theme === 'dark' ? 'Active' : undefined,
        keywords: 'theme dark night evening pine',
        Icon: Moon,
        run: () => onSetTheme('dark'),
      });
    }

    // Quick task switch (open tasks only)
    const openTasks = tasks.filter((t) => !t.completed).slice(0, 5);
    for (const task of openTasks) {
      items.push({
        id: `task-${task.id}`,
        group: 'Tasks',
        label: `Focus on: ${task.title}`,
        hint: task.id === activeTaskId ? 'Active' : task.category,
        keywords: `task focus ${task.title} ${task.category}`,
        Icon: CheckSquare,
        run: () => {
          onSelectTask(task.id);
          onChangeView('focus');
        },
      });
    }

    return items;
  }, [
    isRunning,
    mode,
    theme,
    ambientMuted,
    unlockedViews,
    flowtimeUnlocked,
    zenUnlocked,
    soundscapeUnlocked,
    breathingUnlocked,
    paperThemeUnlocked,
    darkThemeUnlocked,
    tasks,
    activeTaskId,
    onToggleRun,
    onReset,
    onSkip,
    onSelectMode,
    onChangeView,
    onSelectTask,
    onEnterZen,
    onOpenSoundscape,
    onToggleMute,
    onOpenBreathing,
    onSetTheme,
    onOpenJourney,
    onOpenPreferences,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    const tokens = q.split(/\s+/).filter(Boolean);
    return commands.filter((cmd) => {
      const haystack = `${cmd.label} ${cmd.group} ${cmd.keywords}`.toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });
  }, [commands, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      window.requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [open]);

  useEffect(() => {
    if (selectedIndex >= filtered.length) {
      setSelectedIndex(0);
    }
  }, [filtered.length, selectedIndex]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-palette-index="${selectedIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [open, selectedIndex]);

  if (!open) return null;

  const execute = (cmd: PaletteCommand) => {
    onClose();
    cmd.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((idx) => (filtered.length === 0 ? 0 : (idx + 1) % filtered.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((idx) =>
        filtered.length === 0 ? 0 : (idx - 1 + filtered.length) % filtered.length,
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[selectedIndex];
      if (target) execute(target);
    }
  };

  // Group filtered commands while keeping flat keyboard index mapping
  const grouped: Array<{ group: PaletteCommand['group']; entries: Array<{ cmd: PaletteCommand; flatIdx: number }> }> = [];
  filtered.forEach((cmd, flatIdx) => {
    let bucket = grouped.find((g) => g.group === cmd.group);
    if (!bucket) {
      bucket = { group: cmd.group, entries: [] };
      grouped.push(bucket);
    }
    bucket.entries.push({ cmd, flatIdx });
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick command palette"
      data-testid="command-palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/35 px-4 pt-[12vh] sm:pt-[15vh] backdrop-blur-xs"
      onClick={onClose}
      onKeyDown={handleKeyDown}
    >
      <div
        className="w-full max-w-[520px] overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Jump to a timer, view, theme, or task..."
            aria-label="Search commands"
            className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
            Esc
          </kbd>
        </div>

        <div
          ref={listRef}
          className="max-h-[54vh] overflow-y-auto p-2"
          role="listbox"
          aria-label="Available commands"
        >
          {grouped.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--text-muted)]">
              No matching commands found.
            </p>
          ) : (
            grouped.map((section) => (
              <div key={section.group} className="mb-2 last:mb-0">
                <div className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  {section.group}
                </div>
                {section.entries.map(({ cmd, flatIdx }) => {
                  const Icon = cmd.Icon;
                  const active = flatIdx === selectedIndex;
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      data-palette-index={flatIdx}
                      onMouseEnter={() => setSelectedIndex(flatIdx)}
                      onClick={() => execute(cmd)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--accent-focus-soft)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active ? 'text-[var(--accent-focus)]' : 'text-[var(--text-muted)]'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium">{cmd.label}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                        {cmd.hint && <span>{cmd.hint}</span>}
                        {active && (
                          <CornerDownLeft className="h-3 w-3 text-[var(--accent-focus)]" aria-hidden="true" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--surface-subtle)]/55 px-4 py-2 text-[11px] text-[var(--text-muted)]">
          <span>Use ↑ ↓ to navigate · Enter to run</span>
          <span className="hidden sm:inline">⌘K / Ctrl+K anytime</span>
        </div>
      </div>
    </div>
  );
}
