import {
  AMBIENT_CHANNELS,
  CHIME_OPTIONS,
  TASK_CATEGORIES,
  ZEN_BACKDROPS,
  normalizeAmbientVolumes,
  normalizeVisibleAmbientChannels,
  type AmbientChannelId,
  type AppView,
  type BackdropId,
  type ChimeTone,
  type DeskData,
  type FocusSession,
  type StudyNote,
  type Task,
  type TaskCategory,
  type TimerMode,
} from '../types/desk.ts';
import {
  calculateRemainingFromEnd,
  clampMinutes,
  formatTime,
  getModeDurationSeconds,
  getNextModeAfterCompletion,
  resolveModeTransition,
} from '../utils/timer.ts';
import { pruneExpiredUnlockBadges } from '../utils/journey.ts';
import {
  computeCategoryBreakdown,
  computeDailySeries,
  computeStreaks,
  computeTodayStats,
} from '../utils/stats.ts';
import { createSeedData } from '../utils/seedData.ts';
import type {
  AgentActionEvent,
  JsonRpcRequest,
  JsonRpcResponse,
  McpToolResult,
  ServerDeskSnapshot,
} from './types.ts';

export const MCP_PROTOCOL_VERSION = '2025-03-26';
export const MCP_SERVER_INFO = {
  name: 'stilldesk-mcp',
  version: '1.0.0',
};

const VALID_MODES = new Set<TimerMode>(['focus', 'shortBreak', 'longBreak', 'flowtime']);
const VALID_VIEWS = new Set<AppView>(['focus', 'tasks', 'tags', 'insights', 'notes']);
const VALID_CATEGORIES = new Set<TaskCategory>(TASK_CATEGORIES);
const VALID_CHIMES = new Set<ChimeTone>(CHIME_OPTIONS.map((c) => c.id));
const VALID_BACKDROPS = new Set<BackdropId>(ZEN_BACKDROPS.map((b) => b.id));
const VALID_AMBIENT = new Set<AmbientChannelId>(AMBIENT_CHANNELS.map((c) => c.id));

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

function asString(value: unknown, maxLen = 400): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

function asOptionalString(value: unknown, maxLen = 10000): string | undefined {
  if (typeof value !== 'string') return undefined;
  return value.slice(0, maxLen);
}

function asNumber(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.max(min, Math.min(max, value));
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

export function createInitialSnapshot(seed?: DeskData): ServerDeskSnapshot {
  const desk = seed ?? createSeedData();
  const focusSecs = getModeDurationSeconds('focus', desk.settings);
  return {
    version: 1,
    revision: 1,
    updatedAt: new Date().toISOString(),
    activeView: 'focus',
    timer: {
      mode: 'focus',
      totalSeconds: focusSecs,
      remainingSeconds: focusSecs,
      isRunning: false,
      cycleCount: 0,
      endTimestampMs: null,
    },
    desk,
    lastAgentAction: null,
  };
}

export function computeLiveTimer(
  snapshot: ServerDeskSnapshot,
  nowMs: number = Date.now(),
): ServerDeskSnapshot['timer'] {
  const { timer } = snapshot;
  if (!timer.isRunning || timer.endTimestampMs === null) {
    return timer;
  }
  const remaining = calculateRemainingFromEnd(timer.endTimestampMs, nowMs);
  return {
    ...timer,
    remainingSeconds: remaining,
  };
}

export function sanitizeDeskSyncPayload(
  raw: unknown,
  current: ServerDeskSnapshot,
): ServerDeskSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as Record<string, unknown>;
  const rawDesk = body.desk as Record<string, unknown> | undefined;
  if (!rawDesk || typeof rawDesk !== 'object') return null;
  if (!Array.isArray(rawDesk.tasks) || !Array.isArray(rawDesk.sessions)) return null;

  const nextSettings = {
    ...current.desk.settings,
    ...(typeof rawDesk.settings === 'object' && rawDesk.settings !== null
      ? (rawDesk.settings as Record<string, unknown>)
      : {}),
  };

  const rawVolumes =
    typeof nextSettings.ambientVolumes === 'object' && nextSettings.ambientVolumes !== null
      ? (nextSettings.ambientVolumes as Record<string, unknown>)
      : {};
  const ambientVolumes: Record<AmbientChannelId, number> = normalizeAmbientVolumes(
    current.desk.settings.ambientVolumes,
  );
  for (const ch of VALID_AMBIENT) {
    const v = asNumber(rawVolumes[ch], 0, 1);
    if (v !== null) ambientVolumes[ch] = v;
  }

  const sanitizedSettings = {
    ...current.desk.settings,
    focusMinutes: clampMinutes(Number(nextSettings.focusMinutes ?? current.desk.settings.focusMinutes), 1, 120),
    shortBreakMinutes: clampMinutes(Number(nextSettings.shortBreakMinutes ?? current.desk.settings.shortBreakMinutes), 1, 60),
    longBreakMinutes: clampMinutes(Number(nextSettings.longBreakMinutes ?? current.desk.settings.longBreakMinutes), 1, 90),
    longBreakInterval: clampMinutes(Number(nextSettings.longBreakInterval ?? current.desk.settings.longBreakInterval), 2, 8),
    dailyGoalPomodoros: clampMinutes(Number(nextSettings.dailyGoalPomodoros ?? current.desk.settings.dailyGoalPomodoros), 1, 20),
    autoStartBreaks: Boolean(nextSettings.autoStartBreaks),
    autoStartFocus: Boolean(nextSettings.autoStartFocus),
    chimeEnabled: Boolean(nextSettings.chimeEnabled),
    celebrationSoundEnabled:
      nextSettings.celebrationSoundEnabled === undefined
        ? current.desk.settings.celebrationSoundEnabled ?? true
        : Boolean(nextSettings.celebrationSoundEnabled),
    chimeTone: VALID_CHIMES.has(nextSettings.chimeTone as ChimeTone)
      ? (nextSettings.chimeTone as ChimeTone)
      : current.desk.settings.chimeTone,
    chimeVolume: asNumber(nextSettings.chimeVolume, 0, 1) ?? current.desk.settings.chimeVolume,
    halfwayCue: Boolean(nextSettings.halfwayCue),
    tickEnabled: Boolean(nextSettings.tickEnabled),
    ambientMuted: Boolean(nextSettings.ambientMuted),
    ambientVolumes,
    visibleAmbientChannels: normalizeVisibleAmbientChannels(
      nextSettings.visibleAmbientChannels ?? current.desk.settings.visibleAmbientChannels,
    ),
    ambientWarmth:
      asNumber(nextSettings.ambientWarmth, 0, 1) ??
      current.desk.settings.ambientWarmth ??
      0.55,
    ambientDrift:
      asNumber(nextSettings.ambientDrift, 0, 1) ??
      current.desk.settings.ambientDrift ??
      0.35,
    ambientFadeMs:
      asNumber(nextSettings.ambientFadeMs, 150, 4000) ??
      current.desk.settings.ambientFadeMs ??
      900,
    notificationsEnabled: Boolean(nextSettings.notificationsEnabled),
    wakeLockEnabled: Boolean(nextSettings.wakeLockEnabled),
    darkMode:
      nextSettings.theme === 'dark'
        ? true
        : nextSettings.theme === 'light' || nextSettings.theme === 'paper'
          ? false
          : Boolean(nextSettings.darkMode),
    theme:
      nextSettings.theme === 'paper' ||
      nextSettings.theme === 'dark' ||
      nextSettings.theme === 'light'
        ? nextSettings.theme
        : Boolean(nextSettings.darkMode)
          ? 'dark'
          : 'light',
    unlockAllFeatures: Boolean(nextSettings.unlockAllFeatures),
    zenBackdrop: VALID_BACKDROPS.has(nextSettings.zenBackdrop as BackdropId)
      ? (nextSettings.zenBackdrop as BackdropId)
      : current.desk.settings.zenBackdrop,
  };

  const nextActiveView = VALID_VIEWS.has(body.activeView as AppView)
    ? (body.activeView as AppView)
    : current.activeView;

  const rawTimer =
    typeof body.timer === 'object' && body.timer !== null
      ? (body.timer as Record<string, unknown>)
      : null;

  const nextTimer = rawTimer
    ? {
        mode: VALID_MODES.has(rawTimer.mode as TimerMode)
          ? (rawTimer.mode as TimerMode)
          : current.timer.mode,
        totalSeconds: Math.max(60, Math.min(120 * 60, Math.round(Number(rawTimer.totalSeconds) || current.timer.totalSeconds))),
        remainingSeconds: Math.max(0, Math.min(120 * 60, Math.round(Number(rawTimer.remainingSeconds ?? current.timer.remainingSeconds)))),
        isRunning: Boolean(rawTimer.isRunning),
        cycleCount: Math.max(0, Math.round(Number(rawTimer.cycleCount) || 0)),
        endTimestampMs:
          typeof rawTimer.endTimestampMs === 'number' && Number.isFinite(rawTimer.endTimestampMs)
            ? rawTimer.endTimestampMs
            : null,
      }
    : current.timer;

  return {
    ...current,
    revision: current.revision + 1,
    updatedAt: new Date().toISOString(),
    activeView: nextActiveView,
    timer: nextTimer,
    desk: {
      version: 1,
      settings: sanitizedSettings,
      tasks: (rawDesk.tasks as Task[]).slice(0, 200),
      activeTaskId:
        typeof rawDesk.activeTaskId === 'string' ? rawDesk.activeTaskId.slice(0, 80) : null,
      sessions: (rawDesk.sessions as FocusSession[]).slice(0, 500),
      notes: Array.isArray(rawDesk.notes) ? (rawDesk.notes as StudyNote[]).slice(0, 200) : current.desk.notes,
      scratchpad: Array.isArray(rawDesk.scratchpad)
        ? (rawDesk.scratchpad as DeskData['scratchpad']).slice(0, 200)
        : current.desk.scratchpad,
      tags: Array.isArray(rawDesk.tags)
        ? (rawDesk.tags as NonNullable<DeskData['tags']>).slice(0, 100)
        : current.desk.tags ?? [],
      unlockBadges:
        rawDesk.unlockBadges && typeof rawDesk.unlockBadges === 'object'
          ? pruneExpiredUnlockBadges(rawDesk.unlockBadges as Record<string, string>)
          : pruneExpiredUnlockBadges(current.desk.unlockBadges),
      ...(typeof rawDesk.totalXp === 'number' && Number.isFinite(rawDesk.totalXp)
        ? { totalXp: Math.max(0, Math.floor(rawDesk.totalXp)) }
        : typeof current.desk.totalXp === 'number'
          ? { totalXp: current.desk.totalXp }
          : {}),
    },
  };
}

export const MCP_TOOLS = [
  {
    name: 'get_desk_state',
    description:
      'Get the complete live state of Stilldesk including the timer countdown, active task, open tasks, streaks, today stats, notes count, scratchpad items, and settings.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'control_timer',
    description:
      'Control the Pomodoro focus timer: start, pause, reset, skip to the next phase, switch mode (focus/shortBreak/longBreak), or adjust remaining time.',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['start', 'pause', 'reset', 'skip', 'set_mode', 'adjust_seconds'],
        },
        mode: {
          type: 'string',
          enum: ['focus', 'shortBreak', 'longBreak'],
          description: 'Required when action is set_mode.',
        },
        deltaSeconds: {
          type: 'number',
          description: 'Seconds to add or subtract when action is adjust_seconds (between -3600 and 3600).',
        },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_tasks',
    description: 'List study tasks with optional status and category filters.',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['all', 'active', 'done'] },
        category: { type: 'string', enum: TASK_CATEGORIES },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'add_task',
    description: 'Add a new task to the Stilldesk checklist and optionally make it the active focus task.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short task title.' },
        category: { type: 'string', enum: TASK_CATEGORIES },
        estimatedPomodoros: { type: 'number', minimum: 1, maximum: 24 },
        note: { type: 'string' },
        priority: { type: 'boolean' },
        setActive: { type: 'boolean', description: 'If true, focuses the timer on this new task.' },
      },
      required: ['title'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_task',
    description: 'Update an existing task title, status, priority, estimate, note, or completed pomodoro count.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        title: { type: 'string' },
        category: { type: 'string', enum: TASK_CATEGORIES },
        estimatedPomodoros: { type: 'number', minimum: 1, maximum: 24 },
        completedPomodoros: { type: 'number', minimum: 0, maximum: 200 },
        completed: { type: 'boolean' },
        priority: { type: 'boolean' },
        note: { type: 'string' },
      },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'delete_task',
    description: 'Remove a task by its ID.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'set_active_task',
    description: 'Select which task the Pomodoro timer is currently focusing on (pass null to clear).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: ['string', 'null'] },
      },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'log_pomodoro',
    description: 'Record a completed focus session into the streak log and optionally increment the linked task.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string' },
        taskTitle: { type: 'string' },
        durationMinutes: { type: 'number', minimum: 1, maximum: 240 },
        category: { type: 'string', enum: [...TASK_CATEGORIES, 'General'] },
        reflection: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_insights',
    description: 'Return current and longest focus streaks, today stats, 7-day trend, and group time breakdown.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'list_notes',
    description: 'List or search saved study notes and reflections.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'save_note',
    description: 'Create a new study note (omit id) or update an existing note (provide id).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        title: { type: 'string' },
        content: { type: 'string' },
        category: { type: 'string', enum: [...TASK_CATEGORIES, 'Journal'] },
        pinned: { type: 'boolean' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'delete_note',
    description: 'Delete a study note by ID.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'manage_scratchpad',
    description: 'List, add, delete, or promote Brain Dump quick thoughts to the task checklist.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'add', 'delete', 'promote_to_task'] },
        text: { type: 'string' },
        id: { type: 'string' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_settings',
    description:
      'Customize timer durations, daily goal, auto-start flags, chime cue tone/volume, ambient soundscape volumes, theme (darkMode), and Zen backdrop.',
    inputSchema: {
      type: 'object',
      properties: {
        focusMinutes: { type: 'number', minimum: 1, maximum: 120 },
        shortBreakMinutes: { type: 'number', minimum: 1, maximum: 60 },
        longBreakMinutes: { type: 'number', minimum: 1, maximum: 90 },
        longBreakInterval: { type: 'number', minimum: 2, maximum: 8 },
        dailyGoalPomodoros: { type: 'number', minimum: 1, maximum: 20 },
        autoStartBreaks: { type: 'boolean' },
        autoStartFocus: { type: 'boolean' },
        chimeEnabled: { type: 'boolean' },
        celebrationSoundEnabled: { type: 'boolean' },
        chimeTone: { type: 'string', enum: CHIME_OPTIONS.map((c) => c.id) },
        chimeVolume: { type: 'number', minimum: 0, maximum: 1 },
        halfwayCue: { type: 'boolean' },
        tickEnabled: { type: 'boolean' },
        ambientMuted: { type: 'boolean' },
        ambientVolumes: {
          type: 'object',
          properties: Object.fromEntries(
            AMBIENT_CHANNELS.map((c) => [c.id, { type: 'number', minimum: 0, maximum: 1 }]),
          ),
          additionalProperties: false,
        },
        darkMode: { type: 'boolean' },
        zenBackdrop: { type: 'string', enum: ZEN_BACKDROPS.map((b) => b.id) },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'trigger_ui_action',
    description:
      'Control the connected Stilldesk browser UI live: switch views, enter/exit Zen Mode, open/close the guided breathing pacer, preview the chime, or show a calm toast message.',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'navigate',
            'enter_zen',
            'exit_zen',
            'open_breathing',
            'close_breathing',
            'preview_chime',
            'notify',
          ],
        },
        value: {
          type: 'string',
          description: 'View name (focus/tasks/insights/notes) for navigate, or message text for notify.',
        },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
];

export const MCP_RESOURCES = [
  { uri: 'stilldesk://state', name: 'Full Desk State', mimeType: 'application/json' },
  { uri: 'stilldesk://timer', name: 'Live Timer Status', mimeType: 'application/json' },
  { uri: 'stilldesk://tasks', name: 'Task Checklist', mimeType: 'application/json' },
  { uri: 'stilldesk://insights', name: 'Focus Streaks & Insights', mimeType: 'application/json' },
  { uri: 'stilldesk://notes', name: 'Study Notes', mimeType: 'application/json' },
  { uri: 'stilldesk://scratchpad', name: 'Brain Dump Scratchpad', mimeType: 'application/json' },
];

export const MCP_PROMPTS = [
  {
    name: 'plan_focus_session',
    description: 'Review open tasks and pick one calm block to focus on next.',
    arguments: [{ name: 'minutes', description: 'Desired focus length', required: false }],
  },
  {
    name: 'daily_review',
    description: 'Summarize today’s completed focus sessions and save a calm reflection note.',
    arguments: [],
  },
  {
    name: 'calm_reset',
    description: 'Start a short restorative break with softer ambience and guided breathing.',
    arguments: [],
  },
];

function okResult(text: string, structuredContent?: Record<string, unknown>): McpToolResult {
  return {
    content: [{ type: 'text', text }],
    ...(structuredContent ? { structuredContent } : {}),
  };
}

function errResult(text: string): McpToolResult {
  return {
    content: [{ type: 'text', text }],
    isError: true,
  };
}

export interface ToolExecutionOutcome {
  snapshot: ServerDeskSnapshot;
  mutated: boolean;
  uiAction?: AgentActionEvent;
  result: McpToolResult;
}

export function executeMcpTool(
  snapshot: ServerDeskSnapshot,
  name: string,
  args: Record<string, unknown> = {},
  nowMs: number = Date.now(),
): ToolExecutionOutcome {
  const stamp = (next: ServerDeskSnapshot, summary: string): ServerDeskSnapshot => ({
    ...next,
    revision: snapshot.revision + 1,
    updatedAt: new Date(nowMs).toISOString(),
    lastAgentAction: {
      tool: name,
      summary,
      at: new Date(nowMs).toISOString(),
    },
  });

  if (name === 'get_desk_state') {
    const timer = computeLiveTimer(snapshot, nowMs);
    const streaks = computeStreaks(snapshot.desk.sessions, new Date(nowMs));
    const today = computeTodayStats(snapshot.desk.sessions, new Date(nowMs));
    const activeTask = snapshot.desk.tasks.find((t) => t.id === snapshot.desk.activeTaskId) ?? null;
    const payload = {
      timer: { ...timer, formatted: formatTime(timer.remainingSeconds) },
      activeView: snapshot.activeView,
      activeTask,
      tasksCount: snapshot.desk.tasks.length,
      openTasksCount: snapshot.desk.tasks.filter((t) => !t.completed).length,
      streaks,
      today,
      notesCount: snapshot.desk.notes.length,
      scratchpadCount: snapshot.desk.scratchpad.length,
      settings: snapshot.desk.settings,
    };
    return {
      snapshot,
      mutated: false,
      result: okResult(JSON.stringify(payload, null, 2), payload),
    };
  }

  if (name === 'control_timer') {
    const action = asString(args.action, 32);
    const live = computeLiveTimer(snapshot, nowMs);
    if (!action) return { snapshot, mutated: false, result: errResult('Missing action.') };

    if (action === 'start') {
      const startFrom = live.remainingSeconds > 0 ? live.remainingSeconds : live.totalSeconds;
      const next = stamp(
        {
          ...snapshot,
          timer: {
            ...live,
            remainingSeconds: startFrom,
            isRunning: true,
            endTimestampMs: nowMs + startFrom * 1000,
          },
        },
        `Started ${live.mode} timer (${formatTime(startFrom)})`,
      );
      return {
        snapshot: next,
        mutated: true,
        result: okResult(`Timer started at ${formatTime(startFrom)} (${live.mode}).`, {
          timer: next.timer,
        }),
      };
    }

    if (action === 'pause') {
      const next = stamp(
        {
          ...snapshot,
          timer: {
            ...live,
            isRunning: false,
            endTimestampMs: null,
          },
        },
        `Paused timer at ${formatTime(live.remainingSeconds)}`,
      );
      return {
        snapshot: next,
        mutated: true,
        result: okResult(`Timer paused at ${formatTime(live.remainingSeconds)}.`, {
          timer: next.timer,
        }),
      };
    }

    if (action === 'reset') {
      const secs = getModeDurationSeconds(live.mode, snapshot.desk.settings);
      const next = stamp(
        {
          ...snapshot,
          timer: {
            ...live,
            totalSeconds: secs,
            remainingSeconds: secs,
            isRunning: false,
            endTimestampMs: null,
          },
        },
        `Reset ${live.mode} timer to ${formatTime(secs)}`,
      );
      return {
        snapshot: next,
        mutated: true,
        result: okResult(`Timer reset to ${formatTime(secs)}.`, { timer: next.timer }),
      };
    }

    if (action === 'skip') {
      const { nextMode, nextCycleCount } = getNextModeAfterCompletion(
        live.mode,
        live.cycleCount,
        snapshot.desk.settings.longBreakInterval,
      );
      const secs = getModeDurationSeconds(nextMode, snapshot.desk.settings);
      const next = stamp(
        {
          ...snapshot,
          timer: {
            mode: nextMode,
            totalSeconds: secs,
            remainingSeconds: secs,
            isRunning: false,
            cycleCount: nextCycleCount,
            endTimestampMs: null,
          },
        },
        `Skipped to ${nextMode}`,
      );
      return {
        snapshot: next,
        mutated: true,
        result: okResult(`Moved to ${nextMode} (${formatTime(secs)}).`, { timer: next.timer }),
      };
    }

    if (action === 'set_mode') {
      const mode = args.mode as TimerMode;
      if (!VALID_MODES.has(mode)) {
        return { snapshot, mutated: false, result: errResult('Invalid mode. Use focus, shortBreak, longBreak, or flowtime.') };
      }
      const transition = resolveModeTransition({
        currentMode: live.mode,
        targetMode: mode,
        isRunning: live.isRunning,
        settings: snapshot.desk.settings,
        nowMs,
      });
      const next = stamp(
        {
          ...snapshot,
          timer: {
            ...live,
            mode: transition.mode,
            totalSeconds: transition.totalSeconds,
            remainingSeconds: transition.remainingSeconds,
            isRunning: transition.isRunning,
            endTimestampMs: transition.endTimestampMs,
          },
        },
        transition.isRunning
          ? `Switched to ${mode} (${formatTime(transition.totalSeconds)}, running)`
          : `Switched mode to ${mode}`,
      );
      return {
        snapshot: next,
        mutated: true,
        result: okResult(
          transition.isRunning
            ? `Switched to ${mode} (${formatTime(transition.totalSeconds)}) and kept counting down.`
            : `Switched to ${mode} (${formatTime(transition.totalSeconds)}).`,
          { timer: next.timer },
        ),
      };
    }

    if (action === 'adjust_seconds') {
      const delta = asNumber(args.deltaSeconds, -3600, 3600);
      if (delta === null) {
        return { snapshot, mutated: false, result: errResult('deltaSeconds must be a finite number.') };
      }
      const remaining = Math.max(60, Math.min(120 * 60, Math.round(live.remainingSeconds + delta)));
      const total = Math.max(remaining, Math.round(live.totalSeconds + delta));
      const next = stamp(
        {
          ...snapshot,
          timer: {
            ...live,
            remainingSeconds: remaining,
            totalSeconds: total,
            endTimestampMs: live.isRunning ? nowMs + remaining * 1000 : null,
          },
        },
        `Adjusted timer to ${formatTime(remaining)}`,
      );
      return {
        snapshot: next,
        mutated: true,
        result: okResult(`Timer adjusted to ${formatTime(remaining)}.`, { timer: next.timer }),
      };
    }

    return { snapshot, mutated: false, result: errResult(`Unknown timer action: ${action}`) };
  }

  if (name === 'list_tasks') {
    const status = asString(args.status, 16) ?? 'all';
    const category = asString(args.category, 32);
    const filtered = snapshot.desk.tasks.filter((t) => {
      if (status === 'active' && t.completed) return false;
      if (status === 'done' && !t.completed) return false;
      if (category && t.category !== category) return false;
      return true;
    });
    const payload = {
      activeTaskId: snapshot.desk.activeTaskId,
      tasks: filtered,
    };
    return {
      snapshot,
      mutated: false,
      result: okResult(JSON.stringify(payload, null, 2), payload),
    };
  }

  if (name === 'add_task') {
    const title = asString(args.title, 200);
    if (!title) return { snapshot, mutated: false, result: errResult('Task title is required.') };
    const category = VALID_CATEGORIES.has(args.category as TaskCategory)
      ? (args.category as TaskCategory)
      : 'Study';
    const estimated = Math.round(asNumber(args.estimatedPomodoros, 1, 24) ?? 2);
    const note = asOptionalString(args.note, 2000) ?? '';
    const priority = Boolean(args.priority);
    const setActive = Boolean(args.setActive);
    const newTask: Task = {
      id: makeId('task'),
      title,
      category,
      estimatedPomodoros: estimated,
      completedPomodoros: 0,
      completed: false,
      priority,
      note,
      subtasks: [],
      createdAt: new Date(nowMs).toISOString(),
    };
    const next = stamp(
      {
        ...snapshot,
        desk: {
          ...snapshot.desk,
          tasks: [newTask, ...snapshot.desk.tasks],
          activeTaskId: setActive || !snapshot.desk.activeTaskId ? newTask.id : snapshot.desk.activeTaskId,
        },
      },
      `Added task "${title}"`,
    );
    return {
      snapshot: next,
      mutated: true,
      result: okResult(`Added task "${title}" (${newTask.id}).`, { task: newTask }),
    };
  }

  if (name === 'update_task') {
    const id = asString(args.id, 80);
    if (!id) return { snapshot, mutated: false, result: errResult('Task id is required.') };
    const existing = snapshot.desk.tasks.find((t) => t.id === id);
    if (!existing) return { snapshot, mutated: false, result: errResult(`Task not found: ${id}`) };

    const updated: Task = {
      ...existing,
      title: asString(args.title, 200) ?? existing.title,
      category: VALID_CATEGORIES.has(args.category as TaskCategory)
        ? (args.category as TaskCategory)
        : existing.category,
      estimatedPomodoros: Math.round(
        asNumber(args.estimatedPomodoros, 1, 24) ?? existing.estimatedPomodoros,
      ),
      completedPomodoros: Math.round(
        asNumber(args.completedPomodoros, 0, 200) ?? existing.completedPomodoros,
      ),
      completed: asBoolean(args.completed) ?? existing.completed,
      priority: asBoolean(args.priority) ?? existing.priority,
      note: asOptionalString(args.note, 2000) ?? existing.note,
    };
    const next = stamp(
      {
        ...snapshot,
        desk: {
          ...snapshot.desk,
          tasks: snapshot.desk.tasks.map((t) => (t.id === id ? updated : t)),
        },
      },
      `Updated task "${updated.title}"`,
    );
    return {
      snapshot: next,
      mutated: true,
      result: okResult(`Updated task "${updated.title}".`, { task: updated }),
    };
  }

  if (name === 'delete_task') {
    const id = asString(args.id, 80);
    if (!id) return { snapshot, mutated: false, result: errResult('Task id is required.') };
    const existing = snapshot.desk.tasks.find((t) => t.id === id);
    if (!existing) return { snapshot, mutated: false, result: errResult(`Task not found: ${id}`) };
    const remaining = snapshot.desk.tasks.filter((t) => t.id !== id);
    const next = stamp(
      {
        ...snapshot,
        desk: {
          ...snapshot.desk,
          tasks: remaining,
          activeTaskId:
            snapshot.desk.activeTaskId === id
              ? remaining.find((t) => !t.completed)?.id ?? remaining[0]?.id ?? null
              : snapshot.desk.activeTaskId,
        },
      },
      `Deleted task "${existing.title}"`,
    );
    return {
      snapshot: next,
      mutated: true,
      result: okResult(`Deleted task "${existing.title}".`, { deletedId: id }),
    };
  }

  if (name === 'set_active_task') {
    const rawId = args.id;
    if (rawId === null) {
      const next = stamp(
        { ...snapshot, desk: { ...snapshot.desk, activeTaskId: null } },
        'Cleared active focus task',
      );
      return { snapshot: next, mutated: true, result: okResult('Cleared active task.', { activeTaskId: null }) };
    }
    const id = asString(rawId, 80);
    if (!id) return { snapshot, mutated: false, result: errResult('Provide a valid task id or null.') };
    const task = snapshot.desk.tasks.find((t) => t.id === id);
    if (!task) return { snapshot, mutated: false, result: errResult(`Task not found: ${id}`) };
    const next = stamp(
      { ...snapshot, desk: { ...snapshot.desk, activeTaskId: id } },
      `Focused on "${task.title}"`,
    );
    return {
      snapshot: next,
      mutated: true,
      result: okResult(`Active task set to "${task.title}".`, { task }),
    };
  }

  if (name === 'log_pomodoro') {
    const taskId = asString(args.taskId, 80);
    const task = taskId ? snapshot.desk.tasks.find((t) => t.id === taskId) : null;
    const durationMinutes = Math.round(
      asNumber(args.durationMinutes, 1, 240) ?? snapshot.desk.settings.focusMinutes,
    );
    const taskTitle = asString(args.taskTitle, 200) ?? task?.title ?? 'Unlinked focus block';
    const rawCat = asString(args.category, 32);
    const category: TaskCategory | 'General' =
      rawCat && VALID_CATEGORIES.has(rawCat as TaskCategory)
        ? (rawCat as TaskCategory)
        : rawCat === 'General'
          ? 'General'
          : task?.category ?? 'General';
    const reflection = asOptionalString(args.reflection, 1000)?.trim() ?? '';

    const session: FocusSession = {
      id: makeId('sess'),
      mode: 'focus',
      durationMinutes,
      completedAt: new Date(nowMs).toISOString(),
      taskId: task?.id ?? null,
      taskTitle,
      category,
      reflection,
    };

    const next = stamp(
      {
        ...snapshot,
        desk: {
          ...snapshot.desk,
          sessions: [session, ...snapshot.desk.sessions],
          tasks: task
            ? snapshot.desk.tasks.map((t) =>
                t.id === task.id
                  ? { ...t, completedPomodoros: t.completedPomodoros + 1 }
                  : t,
              )
            : snapshot.desk.tasks,
        },
      },
      `Logged ${durationMinutes}m focus block`,
    );
    return {
      snapshot: next,
      mutated: true,
      result: okResult(`Logged ${durationMinutes}m session for "${taskTitle}".`, { session }),
    };
  }

  if (name === 'get_insights') {
    const now = new Date(nowMs);
    const streaks = computeStreaks(snapshot.desk.sessions, now);
    const today = computeTodayStats(snapshot.desk.sessions, now);
    const dailySeries = computeDailySeries(snapshot.desk.sessions, 7, now);
    const categories = computeCategoryBreakdown(snapshot.desk.sessions);
    const goalPomodoros = snapshot.desk.settings.dailyGoalPomodoros;
    const payload = {
      streaks,
      today: {
        ...today,
        goalPomodoros,
        goalPercent: Math.min(100, Math.round((today.todaySessions / Math.max(1, goalPomodoros)) * 100)),
      },
      dailySeries,
      categories,
    };
    return {
      snapshot,
      mutated: false,
      result: okResult(JSON.stringify(payload, null, 2), payload),
    };
  }

  if (name === 'list_notes') {
    const query = (asString(args.query, 200) ?? '').toLowerCase();
    const notes = snapshot.desk.notes.filter((n) => {
      if (!query) return true;
      return n.title.toLowerCase().includes(query) || n.content.toLowerCase().includes(query);
    });
    return {
      snapshot,
      mutated: false,
      result: okResult(JSON.stringify({ notes }, null, 2), { notes }),
    };
  }

  if (name === 'save_note') {
    const id = asString(args.id, 80);
    const nowIso = new Date(nowMs).toISOString();
    const rawCat = asString(args.category, 32);
    const category: TaskCategory | 'Journal' =
      rawCat && VALID_CATEGORIES.has(rawCat as TaskCategory)
        ? (rawCat as TaskCategory)
        : 'Journal';

    if (id) {
      const existing = snapshot.desk.notes.find((n) => n.id === id);
      if (!existing) return { snapshot, mutated: false, result: errResult(`Note not found: ${id}`) };
      const updated: StudyNote = {
        ...existing,
        title: asString(args.title, 200) ?? existing.title,
        content: asOptionalString(args.content, 20000) ?? existing.content,
        category: rawCat ? category : existing.category,
        pinned: asBoolean(args.pinned) ?? existing.pinned,
        updatedAt: nowIso,
      };
      const next = stamp(
        {
          ...snapshot,
          desk: {
            ...snapshot.desk,
            notes: snapshot.desk.notes.map((n) => (n.id === id ? updated : n)),
          },
        },
        `Updated note "${updated.title}"`,
      );
      return {
        snapshot: next,
        mutated: true,
        result: okResult(`Updated note "${updated.title}".`, { note: updated }),
      };
    }

    const note: StudyNote = {
      id: makeId('note'),
      title: asString(args.title, 200) ?? 'Untitled note',
      content: asOptionalString(args.content, 20000) ?? '',
      category,
      pinned: Boolean(args.pinned),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const next = stamp(
      { ...snapshot, desk: { ...snapshot.desk, notes: [note, ...snapshot.desk.notes] } },
      `Created note "${note.title}"`,
    );
    return {
      snapshot: next,
      mutated: true,
      result: okResult(`Created note "${note.title}" (${note.id}).`, { note }),
    };
  }

  if (name === 'delete_note') {
    const id = asString(args.id, 80);
    if (!id) return { snapshot, mutated: false, result: errResult('Note id is required.') };
    const existing = snapshot.desk.notes.find((n) => n.id === id);
    if (!existing) return { snapshot, mutated: false, result: errResult(`Note not found: ${id}`) };
    const next = stamp(
      {
        ...snapshot,
        desk: {
          ...snapshot.desk,
          notes: snapshot.desk.notes.filter((n) => n.id !== id),
        },
      },
      `Deleted note "${existing.title}"`,
    );
    return {
      snapshot: next,
      mutated: true,
      result: okResult(`Deleted note "${existing.title}".`, { deletedId: id }),
    };
  }

  if (name === 'manage_scratchpad') {
    const action = asString(args.action, 32);
    if (action === 'list') {
      return {
        snapshot,
        mutated: false,
        result: okResult(JSON.stringify({ items: snapshot.desk.scratchpad }, null, 2), {
          items: snapshot.desk.scratchpad,
        }),
      };
    }
    if (action === 'add') {
      const text = asString(args.text, 400);
      if (!text) return { snapshot, mutated: false, result: errResult('Scratchpad text is required.') };
      const item = { id: makeId('scr'), text, createdAt: new Date(nowMs).toISOString() };
      const next = stamp(
        {
          ...snapshot,
          desk: { ...snapshot.desk, scratchpad: [item, ...snapshot.desk.scratchpad] },
        },
        `Added Brain Dump note`,
      );
      return { snapshot: next, mutated: true, result: okResult(`Added "${text}" to Brain Dump.`, { item }) };
    }
    if (action === 'delete') {
      const id = asString(args.id, 80);
      if (!id) return { snapshot, mutated: false, result: errResult('Item id is required.') };
      const next = stamp(
        {
          ...snapshot,
          desk: {
            ...snapshot.desk,
            scratchpad: snapshot.desk.scratchpad.filter((s) => s.id !== id),
          },
        },
        'Removed Brain Dump item',
      );
      return { snapshot: next, mutated: true, result: okResult(`Removed scratchpad item ${id}.`, { deletedId: id }) };
    }
    if (action === 'promote_to_task') {
      const id = asString(args.id, 80);
      const item = snapshot.desk.scratchpad.find((s) => s.id === id);
      if (!item) return { snapshot, mutated: false, result: errResult(`Scratchpad item not found: ${id}`) };
      const task: Task = {
        id: makeId('task'),
        title: item.text,
        category: 'Study',
        estimatedPomodoros: 1,
        completedPomodoros: 0,
        completed: false,
        priority: false,
        note: 'Moved from Brain Dump.',
        subtasks: [],
        createdAt: new Date(nowMs).toISOString(),
      };
      const next = stamp(
        {
          ...snapshot,
          desk: {
            ...snapshot.desk,
            scratchpad: snapshot.desk.scratchpad.filter((s) => s.id !== id),
            tasks: [task, ...snapshot.desk.tasks],
          },
        },
        `Converted Brain Dump item to task`,
      );
      return {
        snapshot: next,
        mutated: true,
        result: okResult(`Converted "${item.text}" to a task (${task.id}).`, { task }),
      };
    }
    return { snapshot, mutated: false, result: errResult(`Unknown scratchpad action: ${action}`) };
  }

  if (name === 'update_settings') {
    const cur = snapshot.desk.settings;
    const rawAmb = args.ambientVolumes as Record<string, unknown> | undefined;
    const nextAmbient = normalizeAmbientVolumes(cur.ambientVolumes);
    if (rawAmb && typeof rawAmb === 'object') {
      for (const ch of VALID_AMBIENT) {
        const val = asNumber(rawAmb[ch], 0, 1);
        if (val !== null) nextAmbient[ch] = val;
      }
    }

    const updatedSettings = {
      ...cur,
      focusMinutes: args.focusMinutes !== undefined ? clampMinutes(Number(args.focusMinutes), 1, 120) : cur.focusMinutes,
      shortBreakMinutes: args.shortBreakMinutes !== undefined ? clampMinutes(Number(args.shortBreakMinutes), 1, 60) : cur.shortBreakMinutes,
      longBreakMinutes: args.longBreakMinutes !== undefined ? clampMinutes(Number(args.longBreakMinutes), 1, 90) : cur.longBreakMinutes,
      longBreakInterval: args.longBreakInterval !== undefined ? clampMinutes(Number(args.longBreakInterval), 2, 8) : cur.longBreakInterval,
      dailyGoalPomodoros: args.dailyGoalPomodoros !== undefined ? clampMinutes(Number(args.dailyGoalPomodoros), 1, 20) : cur.dailyGoalPomodoros,
      autoStartBreaks: asBoolean(args.autoStartBreaks) ?? cur.autoStartBreaks,
      autoStartFocus: asBoolean(args.autoStartFocus) ?? cur.autoStartFocus,
      chimeEnabled: asBoolean(args.chimeEnabled) ?? cur.chimeEnabled,
      celebrationSoundEnabled:
        asBoolean(args.celebrationSoundEnabled) ?? cur.celebrationSoundEnabled ?? true,
      chimeTone: VALID_CHIMES.has(args.chimeTone as ChimeTone) ? (args.chimeTone as ChimeTone) : cur.chimeTone,
      chimeVolume: asNumber(args.chimeVolume, 0, 1) ?? cur.chimeVolume,
      halfwayCue: asBoolean(args.halfwayCue) ?? cur.halfwayCue,
      tickEnabled: asBoolean(args.tickEnabled) ?? cur.tickEnabled,
      ambientMuted: asBoolean(args.ambientMuted) ?? cur.ambientMuted,
      ambientVolumes: nextAmbient,
      darkMode: asBoolean(args.darkMode) ?? cur.darkMode,
      zenBackdrop: VALID_BACKDROPS.has(args.zenBackdrop as BackdropId) ? (args.zenBackdrop as BackdropId) : cur.zenBackdrop,
    };

    const live = computeLiveTimer(snapshot, nowMs);
    const shouldResyncTimer =
      !live.isRunning &&
      (args.focusMinutes !== undefined ||
        args.shortBreakMinutes !== undefined ||
        args.longBreakMinutes !== undefined);
    const nextTimerSecs = shouldResyncTimer
      ? getModeDurationSeconds(live.mode, updatedSettings)
      : live.totalSeconds;

    const next = stamp(
      {
        ...snapshot,
        timer: shouldResyncTimer
          ? {
              ...live,
              totalSeconds: nextTimerSecs,
              remainingSeconds: nextTimerSecs,
            }
          : live,
        desk: {
          ...snapshot.desk,
          settings: updatedSettings,
        },
      },
      'Updated desk preferences',
    );
    return {
      snapshot: next,
      mutated: true,
      result: okResult('Preferences updated.', { settings: updatedSettings }),
    };
  }

  if (name === 'trigger_ui_action') {
    const action = args.action as AgentActionEvent['type'];
    const value = asOptionalString(args.value, 240);
    const allowed = new Set<AgentActionEvent['type']>([
      'navigate',
      'enter_zen',
      'exit_zen',
      'open_breathing',
      'close_breathing',
      'preview_chime',
      'notify',
    ]);
    if (!allowed.has(action)) {
      return { snapshot, mutated: false, result: errResult(`Unsupported UI action: ${String(action)}`) };
    }
    if (action === 'navigate') {
      if (!value || !VALID_VIEWS.has(value as AppView)) {
        return { snapshot, mutated: false, result: errResult('navigate requires value: focus, tasks, insights, or notes.') };
      }
      const next = stamp({ ...snapshot, activeView: value as AppView }, `Navigated to ${value}`);
      return {
        snapshot: next,
        mutated: true,
        uiAction: { type: action, value },
        result: okResult(`Switched view to ${value}.`, { action, value }),
      };
    }
    return {
      snapshot: stamp(snapshot, `UI action: ${action}`),
      mutated: true,
      uiAction: { type: action, value },
      result: okResult(`Triggered UI action: ${action}.`, { action, value }),
    };
  }

  return {
    snapshot,
    mutated: false,
    result: errResult(`Unknown tool: ${name}`),
  };
}

export function readMcpResource(
  snapshot: ServerDeskSnapshot,
  uri: string,
  nowMs: number = Date.now(),
): { contents: Array<{ uri: string; mimeType: string; text: string }> } | null {
  const timer = computeLiveTimer(snapshot, nowMs);
  let data: unknown = null;
  if (uri === 'stilldesk://state') {
    data = { ...snapshot, timer: { ...timer, formatted: formatTime(timer.remainingSeconds) } };
  } else if (uri === 'stilldesk://timer') {
    data = { ...timer, formatted: formatTime(timer.remainingSeconds) };
  } else if (uri === 'stilldesk://tasks') {
    data = { activeTaskId: snapshot.desk.activeTaskId, tasks: snapshot.desk.tasks };
  } else if (uri === 'stilldesk://insights') {
    const now = new Date(nowMs);
    data = {
      streaks: computeStreaks(snapshot.desk.sessions, now),
      today: computeTodayStats(snapshot.desk.sessions, now),
      dailySeries: computeDailySeries(snapshot.desk.sessions, 7, now),
      categories: computeCategoryBreakdown(snapshot.desk.sessions),
    };
  } else if (uri === 'stilldesk://notes') {
    data = { notes: snapshot.desk.notes };
  } else if (uri === 'stilldesk://scratchpad') {
    data = { items: snapshot.desk.scratchpad };
  } else {
    return null;
  }

  return {
    contents: [
      {
        uri,
        mimeType: 'application/json',
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

export function handleMcpJsonRpc(
  snapshot: ServerDeskSnapshot,
  request: JsonRpcRequest,
  nowMs: number = Date.now(),
): {
  response: JsonRpcResponse | null;
  snapshot: ServerDeskSnapshot;
  mutated: boolean;
  uiAction?: AgentActionEvent;
} {
  if (!request || request.jsonrpc !== '2.0' || typeof request.method !== 'string') {
    return {
      response: {
        jsonrpc: '2.0',
        id: request?.id ?? null,
        error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request.' },
      },
      snapshot,
      mutated: false,
    };
  }

  // Notifications carry no id and expect no JSON-RPC response body
  if (request.id === undefined) {
    return { response: null, snapshot, mutated: false };
  }

  const id = request.id;
  const params =
    request.params && typeof request.params === 'object' ? request.params : {};

  switch (request.method) {
    case 'initialize':
      return {
        response: {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: MCP_PROTOCOL_VERSION,
            capabilities: {
              tools: { listChanged: false },
              resources: { listChanged: false },
              prompts: { listChanged: false },
            },
            serverInfo: MCP_SERVER_INFO,
            instructions:
              'Control Stilldesk, a calm Pomodoro focus timer and study desk. Use get_desk_state first to inspect timer status, active task, tasks, streaks, and preferences. Keep changes gentle and helpful.',
          },
        },
        snapshot,
        mutated: false,
      };

    case 'ping':
      return { response: { jsonrpc: '2.0', id, result: {} }, snapshot, mutated: false };

    case 'tools/list':
      return {
        response: { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } },
        snapshot,
        mutated: false,
      };

    case 'tools/call': {
      const toolName = asString(params.name, 80);
      if (!toolName) {
        return {
          response: {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'Missing tool name.' },
          },
          snapshot,
          mutated: false,
        };
      }
      const toolArgs =
        params.arguments && typeof params.arguments === 'object'
          ? (params.arguments as Record<string, unknown>)
          : {};
      const outcome = executeMcpTool(snapshot, toolName, toolArgs, nowMs);
      return {
        response: { jsonrpc: '2.0', id, result: outcome.result },
        snapshot: outcome.snapshot,
        mutated: outcome.mutated,
        uiAction: outcome.uiAction,
      };
    }

    case 'resources/list':
      return {
        response: { jsonrpc: '2.0', id, result: { resources: MCP_RESOURCES } },
        snapshot,
        mutated: false,
      };

    case 'resources/read': {
      const uri = asString(params.uri, 200);
      const resource = uri ? readMcpResource(snapshot, uri, nowMs) : null;
      if (!resource) {
        return {
          response: {
            jsonrpc: '2.0',
            id,
            error: { code: -32002, message: `Resource not found: ${String(params.uri)}` },
          },
          snapshot,
          mutated: false,
        };
      }
      return { response: { jsonrpc: '2.0', id, result: resource }, snapshot, mutated: false };
    }

    case 'prompts/list':
      return {
        response: { jsonrpc: '2.0', id, result: { prompts: MCP_PROMPTS } },
        snapshot,
        mutated: false,
      };

    case 'prompts/get': {
      const promptName = asString(params.name, 80);
      const promptArgs =
        params.arguments && typeof params.arguments === 'object'
          ? (params.arguments as Record<string, unknown>)
          : {};
      if (promptName === 'plan_focus_session') {
        const mins = promptArgs.minutes ? String(promptArgs.minutes) : '25';
        return {
          response: {
            jsonrpc: '2.0',
            id,
            result: {
              description: 'Plan a calm focus session in Stilldesk',
              messages: [
                {
                  role: 'user',
                  content: {
                    type: 'text',
                    text: `Inspect Stilldesk using list_tasks and get_desk_state. Recommend one clear priority task, set it active with set_active_task, configure a ${mins}-minute focus duration if helpful, and offer to start the timer.`,
                  },
                },
              ],
            },
          },
          snapshot,
          mutated: false,
        };
      }
      if (promptName === 'daily_review') {
        return {
          response: {
            jsonrpc: '2.0',
            id,
            result: {
              description: 'Review today’s focus sessions and write a reflection note',
              messages: [
                {
                  role: 'user',
                  content: {
                    type: 'text',
                    text: 'Call get_insights and list_tasks, summarize today’s progress warmly, and save a short reflection note in Stilldesk with save_note.',
                  },
                },
              ],
            },
          },
          snapshot,
          mutated: false,
        };
      }
      if (promptName === 'calm_reset') {
        return {
          response: {
            jsonrpc: '2.0',
            id,
            result: {
              description: 'Guide a calm restorative break',
              messages: [
                {
                  role: 'user',
                  content: {
                    type: 'text',
                    text: 'Switch Stilldesk to shortBreak via control_timer, gently lower or soften ambient sound via update_settings if needed, and call trigger_ui_action with open_breathing.',
                  },
                },
              ],
            },
          },
          snapshot,
          mutated: false,
        };
      }
      return {
        response: {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: `Prompt not found: ${String(promptName)}` },
        },
        snapshot,
        mutated: false,
      };
    }

    default:
      return {
        response: {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Method not found: ${request.method}` },
        },
        snapshot,
        mutated: false,
      };
  }
}
