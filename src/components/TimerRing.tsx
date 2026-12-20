import {
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  Minus,
  Plus,
  Wind,
  CheckCircle2,
  PictureInPicture2,
  Coffee,
  RefreshCw,
} from 'lucide-react';
import { useState } from 'react';
import type { Task, TimerMode } from '../types/desk';
import {
  calculateFlowtimeBreakMinutes,
  calculateProgress,
  formatTime,
  getBreakMicroPrompt,
  getModeLabel,
  getModePrompt,
  getModeStatusLabel,
  getPrimaryActionLabel,
  isBreakMode,
} from '../utils/timer';
import { NewFeatureTag } from './NewFeatureTag';
import { DemoUnlockBadge } from './DemoUnlockBadge';
import { getFeatureUnlockTooltip } from '../utils/journey';

interface TimerRingProps {
  mode: TimerMode;
  remainingSeconds: number;
  elapsedSeconds?: number;
  totalSeconds: number;
  isRunning: boolean;
  cycleCount: number;
  longBreakInterval: number;
  activeTask: Task | null;
  tasksUnlocked: boolean;
  flowtimeUnlocked: boolean;
  miniTimerUnlocked: boolean;
  breathingUnlocked: boolean;
  flowtimeIsNew?: boolean;
  miniTimerIsNew?: boolean;
  miniTimerOpen?: boolean;
  demoMode?: boolean;
  onSelectMode: (mode: TimerMode) => void;
  onToggleRun: () => void;
  onReset: () => void;
  onSkip: () => void;
  onFinishFlowtime?: () => void;
  onAdjustSeconds: (delta: number) => void;
  onToggleMiniTimer?: () => void;
  onOpenBreathing: () => void;
  onGoToTasks: () => void;
}

const BASE_MODES: TimerMode[] = ['focus', 'shortBreak', 'longBreak'];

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
  elapsedSeconds = 0,
  totalSeconds,
  isRunning,
  cycleCount,
  longBreakInterval,
  activeTask,
  tasksUnlocked,
  flowtimeUnlocked,
  miniTimerUnlocked,
  breathingUnlocked,
  flowtimeIsNew = false,
  miniTimerIsNew = false,
  miniTimerOpen = false,
  demoMode = false,
  onSelectMode,
  onToggleRun,
  onReset,
  onSkip,
  onFinishFlowtime,
  onAdjustSeconds,
  onToggleMiniTimer,
  onOpenBreathing,
  onGoToTasks,
}: TimerRingProps) {
  const [promptOffset, setPromptOffset] = useState(0);
  const isFlowtime = mode === 'flowtime';
  const isBreak = isBreakMode(mode);
  const modes = flowtimeUnlocked ? [...BASE_MODES, 'flowtime' as TimerMode] : BASE_MODES;

  const progress = isFlowtime
    ? Math.min(1, (elapsedSeconds % 3600) / 3600)
    : calculateProgress(remainingSeconds, totalSeconds);
  const accent = getAccentVar(mode);
  const accentSoft = getAccentSoftVar(mode);

  const size = 296;
  const strokeWidth = 10;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const safeInterval = Math.max(2, longBreakInterval);
  const positionInCycle = cycleCount % safeInterval;
  const displayBlock =
    mode === 'focus' || isFlowtime
      ? positionInCycle + 1
      : cycleCount === 0
        ? 1
        : positionInCycle === 0
          ? safeInterval
          : positionInCycle;

  const earnedBreakMin = calculateFlowtimeBreakMinutes(elapsedSeconds);
  const microPrompt = getBreakMicroPrompt(cycleCount + promptOffset);
  const displayTime = isFlowtime ? elapsedSeconds : remainingSeconds;

  return (
    <section
      aria-label="Focus timer"
      className="relative flex flex-col items-center overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-4 py-6 sm:px-10 sm:py-10"
    >
      {/* Soft animated ambient backdrop behind the timer (pure radial gradients for silky 60fps calm) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ${
          isRunning ? 'opacity-90' : 'opacity-45'
        }`}
      >
        <div
          className="animate-timer-ambient-a absolute -top-24 left-1/2 h-[340px] w-[420px] -translate-x-1/2 rounded-full"
          style={{
            background: `radial-gradient(ellipse at 50% 48%, color-mix(in srgb, ${accent} ${isRunning ? '22%' : '14%'}, transparent) 0%, color-mix(in srgb, ${accent} 6%, transparent) 46%, transparent 74%)`,
          }}
        />
        <div
          className="animate-timer-ambient-b absolute -bottom-24 right-[-10%] h-[280px] w-[340px] rounded-full"
          style={{
            background: `radial-gradient(ellipse at 50% 50%, color-mix(in srgb, #e4be7a ${isRunning ? '16%' : '10%'}, transparent) 0%, color-mix(in srgb, ${accent} 6%, transparent) 48%, transparent 74%)`,
          }}
        />
      </div>

      {/* Subtle desktop Floating Mini Timer pop-out (Document PiP) */}
      {miniTimerUnlocked && onToggleMiniTimer && (
        <button
          type="button"
          onClick={onToggleMiniTimer}
          title={
            demoMode
              ? `Floating mini timer — ${getFeatureUnlockTooltip('miniTimer')}`
              : miniTimerOpen
                ? 'Close floating mini timer'
                : 'Pop out floating mini timer'
          }
          aria-label={miniTimerOpen ? 'Close floating mini timer' : 'Pop out floating mini timer'}
          className={`hidden md:flex absolute top-5 right-5 z-10 h-8 w-8 items-center justify-center rounded-xl transition-colors cursor-pointer ${
            miniTimerOpen
              ? 'bg-[var(--accent-focus-soft)] text-[var(--accent-focus)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
          }`}
        >
          <PictureInPicture2 className="h-4 w-4" aria-hidden="true" />
          {miniTimerIsNew && (
            <span
              aria-hidden="true"
              className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-[var(--accent-focus)]"
            />
          )}
        </button>
      )}

      {/* Interactive mode switcher */}
      <div
        role="tablist"
        aria-label="Timer modes"
        className="relative z-10 inline-flex max-w-full items-center gap-0.5 sm:gap-1 rounded-xl bg-[var(--surface-subtle)]/90 p-1 backdrop-blur-xs"
      >
        {modes.map((m) => {
          const active = mode === m;
          const showNew = m === 'flowtime' && flowtimeIsNew;
          return (
            <button
              key={m}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => onSelectMode(m)}
              className={`relative inline-flex items-center gap-1 rounded-lg px-2 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer ${
                active
                  ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{getModeLabel(m)}</span>
              {m === 'flowtime' && (
                <span className="hidden sm:inline-flex">
                  <DemoUnlockBadge feature="flowtime" show={demoMode} compact />
                </span>
              )}
              {showNew && !demoMode && <NewFeatureTag compact className="hidden sm:inline-flex" />}
              {showNew && !demoMode && (
                <span
                  aria-hidden="true"
                  className="sm:hidden h-1.5 w-1.5 rounded-full bg-[var(--accent-focus)]"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Subtle cycle meta line */}
      <p className="relative z-10 mt-3.5 sm:mt-5 text-xs text-[var(--text-secondary)] flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center">
        <span>{getModePrompt(mode)}</span>
        {!isFlowtime && (
          <>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Pomodoro {displayBlock} of {safeInterval}
            </span>
          </>
        )}
      </p>

      {/* Circular breathing progress ring */}
      <div className="relative z-10 mt-4 sm:mt-6 flex items-center justify-center">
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
            className="text-[56px] sm:text-[64px] font-medium leading-none tracking-[-0.03em] text-[var(--text-primary)] tabular-nums"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {formatTime(displayTime)}
          </div>

          <div
            data-testid="timer-status"
            className="mt-3 text-xs font-medium text-[var(--text-secondary)]"
          >
            {getModeStatusLabel(
              mode,
              isRunning,
              remainingSeconds,
              totalSeconds,
              elapsedSeconds,
              earnedBreakMin,
            )}
          </div>

          {/* Quick +/- 1 minute buttons (hidden during Flowtime) */}
          {!isFlowtime && (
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
          )}
        </div>
      </div>

      {/* Cycle dot progression */}
      {!isFlowtime && (
        <div
          className="relative z-10 mt-3.5 sm:mt-5 flex items-center gap-2"
          aria-label={`${positionInCycle} of ${safeInterval} pomodoros completed in current cycle`}
        >
          {Array.from({ length: safeInterval }).map((_, i) => {
            const done =
              i < positionInCycle || (mode === 'longBreak' && positionInCycle === 0);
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
      )}

      {/* Primary controls */}
      <div className="relative z-10 mt-5 sm:mt-7 flex items-center justify-center gap-3">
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
          data-testid="timer-primary-button"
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
              <span>
                {getPrimaryActionLabel(
                  mode,
                  isRunning,
                  remainingSeconds,
                  totalSeconds,
                  elapsedSeconds,
                )}
              </span>
            </>
          )}
        </button>

        {isFlowtime ? (
          <button
            type="button"
            disabled={elapsedSeconds < 60}
            onClick={onFinishFlowtime}
            title={
              elapsedSeconds < 60
                ? 'Focus for at least 1 minute to earn a break'
                : `Finish & take a ${earnedBreakMin}m break`
            }
            aria-label={`Finish flowtime and take a ${earnedBreakMin} minute break`}
            className="inline-flex h-12 items-center gap-1.5 rounded-2xl border border-[var(--border)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)] disabled:opacity-40 cursor-pointer"
          >
            <Coffee className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Take break</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onSkip}
            aria-label="Skip to next phase"
            className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Break micro-prompts (always gentle & helpful) OR Active task readout (when Tasks unlocked) */}
      {isBreak ? (
        <div className="relative z-10 mt-5 sm:mt-7 w-full max-w-md border-t border-[var(--border)] pt-4 sm:pt-5 text-center space-y-3">
          <div className="flex items-center justify-center gap-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            <span>{microPrompt}</span>
            <button
              type="button"
              onClick={() => setPromptOffset((n) => n + 1)}
              aria-label="Show another break suggestion"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
          {breathingUnlocked && (
            <button
              type="button"
              onClick={onOpenBreathing}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--surface-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              <Wind className="h-3.5 w-3.5 text-[var(--accent-short)]" aria-hidden="true" />
              <span>Open guided breathing pacer</span>
            </button>
          )}
        </div>
      ) : tasksUnlocked ? (
        <div className="relative z-10 mt-5 sm:mt-7 w-full max-w-md border-t border-[var(--border)] pt-4 sm:pt-5 text-center">
          {activeTask ? (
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
              {activeTask.completedPomodoros > 0 && (
                <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                  {activeTask.completedPomodoros} / {activeTask.estimatedPomodoros} pomodoros logged
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={onGoToTasks}
              className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-focus)] transition-colors cursor-pointer"
            >
              No task selected — add or pick one
            </button>
          )}
        </div>
      ) : null}
    </section>
  );
}
