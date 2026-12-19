import {
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  Minus,
  Plus,
  Wind,
  CheckCircle2,
} from 'lucide-react';
import type { Task, TimerMode } from '../types/desk';
import {
  calculateProgress,
  formatTime,
  getModeLabel,
  getModePrompt,
} from '../utils/timer';

interface TimerRingProps {
  mode: TimerMode;
  remainingSeconds: number;
  totalSeconds: number;
  isRunning: boolean;
  cycleCount: number;
  longBreakInterval: number;
  activeTask: Task | null;
  onSelectMode: (mode: TimerMode) => void;
  onToggleRun: () => void;
  onReset: () => void;
  onSkip: () => void;
  onAdjustSeconds: (delta: number) => void;
  onOpenBreathing: () => void;
  onGoToTasks: () => void;
}

const MODES: TimerMode[] = ['focus', 'shortBreak', 'longBreak'];

function getAccentVar(mode: TimerMode): string {
  if (mode === 'shortBreak') return 'var(--accent-short)';
  if (mode === 'longBreak') return 'var(--accent-long)';
  return 'var(--accent-focus)';
}

function getAccentSoftVar(mode: TimerMode): string {
  if (mode === 'shortBreak') return 'var(--accent-short-soft)';
  if (mode === 'longBreak') return 'var(--accent-long-soft)';
  return 'var(--accent-focus-soft)';
}

export function TimerRing({
  mode,
  remainingSeconds,
  totalSeconds,
  isRunning,
  cycleCount,
  longBreakInterval,
  activeTask,
  onSelectMode,
  onToggleRun,
  onReset,
  onSkip,
  onAdjustSeconds,
  onOpenBreathing,
  onGoToTasks,
}: TimerRingProps) {
  const progress = calculateProgress(remainingSeconds, totalSeconds);
  const accent = getAccentVar(mode);
  const accentSoft = getAccentSoftVar(mode);

  const size = 296;
  const strokeWidth = 10;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const safeInterval = Math.max(2, longBreakInterval);
  const positionInCycle = cycleCount % safeInterval;
  const displayBlock = mode === 'focus' ? positionInCycle + 1 : positionInCycle === 0 ? safeInterval : positionInCycle;

  return (
    <section
      aria-label="Focus timer"
      className="flex flex-col items-center rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-4 py-5 sm:px-10 sm:py-10"
    >
      {/* Interactive mode switcher */}
      <div
        role="tablist"
        aria-label="Timer modes"
        className="inline-flex items-center gap-1 rounded-xl bg-[var(--surface-subtle)] p-1"
      >
        {MODES.map((m) => {
          const active = mode === m;
          return (
            <button
              key={m}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => onSelectMode(m)}
              className={`rounded-lg px-3 sm:px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer ${
                active
                  ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {getModeLabel(m)}
            </button>
          );
        })}
      </div>

      {/* Subtle cycle meta line (no pills) */}
      <p className="mt-3.5 sm:mt-5 text-xs text-[var(--text-secondary)] flex items-center gap-2">
        <span>{getModePrompt(mode)}</span>
        <span aria-hidden="true">·</span>
        <span className="tabular-nums">
          Pomodoro {displayBlock} of {safeInterval}
        </span>
      </p>

      {/* Circular breathing progress ring */}
      <div className="relative mt-4 sm:mt-6 flex items-center justify-center">
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-4 rounded-full transition-opacity duration-500 ${
            isRunning ? 'animate-calm-breathe' : 'opacity-0'
          }`}
          style={{
            background: `radial-gradient(circle, ${accentSoft} 0%, transparent 72%)`,
          }}
        />
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="relative w-[236px] sm:w-[296px] max-w-full h-auto"
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={`color-mix(in srgb, ${accent} 14%, var(--surface-subtle))`}
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={accent}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={progress === 0 ? circumference - 0.5 : dashOffset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            style={{
              transition: isRunning
                ? 'stroke-dashoffset 600ms linear, stroke 250ms ease'
                : 'stroke-dashoffset 280ms cubic-bezier(0.16, 1, 0.3, 1), stroke 250ms ease',
            }}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <div
            data-testid="timer-display"
            aria-live="off"
            className="text-[58px] sm:text-[64px] font-medium leading-none tracking-[-0.03em] text-[var(--text-primary)] tabular-nums"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {formatTime(remainingSeconds)}
          </div>

          <div className="mt-3 text-xs font-medium text-[var(--text-secondary)]">
            {isRunning
              ? mode === 'focus'
                ? 'In pomodoro'
                : 'Resting'
              : remainingSeconds < totalSeconds && remainingSeconds > 0
                ? 'Paused'
                : 'Ready'}
          </div>

          {/* Quick +/- 1 minute buttons */}
          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              onClick={() => onAdjustSeconds(-60)}
              aria-label="Subtract 1 minute"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="text-[11px] text-[var(--text-muted)] tabular-nums min-w-[44px] text-center">
              {Math.round(totalSeconds / 60)} min
            </span>
            <button
              type="button"
              onClick={() => onAdjustSeconds(60)}
              aria-label="Add 1 minute"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Cycle dot progression */}
      <div
        className="mt-3.5 sm:mt-5 flex items-center gap-2"
        aria-label={`${positionInCycle} of ${safeInterval} pomodoros completed in current cycle`}
      >
        {Array.from({ length: safeInterval }).map((_, i) => {
          const done = i < positionInCycle || (mode === 'longBreak' && positionInCycle === 0);
          return (
            <span
              key={i}
              className="h-2 w-2 rounded-full transition-colors duration-200"
              style={{
                backgroundColor: done ? accent : 'var(--border-strong)',
              }}
            />
          );
        })}
      </div>

      {/* Primary controls */}
      <div className="mt-5 sm:mt-7 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={onReset}
          aria-label="Reset timer"
          className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleRun}
          className="inline-flex h-12 min-w-[152px] items-center justify-center gap-2.5 rounded-2xl px-7 text-sm font-semibold text-white transition-all duration-150 active:scale-[0.98] cursor-pointer dark:text-[#0f1714]"
          style={{ backgroundColor: accent }}
        >
          {isRunning ? (
            <>
              <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>{remainingSeconds < totalSeconds && remainingSeconds > 0 ? 'Resume' : 'Start Focus'}</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onSkip}
          aria-label="Skip to next phase"
          className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <SkipForward className="h-4 w-4" />
        </button>
      </div>

      {/* Active task readout or break breathing invite */}
      <div className="mt-5 sm:mt-7 w-full max-w-md border-t border-[var(--border)] pt-4 sm:pt-5 text-center">
        {mode === 'focus' ? (
          activeTask ? (
            <button
              type="button"
              onClick={onGoToTasks}
              className="group inline-flex max-w-full flex-col items-center gap-1 cursor-pointer"
            >
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                Focusing on · {activeTask.category}
              </span>
              <span className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-focus)] transition-colors truncate max-w-full">
                {activeTask.completed && (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-focus)]" />
                )}
                <span className="truncate">{activeTask.title}</span>
              </span>
              <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                {activeTask.completedPomodoros} / {activeTask.estimatedPomodoros} pomodoros logged
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onGoToTasks}
              className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-focus)] transition-colors cursor-pointer"
            >
              No task selected — pick one from your checklist below
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={onOpenBreathing}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--surface-subtle)] px-4 py-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <Wind className="h-4 w-4 text-[var(--accent-short)]" aria-hidden="true" />
            <span>Open guided breathing pacer</span>
          </button>
        )}
      </div>
    </section>
  );
}
