import type { DeskSettings, TimerMode } from '../types/desk.ts';

export function clampMinutes(value: number, min = 1, max = 120): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function getModeDurationSeconds(
  mode: TimerMode,
  settings: Pick<
    DeskSettings,
    'focusMinutes' | 'shortBreakMinutes' | 'longBreakMinutes'
  >,
): number {
  if (mode === 'shortBreak') return clampMinutes(settings.shortBreakMinutes) * 60;
  if (mode === 'longBreak') return clampMinutes(settings.longBreakMinutes) * 60;
  return clampMinutes(settings.focusMinutes) * 60;
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function calculateProgress(
  remainingSeconds: number,
  totalSeconds: number,
): number {
  if (totalSeconds <= 0) return 0;
  const elapsed = totalSeconds - Math.max(0, remainingSeconds);
  return Math.max(0, Math.min(1, elapsed / totalSeconds));
}

export function calculateRemainingFromEnd(
  endTimestampMs: number,
  nowMs: number,
): number {
  return Math.max(0, Math.ceil((endTimestampMs - nowMs) / 1000));
}

export function calculateElapsedFromStart(
  startTimestampMs: number,
  nowMs: number,
): number {
  return Math.max(0, Math.floor((nowMs - startTimestampMs) / 1000));
}

export function calculateFlowtimeBreakMinutes(elapsedSeconds: number): number {
  const focusMinutes = Math.max(1, Math.round(elapsedSeconds / 60));
  return Math.max(1, Math.min(30, Math.round(focusMinutes / 5)));
}

export const BREAK_MICRO_PROMPTS: string[] = [
  'Look 20 feet away for 20 seconds to soften eye strain.',
  'Drop your shoulders away from your ears and unclench your jaw.',
  'Take a slow sip of water before your next round.',
  'Roll your wrists gently and stretch your fingers wide.',
  'Stand up, reach overhead, and take three easy breaths.',
  'Rest your palms gently over your closed eyes for 15 seconds.',
];

export function getBreakMicroPrompt(seedIndex: number): string {
  const safe = Math.abs(Math.floor(seedIndex)) % BREAK_MICRO_PROMPTS.length;
  return BREAK_MICRO_PROMPTS[safe];
}

export function getNextModeAfterCompletion(
  currentMode: TimerMode,
  completedFocusCount: number,
  longBreakInterval: number,
): { nextMode: TimerMode; nextCycleCount: number } {
  const safeInterval = Math.max(2, Math.round(longBreakInterval || 4));
  if (currentMode === 'focus' || currentMode === 'flowtime') {
    const nextCount = completedFocusCount + 1;
    if (nextCount % safeInterval === 0) {
      return { nextMode: 'longBreak', nextCycleCount: nextCount };
    }
    return { nextMode: 'shortBreak', nextCycleCount: nextCount };
  }
  return { nextMode: 'focus', nextCycleCount: completedFocusCount };
}

export function getModeLabel(mode: TimerMode): string {
  switch (mode) {
    case 'focus':
      return 'Focus';
    case 'shortBreak':
      return 'Short Break';
    case 'longBreak':
      return 'Long Break';
    case 'flowtime':
      return 'Flowtime';
  }
}

export function getModePrompt(mode: TimerMode): string {
  switch (mode) {
    case 'focus':
      return 'One gentle pomodoro at a time.';
    case 'shortBreak':
      return 'Soften your gaze and stretch.';
    case 'longBreak':
      return 'Step away from the desk for a calm reset.';
    case 'flowtime':
      return 'Work at your own pace — earn a calm break.';
  }
}

export function isBreakMode(mode: TimerMode): boolean {
  return mode === 'shortBreak' || mode === 'longBreak';
}

export interface ModeTransitionResult {
  mode: TimerMode;
  totalSeconds: number;
  remainingSeconds: number;
  elapsedSeconds: number;
  isRunning: boolean;
  endTimestampMs: number | null;
  flowStartTimestampMs: number | null;
}

/**
 * Predictable manual mode transition rule:
 * - Switching manually from a running Focus session into Short Break or Long Break
 *   keeps the session flowing by starting the break countdown seamlessly from the
 *   configured break duration.
 * - All other manual mode switches stop cleanly in the Ready state at the target
 *   mode's configured duration (or 0 for Flowtime).
 */
export function resolveModeTransition(params: {
  currentMode: TimerMode;
  targetMode: TimerMode;
  isRunning: boolean;
  settings: Pick<
    DeskSettings,
    'focusMinutes' | 'shortBreakMinutes' | 'longBreakMinutes'
  >;
  nowMs?: number;
}): ModeTransitionResult {
  const { currentMode, targetMode, isRunning, settings, nowMs = Date.now() } = params;

  if (targetMode === 'flowtime') {
    return {
      mode: 'flowtime',
      totalSeconds: getModeDurationSeconds('focus', settings),
      remainingSeconds: 0,
      elapsedSeconds: 0,
      isRunning: false,
      endTimestampMs: null,
      flowStartTimestampMs: null,
    };
  }

  const durationSeconds = getModeDurationSeconds(targetMode, settings);
  const keepRunningBreak =
    isRunning && currentMode === 'focus' && isBreakMode(targetMode);

  return {
    mode: targetMode,
    totalSeconds: durationSeconds,
    remainingSeconds: durationSeconds,
    elapsedSeconds: 0,
    isRunning: keepRunningBreak,
    endTimestampMs: keepRunningBreak ? nowMs + durationSeconds * 1000 : null,
    flowStartTimestampMs: null,
  };
}

export function getPrimaryActionLabel(
  mode: TimerMode,
  isRunning: boolean,
  remainingSeconds: number,
  totalSeconds: number,
  elapsedSeconds = 0,
): string {
  if (isRunning) return 'Pause';
  if (mode === 'flowtime') {
    return elapsedSeconds > 0 ? 'Resume Flow' : 'Start Flow';
  }
  const isPartiallyElapsed = remainingSeconds < totalSeconds && remainingSeconds > 0;
  if (isBreakMode(mode)) {
    return isPartiallyElapsed ? 'Resume Break' : 'Start Break';
  }
  return isPartiallyElapsed ? 'Resume' : 'Start Focus';
}

export function getModeStatusLabel(
  mode: TimerMode,
  isRunning: boolean,
  remainingSeconds: number,
  totalSeconds: number,
  elapsedSeconds = 0,
  earnedBreakMin = 1,
): string {
  if (mode === 'flowtime') {
    if (isRunning) return `In flow · ~${earnedBreakMin}m break earned`;
    if (elapsedSeconds > 0) return `Paused · ~${earnedBreakMin}m break earned`;
    return 'Count up freely';
  }
  if (isRunning) {
    return isBreakMode(mode) ? 'Resting' : 'In pomodoro';
  }
  if (remainingSeconds < totalSeconds && remainingSeconds > 0) {
    return 'Paused';
  }
  return 'Ready';
}
