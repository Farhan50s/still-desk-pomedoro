import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SlidersHorizontal, Sun, Moon, Wind, Check, X, Plug, ShieldCheck } from 'lucide-react';
import {
  type AmbientChannelId,
  type AppView,
  type ChimeTone,
  type DeskData,
  type DeskSettings,
  type FocusSession,
  type StudyNote,
  type Task,
  type TaskCategory,
  type TimerMode,
} from './types/desk';
import {
  calculateProgress,
  calculateRemainingFromEnd,
  getModeDurationSeconds,
  getModeLabel,
  getNextModeAfterCompletion,
} from './utils/timer';
import {
  buildSessionsCsv,
  computeStreaks,
  computeTodayStats,
  formatMinutesAsHours,
  parseImportedDeskJson,
} from './utils/stats';
import {
  loadDeskData,
  loadTimerRuntime,
  saveDeskData,
  saveTimerRuntime,
} from './utils/storage';
import { createEmptyDeskData, createSeedData } from './utils/seedData';
import { calmAudio } from './utils/audio';
import {
  requestWakeLock,
  sendDeskNotification,
  triggerDownload,
  updateDocumentTitle,
  updateDynamicFavicon,
  updateThemeColorMeta,
  type WakeLockSentinelLike,
} from './utils/browserEffects';
import { TopBar } from './components/TopBar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { SoundscapeDrawer } from './components/SoundscapeDrawer';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { TimerRing } from './components/TimerRing';
import { AmbientMixer } from './components/AmbientMixer';
import { InlineTaskList } from './components/InlineTaskList';
import { QuickScratchpad } from './components/QuickScratchpad';
import { TasksView } from './components/TasksView';
import { InsightsView } from './components/InsightsView';
import { NotesView } from './components/NotesView';
import { SettingsModal, type SettingsTab } from './components/SettingsModal';
import { BreathingPacer } from './components/BreathingPacer';
import { ZenOverlay } from './components/ZenOverlay';
import type { AgentActionEvent, ServerDeskSnapshot } from './mcp/types';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

export default function App() {
  const initialDeskRef = useRef<DeskData | null>(null);
  if (initialDeskRef.current === null) {
    initialDeskRef.current = loadDeskData();
  }
  const initialTimerRef = useRef<ReturnType<typeof loadTimerRuntime> | null>(null);
  if (initialTimerRef.current === null) {
    initialTimerRef.current = loadTimerRuntime(
      getModeDurationSeconds('focus', initialDeskRef.current.settings),
    );
  }

  const [desk, setDesk] = useState<DeskData>(() => initialDeskRef.current!);
  const [activeView, setActiveView] = useState<AppView>('focus');

  // Timer runtime state (drift-free end timestamp)
  const [mode, setMode] = useState<TimerMode>(() => initialTimerRef.current!.mode);
  const [totalSeconds, setTotalSeconds] = useState(
    () => initialTimerRef.current!.totalSeconds,
  );
  const [remainingSeconds, setRemainingSeconds] = useState(
    () => initialTimerRef.current!.remainingSeconds,
  );
  const [isRunning, setIsRunning] = useState(() => initialTimerRef.current!.isRunning);
  const [cycleCount, setCycleCount] = useState(() => initialTimerRef.current!.cycleCount);

  // Overlays & UI chrome
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('timer');
  const [breathingOpen, setBreathingOpen] = useState(false);
  const [zenOpen, setZenOpen] = useState(false);
  const [soundDrawerOpen, setSoundDrawerOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; isAgent?: boolean } | null>(null);
  const [pendingReflectionSessionId, setPendingReflectionSessionId] = useState<string | null>(null);
  const [reflectionDraft, setReflectionDraft] = useState('');
  const [mcpAuthRequired, setMcpAuthRequired] = useState(false);
  const [mcpRecentActive, setMcpRecentActive] = useState(false);
  const [lastAgentAction, setLastAgentAction] = useState<{
    tool: string;
    summary: string;
    at: string;
  } | null>(null);
  const [pausedSyncToken, setPausedSyncToken] = useState(0);

  const clientIdRef = useRef<string>(makeId('client'));
  const hydratedRef = useRef(false);
  const suppressSyncRef = useRef(false);
  const endTimestampRef = useRef<number | null>(initialTimerRef.current!.endTimestampMs);
  const halfwayFiredRef = useRef(false);
  const lastTickSecondRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);
  const syncTimeoutRef = useRef<number | null>(null);
  const mcpActiveTimeoutRef = useRef<number | null>(null);
  const remainingRef = useRef(remainingSeconds);
  remainingRef.current = remainingSeconds;

  const notify = useCallback((message: string, isAgent = false) => {
    setToast({ message, isAgent });
    if (toastTimeoutRef.current !== null) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = window.setTimeout(() => {
      setToast(null);
    }, isAgent ? 4200 : 3200);
  }, []);

  const markMcpActivity = useCallback(() => {
    setMcpRecentActive(true);
    if (mcpActiveTimeoutRef.current !== null) {
      window.clearTimeout(mcpActiveTimeoutRef.current);
    }
    mcpActiveTimeoutRef.current = window.setTimeout(() => {
      setMcpRecentActive(false);
    }, 60_000);
  }, []);

  // Persist desk data locally whenever it changes
  useEffect(() => {
    saveDeskData(desk);
  }, [desk]);

  // Persist timer runtime locally so offline mobile reloads stay accurate
  useEffect(() => {
    saveTimerRuntime({
      mode,
      totalSeconds,
      remainingSeconds,
      isRunning,
      cycleCount,
      endTimestampMs: isRunning ? endTimestampRef.current : null,
    });
  }, [mode, totalSeconds, remainingSeconds, isRunning, cycleCount]);

  // Fetch MCP status metadata (never returns secrets)
  useEffect(() => {
    fetch('/api/mcp/info')
      .then((res) => (res.ok ? res.json() : null))
      .then((info: { authRequired?: boolean; lastAgentAction?: { tool: string; summary: string; at: string } | null } | null) => {
        if (!info) return;
        setMcpAuthRequired(Boolean(info.authRequired));
        if (info.lastAgentAction) {
          setLastAgentAction(info.lastAgentAction);
          const ageMs = Date.now() - Date.parse(info.lastAgentAction.at);
          if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < 5 * 60_000) {
            setMcpRecentActive(true);
          }
        }
      })
      .catch(() => {
        // Offline mode stays local-first
      });
  }, []);

  const applyServerSnapshot = useCallback((snapshot: ServerDeskSnapshot) => {
    suppressSyncRef.current = true;
    setDesk(snapshot.desk);
    setActiveView(snapshot.activeView);
    setMode(snapshot.timer.mode);
    setTotalSeconds(snapshot.timer.totalSeconds);
    const liveRemaining =
      snapshot.timer.isRunning && snapshot.timer.endTimestampMs !== null
        ? calculateRemainingFromEnd(snapshot.timer.endTimestampMs, Date.now())
        : snapshot.timer.remainingSeconds;
    setRemainingSeconds(liveRemaining);
    setCycleCount(snapshot.timer.cycleCount);
    endTimestampRef.current = snapshot.timer.isRunning ? snapshot.timer.endTimestampMs : null;
    setIsRunning(snapshot.timer.isRunning);
    if (snapshot.lastAgentAction) {
      setLastAgentAction(snapshot.lastAgentAction);
    }
    window.setTimeout(() => {
      suppressSyncRef.current = false;
    }, 350);
  }, []);

  // Subscribe to persisted server state & real-time MCP events via SSE
  useEffect(() => {
    const clientId = clientIdRef.current;
    const fallbackTimer = window.setTimeout(() => {
      hydratedRef.current = true;
    }, 1500);
    const es = new EventSource(`/api/events?clientId=${encodeURIComponent(clientId)}`);

    es.addEventListener('connected', (evt) => {
      window.clearTimeout(fallbackTimer);
      try {
        const data = JSON.parse((evt as MessageEvent<string>).data) as {
          snapshot?: ServerDeskSnapshot;
        };
        if (data.snapshot) {
          applyServerSnapshot(data.snapshot);
        }
      } catch {
        // Ignore malformed payloads
      } finally {
        hydratedRef.current = true;
      }
    });

    es.addEventListener('mcp_update', (evt) => {
      try {
        const data = JSON.parse((evt as MessageEvent<string>).data) as {
          snapshot: ServerDeskSnapshot;
          uiActions?: AgentActionEvent[];
        };
        applyServerSnapshot(data.snapshot);
        markMcpActivity();
        if (data.snapshot.lastAgentAction) {
          notify(`AI · ${data.snapshot.lastAgentAction.summary}`, true);
        }
        for (const action of data.uiActions ?? []) {
          if (action.type === 'navigate' && action.value) {
            setActiveView(action.value as AppView);
          } else if (action.type === 'enter_zen') {
            setZenOpen(true);
          } else if (action.type === 'exit_zen') {
            setZenOpen(false);
          } else if (action.type === 'open_breathing') {
            setBreathingOpen(true);
          } else if (action.type === 'close_breathing') {
            setBreathingOpen(false);
          } else if (action.type === 'preview_chime') {
            calmAudio.playChime(
              data.snapshot.desk.settings.chimeTone,
              data.snapshot.desk.settings.chimeVolume,
              'end',
            );
          } else if (action.type === 'notify' && action.value) {
            notify(`AI · ${action.value}`, true);
          }
        }
      } catch {
        // Ignore malformed event payloads
      }
    });

    es.addEventListener('desk_sync', (evt) => {
      try {
        const data = JSON.parse((evt as MessageEvent<string>).data) as {
          snapshot: ServerDeskSnapshot;
        };
        applyServerSnapshot(data.snapshot);
      } catch {
        // Ignore malformed event payloads
      }
    });

    return () => {
      window.clearTimeout(fallbackTimer);
      es.close();
    };
  }, [applyServerSnapshot, notify, markMcpActivity]);

  // Debounced sync of user-initiated changes to the persisted backend store
  useEffect(() => {
    if (!hydratedRef.current || suppressSyncRef.current) return;
    if (syncTimeoutRef.current !== null) {
      window.clearTimeout(syncTimeoutRef.current);
    }
    syncTimeoutRef.current = window.setTimeout(() => {
      fetch('/api/desk', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Id': clientIdRef.current,
        },
        body: JSON.stringify({
          activeView,
          timer: {
            mode,
            totalSeconds,
            remainingSeconds: remainingRef.current,
            isRunning,
            cycleCount,
            endTimestampMs: isRunning ? endTimestampRef.current : null,
          },
          desk,
        }),
      }).catch(() => {
        // Offline gracefully stays local-first until connection returns
      });
    }, 180);

    return () => {
      if (syncTimeoutRef.current !== null) {
        window.clearTimeout(syncTimeoutRef.current);
      }
    };
  }, [desk, activeView, mode, totalSeconds, isRunning, cycleCount, pausedSyncToken]);

  // Sync Tailwind v4 dark mode class & mobile browser theme-color status bar
  useEffect(() => {
    document.documentElement.classList.toggle('dark', desk.settings.darkMode);
    updateThemeColorMeta(desk.settings.darkMode);
  }, [desk.settings.darkMode]);

  // Sync Web Audio ambient soundscapes
  useEffect(() => {
    calmAudio.syncAmbient(
      desk.settings.ambientVolumes,
      desk.settings.ambientMuted,
    );
  }, [desk.settings.ambientVolumes, desk.settings.ambientMuted]);

  useEffect(() => {
    return () => {
      calmAudio.stopAllAmbient();
    };
  }, []);

  // Sync document title & dynamic favicon progress ring
  useEffect(() => {
    const progress = calculateProgress(remainingSeconds, totalSeconds);
    updateDocumentTitle(isRunning, remainingSeconds, mode);
    updateDynamicFavicon(progress, mode, isRunning);
  }, [isRunning, remainingSeconds, totalSeconds, mode]);

  // Screen Wake Lock during running timer when enabled (re-acquired on visibilitychange)
  useEffect(() => {
    let cancelled = false;
    const acquireIfNeeded = async () => {
      if (
        isRunning &&
        desk.settings.wakeLockEnabled &&
        document.visibilityState === 'visible'
      ) {
        if (!wakeLockRef.current) {
          const sentinel = await requestWakeLock();
          if (!cancelled) wakeLockRef.current = sentinel;
          else sentinel?.release().catch(() => {});
        }
      } else if (wakeLockRef.current && (!isRunning || !desk.settings.wakeLockEnabled)) {
        await wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        acquireIfNeeded();
      }
    };

    acquireIfNeeded();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isRunning, desk.settings.wakeLockEnabled]);

  useEffect(() => {
    return () => {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, []);

  const activeTask = useMemo(
    () => desk.tasks.find((t) => t.id === desk.activeTaskId) ?? null,
    [desk.tasks, desk.activeTaskId],
  );

  const streaks = useMemo(() => computeStreaks(desk.sessions), [desk.sessions]);
  const todayStats = useMemo(() => computeTodayStats(desk.sessions), [desk.sessions]);

  // Completion handler kept in ref so timer interval stays clean
  const completeSessionRef = useRef<(completedMode: TimerMode, skipped: boolean) => void>(() => {});

  completeSessionRef.current = (completedMode: TimerMode, skipped: boolean) => {
    const { settings } = desk;
    const { nextMode, nextCycleCount } = getNextModeAfterCompletion(
      completedMode,
      cycleCount,
      settings.longBreakInterval,
    );

    if (!skipped) {
      if (settings.chimeEnabled) {
        calmAudio.playChime(
          settings.chimeTone,
          settings.chimeVolume,
          completedMode === 'focus' ? 'end' : 'break',
        );
      }

      if (settings.notificationsEnabled) {
        sendDeskNotification(
          completedMode === 'focus' ? 'Focus session complete' : 'Break finished',
          completedMode === 'focus'
            ? `Time for a gentle ${nextMode === 'longBreak' ? 'long' : 'short'} break.`
            : 'Ready to return to your desk when you are.',
        );
      }

      if (completedMode === 'focus') {
        const loggedMinutes = Math.max(1, Math.round(totalSeconds / 60));
        const newSessionId = makeId('sess');
        const newSession: FocusSession = {
          id: newSessionId,
          mode: 'focus',
          durationMinutes: loggedMinutes,
          completedAt: new Date().toISOString(),
          taskId: activeTask?.id ?? null,
          taskTitle: activeTask?.title ?? 'Unlinked focus block',
          category: activeTask?.category ?? 'General',
          reflection: '',
        };
        setDesk((prev) => ({
          ...prev,
          sessions: [newSession, ...prev.sessions],
          tasks: prev.activeTaskId
            ? prev.tasks.map((t) =>
                t.id === prev.activeTaskId
                  ? { ...t, completedPomodoros: t.completedPomodoros + 1 }
                  : t,
              )
            : prev.tasks,
        }));
        setPendingReflectionSessionId(newSessionId);
        setReflectionDraft('');
        notify(`Logged ${loggedMinutes}m focus block.`);
      } else {
        notify('Break complete. Ready for your next focus block.');
      }
    }

    const nextDuration = getModeDurationSeconds(nextMode, settings);
    setCycleCount(nextCycleCount);
    setMode(nextMode);
    setTotalSeconds(nextDuration);
    setRemainingSeconds(nextDuration);
    halfwayFiredRef.current = false;
    lastTickSecondRef.current = null;

    const shouldAutoStart =
      !skipped &&
      ((nextMode === 'focus' && settings.autoStartFocus) ||
        (nextMode !== 'focus' && settings.autoStartBreaks));

    if (shouldAutoStart) {
      endTimestampRef.current = Date.now() + nextDuration * 1000;
      setIsRunning(true);
    } else {
      endTimestampRef.current = null;
      setIsRunning(false);
    }
  };

  // Drift-free Date.now() timer loop (resyncs instantly on mobile wake / visibilitychange)
  useEffect(() => {
    if (!isRunning) return;
    if (endTimestampRef.current === null) {
      endTimestampRef.current = Date.now() + remainingRef.current * 1000;
    }

    const syncClock = () => {
      if (endTimestampRef.current === null) return;
      const nextRemaining = calculateRemainingFromEnd(
        endTimestampRef.current,
        Date.now(),
      );

      if (
        desk.settings.tickEnabled &&
        mode === 'focus' &&
        nextRemaining > 0 &&
        nextRemaining !== lastTickSecondRef.current
      ) {
        lastTickSecondRef.current = nextRemaining;
        calmAudio.playTick(desk.settings.chimeVolume);
      }

      if (
        desk.settings.halfwayCue &&
        desk.settings.chimeEnabled &&
        mode === 'focus' &&
        !halfwayFiredRef.current &&
        totalSeconds >= 120 &&
        nextRemaining <= Math.floor(totalSeconds / 2) &&
        nextRemaining > 0
      ) {
        halfwayFiredRef.current = true;
        calmAudio.playChime(desk.settings.chimeTone, desk.settings.chimeVolume, 'halfway');
      }

      if (nextRemaining <= 0) {
        endTimestampRef.current = null;
        completeSessionRef.current(mode, false);
      } else {
        setRemainingSeconds((prev) => (prev === nextRemaining ? prev : nextRemaining));
      }
    };

    syncClock();
    const intervalId = window.setInterval(syncClock, 250);
    document.addEventListener('visibilitychange', syncClock);
    window.addEventListener('focus', syncClock);
    window.addEventListener('pageshow', syncClock);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', syncClock);
      window.removeEventListener('focus', syncClock);
      window.removeEventListener('pageshow', syncClock);
    };
  }, [
    isRunning,
    mode,
    totalSeconds,
    desk.settings.tickEnabled,
    desk.settings.halfwayCue,
    desk.settings.chimeEnabled,
    desk.settings.chimeTone,
    desk.settings.chimeVolume,
  ]);

  const handleToggleRun = useCallback(() => {
    if (isRunning) {
      endTimestampRef.current = null;
      setIsRunning(false);
    } else {
      const startFrom = remainingSeconds > 0 ? remainingSeconds : totalSeconds;
      if (remainingSeconds <= 0) {
        setRemainingSeconds(startFrom);
      }
      endTimestampRef.current = Date.now() + startFrom * 1000;
      setIsRunning(true);
    }
  }, [isRunning, remainingSeconds, totalSeconds]);

  const handleSelectMode = useCallback(
    (nextMode: TimerMode) => {
      endTimestampRef.current = null;
      setIsRunning(false);
      halfwayFiredRef.current = false;
      lastTickSecondRef.current = null;
      const secs = getModeDurationSeconds(nextMode, desk.settings);
      setMode(nextMode);
      setTotalSeconds(secs);
      setRemainingSeconds(secs);
    },
    [desk.settings],
  );

  const handleReset = useCallback(() => {
    endTimestampRef.current = null;
    setIsRunning(false);
    halfwayFiredRef.current = false;
    lastTickSecondRef.current = null;
    const secs = getModeDurationSeconds(mode, desk.settings);
    setTotalSeconds(secs);
    setRemainingSeconds(secs);
  }, [mode, desk.settings]);

  const handleSkip = useCallback(() => {
    endTimestampRef.current = null;
    completeSessionRef.current(mode, true);
  }, [mode]);

  const handleAdjustSeconds = useCallback(
    (delta: number) => {
      setRemainingSeconds((prev) => {
        const next = Math.max(60, Math.min(120 * 60, prev + delta));
        if (isRunning && endTimestampRef.current !== null) {
          endTimestampRef.current = Date.now() + next * 1000;
        }
        setTotalSeconds((t) => Math.max(next, delta > 0 ? t + delta : Math.max(60, t + delta)));
        return next;
      });
      setPausedSyncToken((n) => n + 1);
    },
    [isRunning],
  );

  const handleUpdateSettings = useCallback(
    (partial: Partial<DeskSettings>) => {
      setDesk((prev) => {
        const nextSettings = { ...prev.settings, ...partial };
        if (
          !isRunning &&
          (partial.focusMinutes !== undefined ||
            partial.shortBreakMinutes !== undefined ||
            partial.longBreakMinutes !== undefined)
        ) {
          const secs = getModeDurationSeconds(mode, nextSettings);
          setTotalSeconds(secs);
          setRemainingSeconds(secs);
        }
        return { ...prev, settings: nextSettings };
      });
    },
    [isRunning, mode],
  );

  const handleChangeAmbientVolume = useCallback(
    (id: AmbientChannelId, volume: number) => {
      setDesk((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ambientMuted: volume > 0 ? false : prev.settings.ambientMuted,
          ambientVolumes: {
            ...prev.settings.ambientVolumes,
            [id]: volume,
          },
        },
      }));
    },
    [],
  );

  const handleResetAmbient = useCallback(() => {
    setDesk((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ambientVolumes: {
          rain: 0,
          fireplace: 0,
          cafe: 0,
          wind: 0,
          brown: 0,
          binaural: 0,
        },
      },
    }));
  }, []);

  const handlePreviewChime = useCallback(
    (tone: ChimeTone) => {
      calmAudio.playChime(tone, desk.settings.chimeVolume, 'end');
    },
    [desk.settings.chimeVolume],
  );

  // Task handlers
  const handleAddTask = useCallback(
    (
      title: string,
      estimated: number,
      category: TaskCategory,
      note = '',
      priority = false,
    ) => {
      const task: Task = {
        id: makeId('task'),
        title,
        category,
        estimatedPomodoros: estimated,
        completedPomodoros: 0,
        completed: false,
        priority,
        note,
        subtasks: [],
        createdAt: new Date().toISOString(),
      };
      setDesk((prev) => ({
        ...prev,
        tasks: [task, ...prev.tasks],
        activeTaskId: prev.activeTaskId ?? task.id,
      }));
    },
    [],
  );

  const handleUpdateTask = useCallback((id: string, partial: Partial<Task>) => {
    setDesk((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, ...partial } : t)),
    }));
  }, []);

  const handleToggleTaskComplete = useCallback((id: string) => {
    setDesk((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === id ? { ...t, completed: !t.completed } : t,
      ),
    }));
  }, []);

  const handleIncrementPomodoro = useCallback(
    (id: string) => {
      const target = desk.tasks.find((t) => t.id === id);
      if (!target) return;
      const newSession: FocusSession = {
        id: makeId('sess'),
        mode: 'focus',
        durationMinutes: desk.settings.focusMinutes,
        completedAt: new Date().toISOString(),
        taskId: target.id,
        taskTitle: target.title,
        category: target.category,
        reflection: '',
      };
      setDesk((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === id
            ? { ...t, completedPomodoros: t.completedPomodoros + 1 }
            : t,
        ),
        sessions: [newSession, ...prev.sessions],
      }));
      notify(`Logged 1 pomodoro for "${target.title}".`);
    },
    [desk.tasks, desk.settings.focusMinutes, notify],
  );

  const handleDeleteTask = useCallback((id: string) => {
    setDesk((prev) => {
      const remaining = prev.tasks.filter((t) => t.id !== id);
      return {
        ...prev,
        tasks: remaining,
        activeTaskId:
          prev.activeTaskId === id
            ? remaining.find((t) => !t.completed)?.id ?? remaining[0]?.id ?? null
            : prev.activeTaskId,
      };
    });
  }, []);

  const handleMoveTask = useCallback((id: string, direction: 'up' | 'down') => {
    setDesk((prev) => {
      const index = prev.tasks.findIndex((t) => t.id === id);
      if (index === -1) return prev;
      const nextIndex = direction === 'up' ? index - 1 : index + 1;
      if (nextIndex < 0 || nextIndex >= prev.tasks.length) return prev;
      const copy = [...prev.tasks];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, item);
      return { ...prev, tasks: copy };
    });
  }, []);

  const handleClearCompletedTasks = useCallback(() => {
    setDesk((prev) => {
      const remaining = prev.tasks.filter((t) => !t.completed);
      return {
        ...prev,
        tasks: remaining,
        activeTaskId:
          prev.activeTaskId && remaining.some((t) => t.id === prev.activeTaskId)
            ? prev.activeTaskId
            : remaining[0]?.id ?? null,
      };
    });
    notify('Cleared completed tasks.');
  }, [notify]);

  const handleAddSubtask = useCallback((taskId: string, title: string) => {
    setDesk((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: [
                ...t.subtasks,
                { id: makeId('sub'), title, done: false },
              ],
            }
          : t,
      ),
    }));
  }, []);

  const handleToggleSubtask = useCallback((taskId: string, subtaskId: string) => {
    setDesk((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.map((s) =>
                s.id === subtaskId ? { ...s, done: !s.done } : s,
              ),
            }
          : t,
      ),
    }));
  }, []);

  const handleDeleteSubtask = useCallback((taskId: string, subtaskId: string) => {
    setDesk((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? { ...t, subtasks: t.subtasks.filter((s) => s.id !== subtaskId) }
          : t,
      ),
    }));
  }, []);

  // Scratchpad handlers
  const handleAddScratch = useCallback((text: string) => {
    setDesk((prev) => ({
      ...prev,
      scratchpad: [
        { id: makeId('scr'), text, createdAt: new Date().toISOString() },
        ...prev.scratchpad,
      ],
    }));
  }, []);

  const handlePromoteScratch = useCallback(
    (id: string) => {
      const item = desk.scratchpad.find((s) => s.id === id);
      if (!item) return;
      const newTask: Task = {
        id: makeId('task'),
        title: item.text,
        category: 'Study',
        estimatedPomodoros: 1,
        completedPomodoros: 0,
        completed: false,
        priority: false,
        note: 'Moved from Brain Dump.',
        subtasks: [],
        createdAt: new Date().toISOString(),
      };
      setDesk((prev) => ({
        ...prev,
        scratchpad: prev.scratchpad.filter((s) => s.id !== id),
        tasks: [newTask, ...prev.tasks],
        activeTaskId: prev.activeTaskId ?? newTask.id,
      }));
      notify('Moved thought to your task checklist.');
    },
    [desk.scratchpad, notify],
  );

  const handleDeleteScratch = useCallback((id: string) => {
    setDesk((prev) => ({
      ...prev,
      scratchpad: prev.scratchpad.filter((s) => s.id !== id),
    }));
  }, []);

  // Notes handlers
  const handleCreateNote = useCallback(
    (template?: { title: string; content: string; category: TaskCategory | 'Journal' }) => {
      const id = makeId('note');
      const now = new Date().toISOString();
      const note: StudyNote = {
        id,
        title: template?.title ?? 'Untitled note',
        content: template?.content ?? '',
        category: template?.category ?? 'Journal',
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };
      setDesk((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
      return id;
    },
    [],
  );

  const handleUpdateNote = useCallback((id: string, partial: Partial<StudyNote>) => {
    setDesk((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === id ? { ...n, ...partial, updatedAt: new Date().toISOString() } : n,
      ),
    }));
  }, []);

  const handleDeleteNote = useCallback((id: string) => {
    setDesk((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== id),
    }));
  }, []);

  // Manual session log & delete
  const handleLogManualSession = useCallback(
    (entry: {
      taskTitle: string;
      durationMinutes: number;
      category: TaskCategory | 'General';
      reflection: string;
    }) => {
      const session: FocusSession = {
        id: makeId('sess'),
        mode: 'focus',
        durationMinutes: entry.durationMinutes,
        completedAt: new Date().toISOString(),
        taskId: null,
        taskTitle: entry.taskTitle,
        category: entry.category,
        reflection: entry.reflection,
      };
      setDesk((prev) => ({ ...prev, sessions: [session, ...prev.sessions] }));
      notify('Session added to your log.');
    },
    [notify],
  );

  const handleDeleteSession = useCallback((id: string) => {
    setDesk((prev) => ({
      ...prev,
      sessions: prev.sessions.filter((s) => s.id !== id),
    }));
  }, []);

  const handleSaveReflection = (e: React.FormEvent) => {
    e.preventDefault();
    if (pendingReflectionSessionId && reflectionDraft.trim()) {
      setDesk((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) =>
          s.id === pendingReflectionSessionId
            ? { ...s, reflection: reflectionDraft.trim() }
            : s,
        ),
      }));
      notify('Reflection saved.');
    }
    setPendingReflectionSessionId(null);
    setReflectionDraft('');
  };

  // Export / Import
  const handleExportJson = () => {
    triggerDownload(
      `stilldesk-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(desk, null, 2),
      'application/json',
    );
    notify('Backup exported.');
  };

  const handleExportCsv = () => {
    triggerDownload(
      `stilldesk-sessions-${new Date().toISOString().slice(0, 10)}.csv`,
      buildSessionsCsv(desk.sessions),
      'text/csv;charset=utf-8',
    );
    notify('Session log exported as CSV.');
  };

  const handleImportJson = (raw: string): boolean => {
    const parsed = parseImportedDeskJson(raw);
    if (!parsed) return false;
    setDesk(parsed);
    const secs = getModeDurationSeconds(mode, parsed.settings);
    setTotalSeconds(secs);
    setRemainingSeconds(secs);
    return true;
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (breathingOpen) setBreathingOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (zenOpen) setZenOpen(false);
        return;
      }

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleToggleRun();
      } else if (e.key.toLowerCase() === 'r') {
        handleReset();
      } else if (e.key.toLowerCase() === 's') {
        handleSkip();
      } else if (e.key === '1') {
        handleSelectMode('focus');
      } else if (e.key === '2') {
        handleSelectMode('shortBreak');
      } else if (e.key === '3') {
        handleSelectMode('longBreak');
      } else if (e.key.toLowerCase() === 'm') {
        handleUpdateSettings({ ambientMuted: !desk.settings.ambientMuted });
      } else if (e.key.toLowerCase() === 'z') {
        setZenOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    breathingOpen,
    settingsOpen,
    zenOpen,
    handleToggleRun,
    handleReset,
    handleSkip,
    handleSelectMode,
    handleUpdateSettings,
    desk.settings.ambientMuted,
  ]);

  const goalPct = Math.min(
    100,
    Math.round(
      (todayStats.todaySessions / Math.max(1, desk.settings.dailyGoalPomodoros)) *
        100,
    ),
  );

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--text-primary)] transition-colors duration-200">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        onEnterZen={() => setZenOpen(true)}
        darkMode={desk.settings.darkMode}
        onToggleDarkMode={() =>
          handleUpdateSettings({ darkMode: !desk.settings.darkMode })
        }
        onOpenBreathing={() => setBreathingOpen(true)}
        onOpenMcp={() => {
          setSettingsTab('mcp');
          setSettingsOpen(true);
        }}
        onOpenPreferences={() => {
          setSettingsTab('timer');
          setSettingsOpen(true);
        }}
        mcpAuthRequired={mcpAuthRequired}
        mcpRecentActive={mcpRecentActive}
      />

      <main className="mx-auto max-w-[1200px] px-4 py-5 sm:px-8 sm:py-9 pb-32 md:pb-9">
        {/* Quiet workspace utility bar */}
        <div className="mb-5 sm:mb-7 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)] tabular-nums">
            <span>{streaks.currentStreak}-day streak</span>
            <span aria-hidden="true">·</span>
            <span>{formatMinutesAsHours(todayStats.todayMinutes)} today</span>
            <span aria-hidden="true">·</span>
            <span>
              {todayStats.todaySessions}/{desk.settings.dailyGoalPomodoros} goal ({goalPct}%)
            </span>
          </div>

          <div className="hidden md:flex items-center gap-2">
            <PWAInstallButton />

            <button
              type="button"
              onClick={() => setBreathingOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Wind className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Breathe</span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleUpdateSettings({ darkMode: !desk.settings.darkMode })
              }
              aria-label={
                desk.settings.darkMode ? 'Switch to light theme' : 'Switch to dark theme'
              }
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {desk.settings.darkMode ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setSettingsTab('mcp');
                setSettingsOpen(true);
              }}
              title={
                mcpAuthRequired
                  ? lastAgentAction
                    ? `MCP Protected · Last agent: ${lastAgentAction.summary}`
                    : 'MCP Protected (Bearer token required)'
                  : lastAgentAction
                    ? `MCP Open · Last agent: ${lastAgentAction.summary}`
                    : 'MCP Open access (set MCP_AUTH_TOKEN to protect)'
              }
              aria-label={`AI and MCP settings (${mcpAuthRequired ? 'protected' : 'open access'}${mcpRecentActive ? ', recent agent activity' : ''})`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {mcpAuthRequired ? (
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
              ) : (
                <Plug className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>MCP</span>
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full transition-colors ${
                  mcpRecentActive
                    ? 'bg-[var(--accent-focus)]'
                    : mcpAuthRequired
                      ? 'bg-emerald-500/80'
                      : 'bg-amber-500/75'
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => {
                setSettingsTab('timer');
                setSettingsOpen(true);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Preferences</span>
            </button>
          </div>
        </div>

        {/* Active View */}
        {activeView === 'focus' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            {/* Primary Left Column: Timer + Ambient Soundscape */}
            <div className="lg:col-span-7 space-y-6">
              <TimerRing
                mode={mode}
                remainingSeconds={remainingSeconds}
                totalSeconds={totalSeconds}
                isRunning={isRunning}
                cycleCount={cycleCount}
                longBreakInterval={desk.settings.longBreakInterval}
                activeTask={activeTask}
                onSelectMode={handleSelectMode}
                onToggleRun={handleToggleRun}
                onReset={handleReset}
                onSkip={handleSkip}
                onAdjustSeconds={handleAdjustSeconds}
                onOpenBreathing={() => setBreathingOpen(true)}
                onGoToTasks={() => setActiveView('tasks')}
              />

              {/* Optional calm reflection capture right after a focus session */}
              {pendingReflectionSessionId && (
                <form
                  onSubmit={handleSaveReflection}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-3 sm:flex-row sm:items-center"
                >
                  <div className="flex-1 min-w-0">
                    <label
                      htmlFor="reflection-input"
                      className="block text-xs font-medium text-[var(--text-primary)]"
                    >
                      Quick reflection from that {getModeLabel('focus').toLowerCase()} block
                    </label>
                    <input
                      id="reflection-input"
                      type="text"
                      value={reflectionDraft}
                      onChange={(e) => setReflectionDraft(e.target.value)}
                      placeholder="One line about what went well or what comes next..."
                      className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-focus)] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-2 shrink-0 sm:self-end">
                    <button
                      type="submit"
                      className="inline-flex h-9 items-center gap-1 rounded-xl bg-[var(--accent-focus)] px-3.5 text-xs font-semibold text-white cursor-pointer dark:text-[#0f1714]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Save</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingReflectionSessionId(null)}
                      aria-label="Dismiss reflection"
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              )}

              {/* Inline Soundscape card on desktop; mobile uses floating Sound pill & slide-up drawer */}
              <div className="hidden md:block">
                <AmbientMixer
                  settings={desk.settings}
                  onChangeAmbientVolume={handleChangeAmbientVolume}
                  onToggleAmbientMute={() =>
                    handleUpdateSettings({ ambientMuted: !desk.settings.ambientMuted })
                  }
                  onResetAmbient={handleResetAmbient}
                  onPreviewChime={handlePreviewChime}
                  onUpdateSettings={handleUpdateSettings}
                />
              </div>
            </div>

            {/* Secondary Right Column: Inline Task Checklist + Brain Dump */}
            <div className="lg:col-span-5 space-y-6">
              <InlineTaskList
                tasks={desk.tasks}
                activeTaskId={desk.activeTaskId}
                onSelectActive={(id) =>
                  setDesk((prev) => ({ ...prev, activeTaskId: id }))
                }
                onToggleComplete={handleToggleTaskComplete}
                onAddTask={(title, est, cat) => handleAddTask(title, est, cat)}
                onIncrementPomodoro={handleIncrementPomodoro}
                onDeleteTask={handleDeleteTask}
                onClearCompleted={handleClearCompletedTasks}
                onOpenFullTasks={() => setActiveView('tasks')}
              />

              <QuickScratchpad
                items={desk.scratchpad}
                onAdd={handleAddScratch}
                onPromoteToTask={handlePromoteScratch}
                onDelete={handleDeleteScratch}
              />
            </div>
          </div>
        )}

        {activeView === 'tasks' && (
          <TasksView
            tasks={desk.tasks}
            activeTaskId={desk.activeTaskId}
            onAddTask={handleAddTask}
            onUpdateTask={handleUpdateTask}
            onDeleteTask={handleDeleteTask}
            onToggleComplete={handleToggleTaskComplete}
            onIncrementPomodoro={handleIncrementPomodoro}
            onMoveTask={handleMoveTask}
            onFocusTask={(id) => {
              setDesk((prev) => ({ ...prev, activeTaskId: id }));
              handleSelectMode('focus');
              setActiveView('focus');
            }}
            onAddSubtask={handleAddSubtask}
            onToggleSubtask={handleToggleSubtask}
            onDeleteSubtask={handleDeleteSubtask}
            onClearCompleted={handleClearCompletedTasks}
          />
        )}

        {activeView === 'insights' && (
          <InsightsView
            sessions={desk.sessions}
            focusMinutesSetting={desk.settings.focusMinutes}
            dailyGoalPomodoros={desk.settings.dailyGoalPomodoros}
            onLogManualSession={handleLogManualSession}
            onDeleteSession={handleDeleteSession}
            onExportCsv={handleExportCsv}
          />
        )}

        {activeView === 'notes' && (
          <NotesView
            notes={desk.notes}
            onCreateNote={handleCreateNote}
            onUpdateNote={handleUpdateNote}
            onDeleteNote={handleDeleteNote}
          />
        )}
      </main>

      <footer className="mx-auto max-w-[1200px] px-5 pb-28 md:pb-10 pt-2 sm:px-8 text-center text-xs text-[var(--text-muted)]">
        Stilldesk · Quiet synced study space.
        <span className="desktop-hint">
          {' '}
          Press{' '}
          <kbd
            className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[10px]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            Space
          </kbd>{' '}
          to start or pause.
        </span>
      </footer>

      {/* Mobile-only fixed bottom navigation & floating Soundscape drawer */}
      <MobileBottomNav activeView={activeView} onChangeView={setActiveView} />

      <SoundscapeDrawer
        open={soundDrawerOpen}
        onOpenChange={setSoundDrawerOpen}
        settings={desk.settings}
        onChangeAmbientVolume={handleChangeAmbientVolume}
        onToggleAmbientMute={() =>
          handleUpdateSettings({ ambientMuted: !desk.settings.ambientMuted })
        }
        onResetAmbient={handleResetAmbient}
        onPreviewChime={handlePreviewChime}
        onUpdateSettings={handleUpdateSettings}
      />

      <OfflineIndicator />

      {/* Modals & Overlays */}
      {settingsOpen && (
        <SettingsModal
          initialTab={settingsTab}
          settings={desk.settings}
          lastAgentAction={lastAgentAction}
          onUpdateSettings={handleUpdateSettings}
          onPreviewChime={handlePreviewChime}
          onExportJson={handleExportJson}
          onExportCsv={handleExportCsv}
          onImportJson={handleImportJson}
          onResetDemoData={() => {
            const seeded = createSeedData();
            setDesk(seeded);
            handleReset();
          }}
          onClearAllData={() => {
            setDesk((prev) => createEmptyDeskData(prev.settings));
            handleReset();
          }}
          onClose={() => setSettingsOpen(false)}
          onNotify={notify}
        />
      )}

      {breathingOpen && (
        <BreathingPacer onClose={() => setBreathingOpen(false)} />
      )}

      {zenOpen && (
        <ZenOverlay
          mode={mode}
          remainingSeconds={remainingSeconds}
          totalSeconds={totalSeconds}
          isRunning={isRunning}
          backdropId={desk.settings.zenBackdrop}
          activeTask={activeTask}
          ambientMuted={desk.settings.ambientMuted}
          onToggleRun={handleToggleRun}
          onSkip={handleSkip}
          onToggleMute={() =>
            handleUpdateSettings({ ambientMuted: !desk.settings.ambientMuted })
          }
          onChangeBackdrop={(id) => handleUpdateSettings({ zenBackdrop: id })}
          onOpenBreathing={() => setBreathingOpen(true)}
          onExit={() => setZenOpen(false)}
        />
      )}

      {/* Subtle transient feedback toast (clears mobile bottom nav cleanly) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-nav-offset md:bottom-6 left-1/2 z-50 -translate-x-1/2 inline-flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-xs font-medium text-[var(--text-primary)] shadow-lg"
        >
          {toast.isAgent && (
            <Plug className="h-3.5 w-3.5 shrink-0 text-[var(--accent-focus)]" aria-hidden="true" />
          )}
          <span className="truncate">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
