import { DEFAULT_SETTINGS, type DeskData, type TimerMode } from '../types/desk';
import { createSeedData } from './seedData';
import { calculateRemainingFromEnd } from './timer';

const STORAGE_KEY = 'stilldesk_state_v1';
const TIMER_STORAGE_KEY = 'stilldesk_timer_v1';

export interface PersistedTimerRuntime {
  mode: TimerMode;
  totalSeconds: number;
  remainingSeconds: number;
  isRunning: boolean;
  cycleCount: number;
  endTimestampMs: number | null;
}

export function loadDeskData(): DeskData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createSeedData();
    }
    const parsed = JSON.parse(raw) as Partial<DeskData>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.tasks)) {
      return createSeedData();
    }
    return {
      version: 1,
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
        ambientVolumes: {
          ...DEFAULT_SETTINGS.ambientVolumes,
          ...(parsed.settings?.ambientVolumes ?? {}),
        },
      },
      tasks: parsed.tasks,
      activeTaskId:
        typeof parsed.activeTaskId === 'string' ? parsed.activeTaskId : null,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      scratchpad: Array.isArray(parsed.scratchpad) ? parsed.scratchpad : [],
    };
  } catch {
    return createSeedData();
  }
}

export function saveDeskData(data: DeskData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota or private mode storage failures gracefully
  }
}

export function loadTimerRuntime(fallbackSeconds: number): PersistedTimerRuntime {
  const fallback: PersistedTimerRuntime = {
    mode: 'focus',
    totalSeconds: fallbackSeconds,
    remainingSeconds: fallbackSeconds,
    isRunning: false,
    cycleCount: 0,
    endTimestampMs: null,
  };
  try {
    const raw = window.localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedTimerRuntime>;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const mode: TimerMode =
      parsed.mode === 'shortBreak' || parsed.mode === 'longBreak' ? parsed.mode : 'focus';
    const totalSeconds =
      typeof parsed.totalSeconds === 'number' && Number.isFinite(parsed.totalSeconds)
        ? Math.max(60, Math.min(120 * 60, Math.round(parsed.totalSeconds)))
        : fallbackSeconds;
    const cycleCount =
      typeof parsed.cycleCount === 'number' && Number.isFinite(parsed.cycleCount)
        ? Math.max(0, Math.round(parsed.cycleCount))
        : 0;
    const endTimestampMs =
      typeof parsed.endTimestampMs === 'number' && Number.isFinite(parsed.endTimestampMs)
        ? parsed.endTimestampMs
        : null;
    const isRunning = Boolean(parsed.isRunning) && endTimestampMs !== null;
    const remainingSeconds = isRunning
      ? calculateRemainingFromEnd(endTimestampMs!, Date.now())
      : typeof parsed.remainingSeconds === 'number' && Number.isFinite(parsed.remainingSeconds)
        ? Math.max(0, Math.min(120 * 60, Math.round(parsed.remainingSeconds)))
        : totalSeconds;

    return {
      mode,
      totalSeconds,
      remainingSeconds,
      isRunning,
      cycleCount,
      endTimestampMs: isRunning ? endTimestampMs : null,
    };
  } catch {
    return fallback;
  }
}

export function saveTimerRuntime(timer: PersistedTimerRuntime): void {
  try {
    window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(timer));
  } catch {
    // Ignore storage failures gracefully
  }
}
