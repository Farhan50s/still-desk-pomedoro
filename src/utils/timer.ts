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

export function getNextModeAfterCompletion(
  currentMode: TimerMode,
  completedFocusCount: number,
  longBreakInterval: number,
): { nextMode: TimerMode; nextCycleCount: number } {
  const safeInterval = Math.max(2, Math.round(longBreakInterval || 4));
  if (currentMode === 'focus') {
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
  }
}
