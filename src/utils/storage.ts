import {
  DEFAULT_SETTINGS,
  normalizeAmbientVolumes,
  normalizeVisibleAmbientChannels,
  type DeskData,
  type TimerMode,
} from '../types/desk';
import { createEmptyDeskData } from './seedData';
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
  flowStartTimestampMs?: number | null;
}

export function loadDeskData(): DeskData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createEmptyDeskData();
    }
    const parsed = JSON.parse(raw) as Partial<DeskData>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.tasks)) {
      return createEmptyDeskData();
    }
    return {
      version: 1,
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
        ambientVolumes: normalizeAmbientVolumes(parsed.settings?.ambientVolumes),
        visibleAmbientChannels: normalizeVisibleAmbientChannels(
          parsed.settings?.visibleAmbientChannels,
        ),
        ambientWarmth:
          typeof parsed.settings?.ambientWarmth === 'number' &&
          Number.isFinite(parsed.settings.ambientWarmth)
            ? Math.max(0, Math.min(1, parsed.settings.ambientWarmth))
            : DEFAULT_SETTINGS.ambientWarmth,
        ambientDrift:
          typeof parsed.settings?.ambientDrift === 'number' &&
          Number.isFinite(parsed.settings.ambientDrift)
            ? Math.max(0, Math.min(1, parsed.settings.ambientDrift))
            : DEFAULT_SETTINGS.ambientDrift,
        ambientFadeMs:
          typeof parsed.settings?.ambientFadeMs === 'number' &&
          Number.isFinite(parsed.settings.ambientFadeMs)
            ? Math.max(150, Math.min(4000, Math.round(parsed.settings.ambientFadeMs)))
            : DEFAULT_SETTINGS.ambientFadeMs,
      },
      tasks: parsed.tasks,
      activeTaskId:
        typeof parsed.activeTaskId === 'string' ? parsed.activeTaskId : null,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      scratchpad: Array.isArray(parsed.scratchpad) ? parsed.scratchpad : [],
      tags: Array.isArray(parsed.tags) ? parsed.tags : [],
      unlockBadges:
        parsed.unlockBadges && typeof parsed.unlockBadges === 'object'
          ? parsed.unlockBadges
          : {},
      ...(typeof parsed.totalXp === 'number' && Number.isFinite(parsed.totalXp)
        ? { totalXp: Math.max(0, Math.floor(parsed.totalXp)) }
        : {}),
    };
  } catch {
    return createEmptyDeskData();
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
      parsed.mode === 'shortBreak' ||
      parsed.mode === 'longBreak' ||
      parsed.mode === 'flowtime'
        ? parsed.mode
        : 'focus';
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
    const flowStartTimestampMs =
      typeof parsed.flowStartTimestampMs === 'number' && Number.isFinite(parsed.flowStartTimestampMs)
        ? parsed.flowStartTimestampMs
        : null;
    const isRunning =
      mode === 'flowtime'
        ? Boolean(parsed.isRunning) && flowStartTimestampMs !== null
        : Boolean(parsed.isRunning) && endTimestampMs !== null;
    const remainingSeconds =
      mode === 'flowtime'
        ? Math.max(0, Math.round(Number(parsed.remainingSeconds) || 0))
        : isRunning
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
      endTimestampMs: mode !== 'flowtime' && isRunning ? endTimestampMs : null,
      flowStartTimestampMs: mode === 'flowtime' && isRunning ? flowStartTimestampMs : null,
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

function sweepStilldeskKeys(storage: Storage, preserveKeys: Set<string>): void {
  const keysToRemove: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key && key.toLowerCase().startsWith('stilldesk') && !preserveKeys.has(key)) {
      keysToRemove.push(key);
    }
  }
  for (const key of keysToRemove) {
    storage.removeItem(key);
  }
}

export function clearStoredDeskData(preserveKeys: string[] = []): void {
  const preserveSet = new Set(preserveKeys);
  try {
    if (!preserveSet.has(STORAGE_KEY)) {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    if (!preserveSet.has(TIMER_STORAGE_KEY)) {
      window.localStorage.removeItem(TIMER_STORAGE_KEY);
    }
    sweepStilldeskKeys(window.localStorage, preserveSet);
  } catch {
    // Ignore storage failures gracefully
  }
  try {
    sweepStilldeskKeys(window.sessionStorage, preserveSet);
  } catch {
    // Ignore storage failures gracefully
  }
}
