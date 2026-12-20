import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, X, Plug } from 'lucide-react';
import {
  DEFAULT_SETTINGS,
  createZeroAmbientVolumes,
  type AmbientChannelId,
  type AppView,
  type ChimeTone,
  type DeskData,
  type DeskSettings,
  type DeskTag,
  type DeskTheme,
  type FocusSession,
  type StudyNote,
  type TagColorId,
  type Task,
  type TaskCategory,
  type TimerMode,
} from './types/desk';
import {
  calculateElapsedFromStart,
  calculateFlowtimeBreakMinutes,
  calculateProgress,
  calculateRemainingFromEnd,
  getModeDurationSeconds,
  getNextModeAfterCompletion,
  resolveModeTransition,
} from './utils/timer';
import {
  XP_PER_POMODORO,
  computeJourneyProgress,
  countCompletedFocusPomodoros,
  getActiveNewFeaturesSet,
  isFeatureUnlocked,
  isItemUnlocked,
  pruneExpiredUnlockBadges,
  recordLevelUnlockBadges,
  resolveActiveTheme,
  type JourneyLevelDef,
  type UnlockFeatureId,
} from './utils/journey';
import {
  isDocumentPipSupported,
  openFloatingMiniTimer,
  type MiniTimerState,
} from './utils/miniTimer';
import {
  buildSessionsCsv,
  computeStreaks,
  computeTodayStats,
  formatMinutesAsHours,
  parseImportedDeskJson,
} from './utils/stats';
import {
  clearStoredDeskData,
  loadDeskData,
  loadTimerRuntime,
  saveDeskData,
  saveTimerRuntime,
} from './utils/storage';
import { clearPrivateClientCaches } from './utils/clientCache';
import { createEmptyDeskData, createSeedData } from './utils/seedData';
import { calmAudio } from './utils/audio';
import { resolveGlobalShortcut } from './utils/shortcuts';
import {
  READ_ONLY_PREVIEW_NOTICE,
  cloneDeskSnapshot,
  hasDeskProgress,
  shouldPersistLocally,
  shouldSyncToServer,
  type SavedRealDeskSnapshot,
} from './utils/previewGuard';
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
import { OfflineIndicator } from './components/OfflineIndicator';
import { TimerRing } from './components/TimerRing';
import { JourneyModal } from './components/JourneyModal';
import { AmbientMixer } from './components/AmbientMixer';
import { InlineTaskList } from './components/InlineTaskList';
import { QuickScratchpad } from './components/QuickScratchpad';
import { TasksView } from './components/TasksView';
import { TagsView } from './components/TagsView';
import { InsightsView } from './components/InsightsView';
import { NotesView } from './components/NotesView';
import { SettingsModal, type SettingsTab } from './components/SettingsModal';
import { AuthModal } from './components/AuthModal';
import { BreathingPacer } from './components/BreathingPacer';
import { ZenOverlay } from './components/ZenOverlay';
import { CommandPalette } from './components/CommandPalette';
import { WelcomePromptCard } from './components/WelcomePromptCard';
import { DemoModeBanner } from './components/DemoModeBanner';
import { GuestBackupBanner } from './components/GuestBackupBanner';
import {
  GUEST_BACKUP_DISMISSED_KEY,
  WELCOME_CHOICE_KEY,
  dismissGuestBackupNudge,
  isGuestBackupNudgeDismissed,
  readWelcomeChoice,
  saveWelcomeChoice,
  shouldShowGuestBackupNudge,
} from './utils/welcomePrefs';
import {
  enqueueDeskSync,
  flushQueuedDeskSync,
  getSyncQueueStorageKey,
  readQueuedDeskSync,
} from './utils/offlineSyncQueue';
import type { AgentActionEvent, ServerDeskSnapshot } from './mcp/types';
import type { PublicUser } from './server/types';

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
  const [elapsedSeconds, setElapsedSeconds] = useState(() =>
    initialTimerRef.current!.mode === 'flowtime'
      ? initialTimerRef.current!.isRunning && initialTimerRef.current!.flowStartTimestampMs
        ? calculateElapsedFromStart(initialTimerRef.current!.flowStartTimestampMs, Date.now())
        : initialTimerRef.current!.remainingSeconds
      : 0,
  );
  const [isRunning, setIsRunning] = useState(() => initialTimerRef.current!.isRunning);
  const [cycleCount, setCycleCount] = useState(() => initialTimerRef.current!.cycleCount);

  // Overlays & UI chrome
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('timer');
  const [breathingOpen, setBreathingOpen] = useState(false);
  const [zenOpen, setZenOpen] = useState(false);
  const [soundDrawerOpen, setSoundDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [hasPendingSync, setHasPendingSync] = useState(false);
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);
  const [journeyModal, setJourneyModal] = useState<{
    mode: 'roadmap' | 'celebration';
    level?: JourneyLevelDef | null;
  } | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [miniTimerOpen, setMiniTimerOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; isAgent?: boolean } | null>(null);
  const [pendingReflectionSessionId, setPendingReflectionSessionId] = useState<string | null>(null);
  const [reflectionDraft, setReflectionDraft] = useState('');

  // Guest Mode + Multi-user account state
  const [user, setUser] = useState<PublicUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authDefaultImportGuest, setAuthDefaultImportGuest] = useState(false);
  const [revealedMcpToken, setRevealedMcpToken] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [previewReturnInfo, setPreviewReturnInfo] = useState<{
    level: number;
    hasRealProgress: boolean;
  } | null>(null);
  const demoModeRef = useRef(false);
  demoModeRef.current = demoMode;
  const savedRealStateRef = useRef<SavedRealDeskSnapshot | null>(null);
  const [welcomeDismissed, setWelcomeDismissed] = useState(
    () => readWelcomeChoice() !== null,
  );
  const [guestBackupDismissed, setGuestBackupDismissed] = useState(() =>
    isGuestBackupNudgeDismissed(),
  );

  const [mcpRecentActive, setMcpRecentActive] = useState(false);
  const [lastAgentAction, setLastAgentAction] = useState<{
    tool: string;
    summary: string;
    at: string;
  } | null>(null);
  const [pausedSyncToken, setPausedSyncToken] = useState(0);
  const [badgeClockMs, setBadgeClockMs] = useState(() => Date.now());
  const [journeyPulseKey, setJourneyPulseKey] = useState(0);
  const [highlightedFeature, setHighlightedFeature] = useState<UnlockFeatureId | null>(null);
  const highlightTimeoutRef = useRef<number | null>(null);

  const clientIdRef = useRef<string>(makeId('client'));
  const hydratedRef = useRef(false);
  const suppressSyncRef = useRef(false);
  const timerIntervalRef = useRef<number | null>(null);
  const endTimestampRef = useRef<number | null>(initialTimerRef.current!.endTimestampMs);
  const flowStartTimestampRef = useRef<number | null>(
    initialTimerRef.current!.flowStartTimestampMs ?? null,
  );
  const miniTimerRef = useRef<{
    update: (state: MiniTimerState) => void;
    close: () => void;
  } | null>(null);
  const halfwayFiredRef = useRef(false);
  const lastTickSecondRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);
  const syncTimeoutRef = useRef<number | null>(null);
  const mcpActiveTimeoutRef = useRef<number | null>(null);
  const remainingRef = useRef(remainingSeconds);
  remainingRef.current = remainingSeconds;
  const elapsedRef = useRef(elapsedSeconds);
  elapsedRef.current = elapsedSeconds;
  const pendingLevelCheckRef = useRef<number | null>(null);

  const clearActiveTimerInterval = useCallback(() => {
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  }, []);

  const notify = useCallback((message: string, isAgent = false) => {
    setToast({ message, isAgent });
    if (toastTimeoutRef.current !== null) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = window.setTimeout(() => {
      setToast(null);
    }, isAgent ? 4200 : 3200);
  }, []);

  const blockIfPreview = useCallback(
    (message = READ_ONLY_PREVIEW_NOTICE): boolean => {
      if (!demoModeRef.current) return false;
      notify(message);
      return true;
    },
    [notify],
  );

  const markMcpActivity = useCallback(() => {
    setMcpRecentActive(true);
    if (mcpActiveTimeoutRef.current !== null) {
      window.clearTimeout(mcpActiveTimeoutRef.current);
    }
    mcpActiveTimeoutRef.current = window.setTimeout(() => {
      setMcpRecentActive(false);
    }, 60_000);
  }, []);

  // Persist desk locally ONLY in real Guest Mode (never in read-only Example Overview or signed-in accounts)
  useEffect(() => {
    if (!shouldPersistLocally({ authChecked, isSignedIn: Boolean(user), isPreviewMode: demoMode })) {
      return;
    }
    saveDeskData(desk);
  }, [authChecked, desk, user, demoMode]);

  // Persist timer runtime locally ONLY in real Guest Mode after auth check finishes
  useEffect(() => {
    if (!shouldPersistLocally({ authChecked, isSignedIn: Boolean(user), isPreviewMode: demoMode })) {
      return;
    }
    saveTimerRuntime({
      mode,
      totalSeconds,
      remainingSeconds: mode === 'flowtime' ? elapsedSeconds : remainingSeconds,
      isRunning,
      cycleCount,
      endTimestampMs: mode !== 'flowtime' && isRunning ? endTimestampRef.current : null,
      flowStartTimestampMs: mode === 'flowtime' && isRunning ? flowStartTimestampRef.current : null,
    });
  }, [authChecked, user, demoMode, mode, totalSeconds, remainingSeconds, elapsedSeconds, isRunning, cycleCount]);

  // Check active session on mount (no login wall — Guest Mode works immediately if null)
  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { user?: PublicUser | null } | null) => {
        if (cancelled) return;
        const authedUser = data?.user ?? null;
        if (authedUser) {
          // Immediately remove any leftover Guest Mode data or other users' queues,
          // while preserving this exact user's pending offline sync queue and welcome choice.
          const ownQueueKey = getSyncQueueStorageKey(authedUser.id);
          clearStoredDeskData([ownQueueKey, WELCOME_CHOICE_KEY]);
          void clearPrivateClientCaches();
          setHasPendingSync(Boolean(readQueuedDeskSync(authedUser.id)));
          savedRealStateRef.current = null;
          setPreviewReturnInfo(null);
          demoModeRef.current = false;
          setDemoMode(false);
          setSelectedNoteId(null);
          setPendingReflectionSessionId(null);
          setReflectionDraft('');
          setJourneyModal(null);
          setUser(authedUser);
        } else {
          setHasPendingSync(false);
          setUser(null);
        }
      })
      .catch(() => {
        // Offline stays cleanly in Guest Mode
      })
      .finally(() => {
        if (!cancelled) {
          setAuthChecked(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const applyServerSnapshot = useCallback(
    (snapshot: ServerDeskSnapshot) => {
      suppressSyncRef.current = true;
      clearActiveTimerInterval();
      halfwayFiredRef.current = false;
      lastTickSecondRef.current = null;
      flowStartTimestampRef.current = null;
      setDesk(snapshot.desk);
      setActiveView(snapshot.activeView);
      setMode(snapshot.timer.mode);
      setTotalSeconds(snapshot.timer.totalSeconds);
      const isFlow = snapshot.timer.mode === 'flowtime';
      if (isFlow) {
        setElapsedSeconds(snapshot.timer.remainingSeconds);
        setRemainingSeconds(0);
        endTimestampRef.current = null;
      } else {
        const liveRemaining =
          snapshot.timer.isRunning && snapshot.timer.endTimestampMs !== null
            ? calculateRemainingFromEnd(snapshot.timer.endTimestampMs, Date.now())
            : snapshot.timer.remainingSeconds;
        setRemainingSeconds(liveRemaining);
        setElapsedSeconds(0);
        endTimestampRef.current = snapshot.timer.isRunning
          ? snapshot.timer.endTimestampMs
          : null;
      }
      setCycleCount(snapshot.timer.cycleCount);
      setIsRunning(snapshot.timer.isRunning);
      if (snapshot.lastAgentAction) {
        setLastAgentAction(snapshot.lastAgentAction);
      }
      window.setTimeout(() => {
        suppressSyncRef.current = false;
      }, 350);
    },
    [clearActiveTimerInterval],
  );

  const stashServerSnapshotForPreview = useCallback((snapshot: ServerDeskSnapshot) => {
    const isFlow = snapshot.timer.mode === 'flowtime';
    const nextLevel = computeJourneyProgress(
      snapshot.desk.sessions,
      false,
      snapshot.desk.totalXp,
    ).currentLevel.level;
    savedRealStateRef.current = {
      desk: cloneDeskSnapshot(snapshot.desk),
      activeView: snapshot.activeView,
      mode: snapshot.timer.mode,
      totalSeconds: snapshot.timer.totalSeconds,
      remainingSeconds: isFlow
        ? 0
        : snapshot.timer.isRunning && snapshot.timer.endTimestampMs !== null
          ? calculateRemainingFromEnd(snapshot.timer.endTimestampMs, Date.now())
          : snapshot.timer.remainingSeconds,
      elapsedSeconds: isFlow ? snapshot.timer.remainingSeconds : 0,
      cycleCount: snapshot.timer.cycleCount,
      isRunning: snapshot.timer.isRunning,
      endTimestampMs: !isFlow && snapshot.timer.isRunning ? snapshot.timer.endTimestampMs : null,
      flowStartTimestampMs: null,
      realLevel: nextLevel,
      hasRealProgress: true,
    };
    setPreviewReturnInfo({ level: nextLevel, hasRealProgress: true });
    if (snapshot.lastAgentAction) {
      setLastAgentAction(snapshot.lastAgentAction);
    }
  }, []);

  // Subscribe to isolated per-user SSE updates ONLY when signed in (avoids 401 noise in Guest Mode)
  useEffect(() => {
    if (!user) {
      hydratedRef.current = false;
      return;
    }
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
          if (demoModeRef.current) {
            stashServerSnapshotForPreview(data.snapshot);
          } else {
            applyServerSnapshot(data.snapshot);
          }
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
        if (demoModeRef.current) {
          stashServerSnapshotForPreview(data.snapshot);
          markMcpActivity();
          return;
        }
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
        if (demoModeRef.current) {
          stashServerSnapshotForPreview(data.snapshot);
        } else {
          applyServerSnapshot(data.snapshot);
        }
      } catch {
        // Ignore malformed event payloads
      }
    });

    return () => {
      window.clearTimeout(fallbackTimer);
      es.close();
    };
  }, [user, applyServerSnapshot, stashServerSnapshotForPreview, notify, markMcpActivity]);

  // Flush queued signed-in changes whenever connectivity returns
  const flushUserOfflineQueue = useCallback(
    async (userId: string) => {
      if (!readQueuedDeskSync(userId)) {
        setHasPendingSync(false);
        return;
      }
      setIsSyncingQueue(true);
      const result = await flushQueuedDeskSync({ userId });
      setIsSyncingQueue(false);
      if (result === 'flushed') {
        setHasPendingSync(false);
        notify('Synced your offline changes.');
      } else if (result === 'auth_error' || result === 'rejected' || result === 'empty') {
        setHasPendingSync(false);
      } else {
        setHasPendingSync(true);
      }
    },
    [notify],
  );

  useEffect(() => {
    if (!user) {
      setHasPendingSync(false);
      setIsSyncingQueue(false);
      return;
    }
    const onOnline = () => {
      void flushUserOfflineQueue(user.id);
    };
    if (typeof navigator === 'undefined' || navigator.onLine) {
      void flushUserOfflineQueue(user.id);
    }
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [user, flushUserOfflineQueue]);

  // Debounced sync of user-initiated changes to the isolated backend store (signed-in only)
  // Queues the latest snapshot locally if offline or unreachable so it replays on reconnect.
  useEffect(() => {
    if (
      !shouldSyncToServer({
        isSignedIn: Boolean(user),
        isHydrated: hydratedRef.current,
        suppressSync: suppressSyncRef.current,
        isPreviewMode: demoMode,
      })
    ) {
      return;
    }
    if (syncTimeoutRef.current !== null) {
      window.clearTimeout(syncTimeoutRef.current);
    }
    const activeUserId = user!.id;
    const payload = {
      activeView,
      timer: {
        mode,
        totalSeconds,
        remainingSeconds: mode === 'flowtime' ? elapsedRef.current : remainingRef.current,
        isRunning,
        cycleCount,
        endTimestampMs: mode !== 'flowtime' && isRunning ? endTimestampRef.current : null,
      },
      desk,
    };

    syncTimeoutRef.current = window.setTimeout(() => {
      if (demoModeRef.current || suppressSyncRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        enqueueDeskSync(activeUserId, clientIdRef.current, payload);
        setHasPendingSync(true);
        return;
      }

      fetch('/api/desk', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Id': clientIdRef.current,
          'X-Requested-With': 'Stilldesk',
        },
        body: JSON.stringify(payload),
      })
        .then((res) => {
          if (res.ok) {
            setHasPendingSync(false);
            return;
          }
          if (res.status >= 500) {
            enqueueDeskSync(activeUserId, clientIdRef.current, payload);
            setHasPendingSync(true);
          }
        })
        .catch(() => {
          enqueueDeskSync(activeUserId, clientIdRef.current, payload);
          setHasPendingSync(true);
        });
    }, 180);

    return () => {
      if (syncTimeoutRef.current !== null) {
        window.clearTimeout(syncTimeoutRef.current);
      }
    };
  }, [user, demoMode, desk, activeView, mode, totalSeconds, isRunning, cycleCount, pausedSyncToken]);

  // Sync 3-theme classes (Light Mist / Warm Paper / Evening Pine) & browser theme-color status bar
  const activeTheme: DeskTheme = resolveActiveTheme(desk.settings);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', activeTheme === 'dark');
    document.documentElement.classList.toggle('theme-paper', activeTheme === 'paper');
    updateThemeColorMeta(activeTheme);
  }, [activeTheme]);

  // Sync Web Audio ambient soundscapes (forced silent in read-only Example Overview)
  useEffect(() => {
    calmAudio.syncAmbient(
      desk.settings.ambientVolumes,
      demoMode ? true : desk.settings.ambientMuted,
      {
        warmth: desk.settings.ambientWarmth,
        drift: desk.settings.ambientDrift,
        fadeMs: desk.settings.ambientFadeMs,
      },
    );
  }, [
    demoMode,
    desk.settings.ambientVolumes,
    desk.settings.ambientMuted,
    desk.settings.ambientWarmth,
    desk.settings.ambientDrift,
    desk.settings.ambientFadeMs,
  ]);

  useEffect(() => {
    return () => {
      calmAudio.stopAllAmbient();
    };
  }, []);

  // Sync document title & dynamic favicon progress ring
  useEffect(() => {
    const progress =
      mode === 'flowtime'
        ? Math.min(1, (elapsedSeconds % 3600) / 3600)
        : calculateProgress(remainingSeconds, totalSeconds);
    const displaySecs = mode === 'flowtime' ? elapsedSeconds : remainingSeconds;
    updateDocumentTitle(isRunning, displaySecs, mode);
    updateDynamicFavicon(progress, mode, isRunning);
  }, [isRunning, remainingSeconds, elapsedSeconds, totalSeconds, mode]);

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

  // Progressive unlocking journey (uncapped XP + centralized registry)
  const journey = useMemo(
    () =>
      computeJourneyProgress(
        desk.sessions,
        Boolean(desk.settings.unlockAllFeatures),
        desk.totalXp,
      ),
    [desk.sessions, desk.settings.unlockAllFeatures, desk.totalXp],
  );
  const rawLevelProgress = useMemo(
    () => computeJourneyProgress(desk.sessions, false, desk.totalXp),
    [desk.sessions, desk.totalXp],
  );

  const tasksUnlocked = isFeatureUnlocked(journey, 'tasks');
  const soundscapeUnlocked = isFeatureUnlocked(journey, 'soundscape');
  const soundDrawerUnlocked = isFeatureUnlocked(journey, 'soundDrawer');
  const zenUnlocked = isFeatureUnlocked(journey, 'zen');
  const scratchpadUnlocked = isFeatureUnlocked(journey, 'scratchpad');
  const miniTimerUnlocked = isFeatureUnlocked(journey, 'miniTimer');
  const flowtimeUnlocked = isFeatureUnlocked(journey, 'flowtime');
  const tagsUnlocked = isFeatureUnlocked(journey, 'tags');
  const notesUnlocked = isFeatureUnlocked(journey, 'notes');
  const insightsUnlocked = isFeatureUnlocked(journey, 'insights');
  const commandPaletteUnlocked = isFeatureUnlocked(journey, 'commandPalette');
  const breathingUnlocked = isFeatureUnlocked(journey, 'breathing');
  const mcpUnlocked = isFeatureUnlocked(journey, 'mcp');
  const paperThemeUnlocked = isItemUnlocked(journey, 'theme:paper');
  const darkThemeUnlocked = isItemUnlocked(journey, 'theme:dark');

  const unlockedViewsList = useMemo<AppView[]>(() => {
    const list: AppView[] = ['focus'];
    if (tasksUnlocked) list.push('tasks');
    if (tagsUnlocked) list.push('tags');
    if (insightsUnlocked) list.push('insights');
    if (notesUnlocked) list.push('notes');
    return list;
  }, [tasksUnlocked, tagsUnlocked, insightsUnlocked, notesUnlocked]);

  const unlockedViewsSet = useMemo(() => new Set<AppView>(unlockedViewsList), [unlockedViewsList]);

  // Gentle guard: if a view is locked again (e.g., toggled back to guided unlocks), return to Focus
  useEffect(() => {
    if (!unlockedViewsSet.has(activeView)) {
      setActiveView('focus');
    }
  }, [unlockedViewsSet, activeView]);

  // Keep 24-hour "New" unlock badges automatically pruned & expiring cleanly
  useEffect(() => {
    if (demoMode) return;
    const pruneNow = () => {
      const now = Date.now();
      setBadgeClockMs(now);
      setDesk((prev) => {
        if (!prev.unlockBadges) return prev;
        const keys = Object.keys(prev.unlockBadges);
        if (keys.length === 0) return prev;
        const pruned = pruneExpiredUnlockBadges(prev.unlockBadges, now);
        return Object.keys(pruned).length === keys.length
          ? prev
          : { ...prev, unlockBadges: pruned };
      });
    };
    pruneNow();
    const id = window.setInterval(pruneNow, 60_000);
    return () => window.clearInterval(id);
  }, [demoMode]);

  const newFeatures = useMemo(
    () => getActiveNewFeaturesSet(desk.unlockBadges, badgeClockMs),
    [desk.unlockBadges, badgeClockMs],
  );

  // Trigger serene Level-Up Celebration ONLY after completing a real pomodoro/flowtime
  useEffect(() => {
    const previous = pendingLevelCheckRef.current;
    if (previous === null) return;
    pendingLevelCheckRef.current = null;
    if (
      !desk.settings.unlockAllFeatures &&
      rawLevelProgress.currentLevel.level > previous
    ) {
      const nowMs = Date.now();
      const unlockedLevel = rawLevelProgress.currentLevel;
      setBadgeClockMs(nowMs);
      setDesk((prev) => ({
        ...prev,
        unlockBadges: recordLevelUnlockBadges(prev.unlockBadges, unlockedLevel, nowMs),
      }));
      if (desk.settings.chimeEnabled && desk.settings.celebrationSoundEnabled !== false) {
        calmAudio.playCelebrationChord(desk.settings.chimeVolume);
      }
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.vibrate === 'function' &&
        (!('userActivation' in navigator) ||
          (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive)
      ) {
        try {
          navigator.vibrate([16, 36, 20]);
        } catch {
          // Ignore unsupported haptic failures
        }
      }
      setJourneyModal({ mode: 'celebration', level: unlockedLevel });
    }
  }, [
    desk.sessions.length,
    desk.settings.unlockAllFeatures,
    desk.settings.chimeEnabled,
    desk.settings.celebrationSoundEnabled,
    desk.settings.chimeVolume,
    rawLevelProgress.currentLevel,
  ]);

  // Handle PWA Home-Screen Shortcuts (?action=focus|tasks|flowtime) once on mount
  const shortcutHandledRef = useRef(false);
  useEffect(() => {
    if (shortcutHandledRef.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (!action) return;
    shortcutHandledRef.current = true;
    if (action === 'tasks') {
      if (isFeatureUnlocked(computeJourneyProgress(desk.sessions, Boolean(desk.settings.unlockAllFeatures), desk.totalXp), 'tasks')) {
        setActiveView('tasks');
      } else {
        setJourneyModal({ mode: 'roadmap' });
        notify('Complete 1 pomodoro to unlock Tasks, or unlock all in Your Journey.');
      }
    } else if (action === 'flowtime') {
      if (isFeatureUnlocked(computeJourneyProgress(desk.sessions, Boolean(desk.settings.unlockAllFeatures), desk.totalXp), 'flowtime')) {
        setMode('flowtime');
        setElapsedSeconds(0);
        setActiveView('focus');
      } else {
        setJourneyModal({ mode: 'roadmap' });
        notify('Flowtime unlocks at Level 6, or unlock all in Your Journey.');
      }
    } else if (action === 'focus') {
      setMode('focus');
      setActiveView('focus');
    }
    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
  }, [desk.sessions, desk.settings.unlockAllFeatures, desk.totalXp, notify]);

  // Keep Floating Mini Timer synchronized on every tick/mode/task change
  useEffect(() => {
    if (!miniTimerRef.current) return;
    miniTimerRef.current.update({
      displaySeconds: mode === 'flowtime' ? elapsedSeconds : remainingSeconds,
      mode,
      isRunning,
      taskTitle: activeTask?.title ?? null,
    });
  }, [mode, elapsedSeconds, remainingSeconds, isRunning, activeTask]);

  useEffect(() => {
    return () => {
      miniTimerRef.current?.close();
      miniTimerRef.current = null;
    };
  }, []);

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
          completedMode === 'focus' ? 'Pomodoro complete' : 'Break finished',
          completedMode === 'focus'
            ? `Time for a gentle ${nextMode === 'longBreak' ? 'long' : 'short'} break.`
            : 'Ready for your next pomodoro when you are.',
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
          taskTitle: activeTask?.title ?? 'Unlinked pomodoro',
          category: activeTask?.category ?? 'General',
          reflection: '',
        };
        pendingLevelCheckRef.current = rawLevelProgress.currentLevel.level;
        setDesk((prev) => {
          const nextSessions = [newSession, ...prev.sessions];
          return {
            ...prev,
            sessions: nextSessions,
            totalXp: Math.max(
              prev.totalXp ?? 0,
              countCompletedFocusPomodoros(nextSessions) * XP_PER_POMODORO,
            ),
            tasks: prev.activeTaskId
              ? prev.tasks.map((t) =>
                  t.id === prev.activeTaskId
                    ? { ...t, completedPomodoros: t.completedPomodoros + 1 }
                    : t,
                )
              : prev.tasks,
          };
        });
        setPendingReflectionSessionId(newSessionId);
        setReflectionDraft('');
        notify(`Logged ${loggedMinutes}m pomodoro.`);
      } else {
        notify('Break complete. Ready for your next pomodoro.');
      }
    }

    clearActiveTimerInterval();
    const nextDuration = getModeDurationSeconds(nextMode, settings);
    setCycleCount(nextCycleCount);
    setMode(nextMode);
    setTotalSeconds(nextDuration);
    setRemainingSeconds(nextDuration);
    setElapsedSeconds(0);
    halfwayFiredRef.current = false;
    lastTickSecondRef.current = null;
    flowStartTimestampRef.current = null;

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

  // Drift-free Date.now() timer loop (supports both countdown and Flowtime count-up)
  useEffect(() => {
    clearActiveTimerInterval();
    if (!isRunning) return;

    if (mode === 'flowtime') {
      if (flowStartTimestampRef.current === null) {
        flowStartTimestampRef.current = Date.now() - elapsedRef.current * 1000;
      }
      const syncFlow = () => {
        if (flowStartTimestampRef.current === null) return;
        const nextElapsed = calculateElapsedFromStart(flowStartTimestampRef.current, Date.now());
        setElapsedSeconds((prev) => (prev === nextElapsed ? prev : nextElapsed));
      };
      syncFlow();
      timerIntervalRef.current = window.setInterval(syncFlow, 250);
      document.addEventListener('visibilitychange', syncFlow);
      window.addEventListener('focus', syncFlow);
      window.addEventListener('pageshow', syncFlow);
      return () => {
        clearActiveTimerInterval();
        document.removeEventListener('visibilitychange', syncFlow);
        window.removeEventListener('focus', syncFlow);
        window.removeEventListener('pageshow', syncFlow);
      };
    }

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
    timerIntervalRef.current = window.setInterval(syncClock, 250);
    document.addEventListener('visibilitychange', syncClock);
    window.addEventListener('focus', syncClock);
    window.addEventListener('pageshow', syncClock);

    return () => {
      clearActiveTimerInterval();
      document.removeEventListener('visibilitychange', syncClock);
      window.removeEventListener('focus', syncClock);
      window.removeEventListener('pageshow', syncClock);
    };
  }, [
    isRunning,
    mode,
    totalSeconds,
    clearActiveTimerInterval,
    desk.settings.tickEnabled,
    desk.settings.halfwayCue,
    desk.settings.chimeEnabled,
    desk.settings.chimeTone,
    desk.settings.chimeVolume,
  ]);

  const handleToggleRun = useCallback(() => {
    if (blockIfPreview()) return;
    if (mode === 'flowtime') {
      if (isRunning) {
        flowStartTimestampRef.current = null;
        setIsRunning(false);
      } else {
        flowStartTimestampRef.current = Date.now() - elapsedRef.current * 1000;
        setIsRunning(true);
      }
      return;
    }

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
  }, [blockIfPreview, mode, isRunning, remainingSeconds, totalSeconds]);

  const handleSelectMode = useCallback(
    (nextMode: TimerMode) => {
      if (blockIfPreview()) return;
      clearActiveTimerInterval();
      halfwayFiredRef.current = false;
      lastTickSecondRef.current = null;
      const transition = resolveModeTransition({
        currentMode: mode,
        targetMode: nextMode,
        isRunning,
        settings: desk.settings,
      });
      endTimestampRef.current = transition.endTimestampMs;
      flowStartTimestampRef.current = transition.flowStartTimestampMs;
      setMode(transition.mode);
      setTotalSeconds(transition.totalSeconds);
      setRemainingSeconds(transition.remainingSeconds);
      setElapsedSeconds(transition.elapsedSeconds);
      setIsRunning(transition.isRunning);
      setPausedSyncToken((n) => n + 1);
    },
    [blockIfPreview, clearActiveTimerInterval, mode, isRunning, desk.settings],
  );

  const handleReset = useCallback(() => {
    if (blockIfPreview()) return;
    clearActiveTimerInterval();
    endTimestampRef.current = null;
    flowStartTimestampRef.current = null;
    setIsRunning(false);
    halfwayFiredRef.current = false;
    lastTickSecondRef.current = null;
    if (mode === 'flowtime') {
      setElapsedSeconds(0);
    } else {
      const secs = getModeDurationSeconds(mode, desk.settings);
      setTotalSeconds(secs);
      setRemainingSeconds(secs);
    }
    setPausedSyncToken((n) => n + 1);
  }, [blockIfPreview, clearActiveTimerInterval, mode, desk.settings]);

  const handleFinishFlowtime = useCallback(() => {
    if (blockIfPreview()) return;
    const secs = elapsedRef.current;
    if (secs < 60) {
      notify('Flow for at least 1 minute to log a session and earn a break.');
      return;
    }
    clearActiveTimerInterval();
    const loggedMinutes = Math.max(1, Math.round(secs / 60));
    const earnedBreakMin = calculateFlowtimeBreakMinutes(secs);
    const earnedBreakSecs = earnedBreakMin * 60;
    const newSessionId = makeId('sess');
    const newSession: FocusSession = {
      id: newSessionId,
      mode: 'flowtime',
      durationMinutes: loggedMinutes,
      completedAt: new Date().toISOString(),
      taskId: activeTask?.id ?? null,
      taskTitle: activeTask?.title ?? 'Unlinked flowtime',
      category: activeTask?.category ?? 'General',
      reflection: '',
    };

    pendingLevelCheckRef.current = rawLevelProgress.currentLevel.level;
    setDesk((prev) => {
      const nextSessions = [newSession, ...prev.sessions];
      return {
        ...prev,
        sessions: nextSessions,
        totalXp: Math.max(
          prev.totalXp ?? 0,
          countCompletedFocusPomodoros(nextSessions) * XP_PER_POMODORO,
        ),
        tasks: prev.activeTaskId
          ? prev.tasks.map((t) =>
              t.id === prev.activeTaskId
                ? { ...t, completedPomodoros: t.completedPomodoros + 1 }
                : t,
            )
          : prev.tasks,
      };
    });

    if (desk.settings.chimeEnabled) {
      calmAudio.playChime(desk.settings.chimeTone, desk.settings.chimeVolume, 'end');
    }

    flowStartTimestampRef.current = null;
    halfwayFiredRef.current = false;
    lastTickSecondRef.current = null;
    setElapsedSeconds(0);
    setCycleCount((c) => c + 1);
    setMode('shortBreak');
    setTotalSeconds(earnedBreakSecs);
    setRemainingSeconds(earnedBreakSecs);
    if (desk.settings.autoStartBreaks) {
      endTimestampRef.current = Date.now() + earnedBreakSecs * 1000;
      setIsRunning(true);
    } else {
      endTimestampRef.current = null;
      setIsRunning(false);
    }
    notify(`Logged ${loggedMinutes}m flowtime · earned a ${earnedBreakMin}m break.`);
  }, [blockIfPreview, clearActiveTimerInterval, activeTask, desk.settings, notify, rawLevelProgress.currentLevel.level]);

  const handleToggleMiniTimer = useCallback(async () => {
    if (blockIfPreview()) return;
    if (miniTimerRef.current) {
      miniTimerRef.current.close();
      miniTimerRef.current = null;
      setMiniTimerOpen(false);
      return;
    }
    if (!isDocumentPipSupported()) {
      notify('Floating mini timer requires a desktop Chromium browser (Chrome or Edge).');
      return;
    }
    try {
      const handle = await openFloatingMiniTimer(
        {
          displaySeconds: mode === 'flowtime' ? elapsedRef.current : remainingRef.current,
          mode,
          isRunning,
          taskTitle: activeTask?.title ?? null,
        },
        {
          onToggleRun: () => {
            // Delegate cleanly via DOM click on primary button or direct state toggle
            const toggleEvent = new CustomEvent('stilldesk:toggle-run');
            window.dispatchEvent(toggleEvent);
          },
          onReset: () => {
            window.dispatchEvent(new CustomEvent('stilldesk:reset-timer'));
          },
          onClose: () => {
            miniTimerRef.current = null;
            setMiniTimerOpen(false);
          },
        },
      );
      if (handle) {
        miniTimerRef.current = handle;
        setMiniTimerOpen(true);
      }
    } catch {
      notify('Could not open floating mini timer.');
    }
  }, [blockIfPreview, mode, isRunning, activeTask, notify]);

  // Listen to mini timer control events so PiP always calls fresh state handlers
  useEffect(() => {
    const onToggle = () => handleToggleRun();
    const onReset = () => handleReset();
    window.addEventListener('stilldesk:toggle-run', onToggle);
    window.addEventListener('stilldesk:reset-timer', onReset);
    return () => {
      window.removeEventListener('stilldesk:toggle-run', onToggle);
      window.removeEventListener('stilldesk:reset-timer', onReset);
    };
  }, [handleToggleRun, handleReset]);

  const handleCycleTheme = useCallback(() => {
    if (blockIfPreview()) return;
    const unlockedThemes: DeskTheme[] = ['light'];
    if (paperThemeUnlocked) unlockedThemes.push('paper');
    if (darkThemeUnlocked) unlockedThemes.push('dark');
    if (unlockedThemes.length <= 1) {
      notify('Warm Paper unlocks at Level 5, and Evening Pine at Level 11.');
      return;
    }
    const current = resolveActiveTheme(desk.settings);
    const currentIndex = unlockedThemes.indexOf(current);
    const next = unlockedThemes[(currentIndex + 1) % unlockedThemes.length];
    setDesk((prev) => ({
      ...prev,
      settings: { ...prev.settings, theme: next, darkMode: next === 'dark' },
    }));
  }, [blockIfPreview, desk.settings, paperThemeUnlocked, darkThemeUnlocked, notify]);

  const handleSkip = useCallback(() => {
    if (blockIfPreview()) return;
    clearActiveTimerInterval();
    endTimestampRef.current = null;
    flowStartTimestampRef.current = null;
    completeSessionRef.current(mode, true);
  }, [blockIfPreview, clearActiveTimerInterval, mode]);

  const handleAdjustSeconds = useCallback(
    (delta: number) => {
      if (blockIfPreview()) return;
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
    [blockIfPreview, isRunning],
  );

  const handleUpdateSettings = useCallback(
    (partial: Partial<DeskSettings>) => {
      if (blockIfPreview()) return;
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
    [blockIfPreview, isRunning, mode],
  );

  const handleChangeAmbientVolume = useCallback(
    (id: AmbientChannelId, volume: number) => {
      if (blockIfPreview()) return;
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
    [blockIfPreview],
  );

  const handleResetAmbient = useCallback(() => {
    if (blockIfPreview()) return;
    setDesk((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ambientVolumes: createZeroAmbientVolumes(),
      },
    }));
  }, [blockIfPreview]);

  const handlePreviewChime = useCallback(
    (tone: ChimeTone) => {
      if (blockIfPreview()) return;
      calmAudio.playChime(tone, desk.settings.chimeVolume, 'end');
    },
    [blockIfPreview, desk.settings.chimeVolume],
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
      if (blockIfPreview()) return;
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
    [blockIfPreview],
  );

  const handleUpdateTask = useCallback((id: string, partial: Partial<Task>) => {
    if (blockIfPreview()) return;
    setDesk((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, ...partial } : t)),
    }));
  }, [blockIfPreview]);

  const handleToggleTaskComplete = useCallback((id: string) => {
    if (blockIfPreview()) return;
    setDesk((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === id ? { ...t, completed: !t.completed } : t,
      ),
    }));
  }, [blockIfPreview]);

  const handleIncrementPomodoro = useCallback(
    (id: string) => {
      if (blockIfPreview()) return;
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
      pendingLevelCheckRef.current = rawLevelProgress.currentLevel.level;
      setDesk((prev) => {
        const nextSessions = [newSession, ...prev.sessions];
        return {
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === id
              ? { ...t, completedPomodoros: t.completedPomodoros + 1 }
              : t,
          ),
          sessions: nextSessions,
          totalXp: Math.max(
            prev.totalXp ?? 0,
            countCompletedFocusPomodoros(nextSessions) * XP_PER_POMODORO,
          ),
        };
      });
      notify(`Logged 1 pomodoro for "${target.title}".`);
    },
    [blockIfPreview, desk.tasks, desk.settings.focusMinutes, notify, rawLevelProgress.currentLevel.level],
  );

  const handleDeleteTask = useCallback((id: string) => {
    if (blockIfPreview()) return;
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
  }, [blockIfPreview]);

  const handleMoveTask = useCallback((id: string, direction: 'up' | 'down') => {
    if (blockIfPreview()) return;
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
  }, [blockIfPreview]);

  const handleClearCompletedTasks = useCallback(() => {
    if (blockIfPreview()) return;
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
  }, [blockIfPreview, notify]);

  const handleAddSubtask = useCallback((taskId: string, title: string) => {
    if (blockIfPreview()) return;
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
  }, [blockIfPreview]);

  const handleToggleSubtask = useCallback((taskId: string, subtaskId: string) => {
    if (blockIfPreview()) return;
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
  }, [blockIfPreview]);

  const handleDeleteSubtask = useCallback((taskId: string, subtaskId: string) => {
    if (blockIfPreview()) return;
    setDesk((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? { ...t, subtasks: t.subtasks.filter((s) => s.id !== subtaskId) }
          : t,
      ),
    }));
  }, [blockIfPreview]);

  // Scratchpad handlers
  const handleAddScratch = useCallback((text: string) => {
    if (blockIfPreview()) return;
    setDesk((prev) => ({
      ...prev,
      scratchpad: [
        { id: makeId('scr'), text, createdAt: new Date().toISOString() },
        ...prev.scratchpad,
      ],
    }));
  }, [blockIfPreview]);

  const handlePromoteScratch = useCallback(
    (id: string) => {
      if (blockIfPreview()) return;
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
    [blockIfPreview, desk.scratchpad, notify],
  );

  const handleDeleteScratch = useCallback((id: string) => {
    if (blockIfPreview()) return;
    setDesk((prev) => ({
      ...prev,
      scratchpad: prev.scratchpad.filter((s) => s.id !== id),
    }));
  }, [blockIfPreview]);

  // Notes handlers
  const handleCreateNote = useCallback(
    (template?: { title: string; content: string; category: TaskCategory | 'Journal' }) => {
      if (blockIfPreview()) return '';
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
    [blockIfPreview],
  );

  const handleUpdateNote = useCallback((id: string, partial: Partial<StudyNote>) => {
    if (blockIfPreview()) return;
    setDesk((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === id ? { ...n, ...partial, updatedAt: new Date().toISOString() } : n,
      ),
    }));
  }, [blockIfPreview]);

  const handleDeleteNote = useCallback((id: string) => {
    if (blockIfPreview()) return;
    setDesk((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== id),
    }));
  }, [blockIfPreview]);

  // Tag CRUD handlers
  const handleAddTag = useCallback((name: string, color: TagColorId) => {
    if (blockIfPreview()) return;
    const newTag: DeskTag = {
      id: makeId('tag'),
      name,
      color,
      createdAt: new Date().toISOString(),
    };
    setDesk((prev) => ({ ...prev, tags: [...(prev.tags ?? []), newTag] }));
  }, [blockIfPreview]);

  const handleUpdateTag = useCallback(
    (id: string, partial: Partial<Pick<DeskTag, 'name' | 'color'>>) => {
      if (blockIfPreview()) return;
      setDesk((prev) => ({
        ...prev,
        tags: (prev.tags ?? []).map((t) => (t.id === id ? { ...t, ...partial } : t)),
      }));
    },
    [blockIfPreview],
  );

  const handleDeleteTag = useCallback((id: string) => {
    if (blockIfPreview()) return;
    setDesk((prev) => ({
      ...prev,
      tags: (prev.tags ?? []).filter((t) => t.id !== id),
      tasks: prev.tasks.map((t) =>
        t.tagIds?.includes(id)
          ? { ...t, tagIds: t.tagIds.filter((tid) => tid !== id) }
          : t,
      ),
      notes: prev.notes.map((n) =>
        n.tagIds?.includes(id)
          ? { ...n, tagIds: n.tagIds.filter((tid) => tid !== id) }
          : n,
      ),
    }));
  }, [blockIfPreview]);

  // Task ↔ Note link jump/create
  const handleOpenOrCreateLinkedNote = useCallback(
    (task: Task) => {
      const existing = desk.notes.find((n) => n.linkedTaskId === task.id);
      if (existing) {
        setSelectedNoteId(existing.id);
        setActiveView('notes');
        return;
      }
      if (blockIfPreview()) return;
      const id = makeId('note');
      const now = new Date().toISOString();
      const note: StudyNote = {
        id,
        title: task.title,
        content: '',
        category: task.category,
        pinned: false,
        linkedTaskId: task.id,
        tagIds: task.tagIds ? [...task.tagIds] : [],
        createdAt: now,
        updatedAt: now,
      };
      setDesk((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
      setSelectedNoteId(id);
      setActiveView('notes');
      notify(`Created linked note for "${task.title}".`);
    },
    [blockIfPreview, desk.notes, notify],
  );

  // Manual session log & delete
  const handleLogManualSession = useCallback(
    (entry: {
      taskTitle: string;
      durationMinutes: number;
      category: TaskCategory | 'General';
      reflection: string;
    }) => {
      if (blockIfPreview()) return;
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
      setDesk((prev) => {
        const nextSessions = [session, ...prev.sessions];
        return {
          ...prev,
          sessions: nextSessions,
          totalXp: Math.max(
            prev.totalXp ?? 0,
            countCompletedFocusPomodoros(nextSessions) * XP_PER_POMODORO,
          ),
        };
      });
      notify('Pomodoro added to your log.');
    },
    [blockIfPreview, notify],
  );

  const handleDeleteSession = useCallback((id: string) => {
    if (blockIfPreview()) return;
    setDesk((prev) => ({
      ...prev,
      sessions: prev.sessions.filter((s) => s.id !== id),
    }));
  }, [blockIfPreview]);

  const handleSaveReflection = (e: React.FormEvent) => {
    e.preventDefault();
    if (blockIfPreview()) return;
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
    if (blockIfPreview()) return;
    triggerDownload(
      `stilldesk-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(desk, null, 2),
      'application/json',
    );
    notify('Backup exported.');
  };

  const handleExportCsv = () => {
    if (blockIfPreview()) return;
    triggerDownload(
      `stilldesk-sessions-${new Date().toISOString().slice(0, 10)}.csv`,
      buildSessionsCsv(desk.sessions),
      'text/csv;charset=utf-8',
    );
    notify('Session log exported as CSV.');
  };

  const handleImportJson = (raw: string): boolean => {
    if (blockIfPreview()) return false;
    const parsed = parseImportedDeskJson(raw);
    if (!parsed) return false;
    setDesk(parsed);
    const secs = getModeDurationSeconds(mode, parsed.settings);
    setTotalSeconds(secs);
    setRemainingSeconds(secs);
    return true;
  };

  // Account & Start Fresh handlers
  const handleStartFresh = useCallback(() => {
    if (blockIfPreview()) return;
    clearActiveTimerInterval();
    endTimestampRef.current = null;
    flowStartTimestampRef.current = null;
    setIsRunning(false);
    setCycleCount(0);
    setElapsedSeconds(0);
    setDesk((prev) => createEmptyDeskData(prev.settings));
    setMode('focus');
    const secs = getModeDurationSeconds('focus', desk.settings);
    setTotalSeconds(secs);
    setRemainingSeconds(secs);
    notify('Started fresh with a clean desk.');
  }, [blockIfPreview, clearActiveTimerInterval, desk.settings, notify]);

  const handleClearAllData = useCallback(() => {
    if (blockIfPreview()) return;
    setDesk((prev) => createEmptyDeskData(prev.settings));
    handleReset();
  }, [blockIfPreview, handleReset]);

  const handleAuthSuccess = useCallback(
    (payload: {
      user: PublicUser;
      snapshot: ServerDeskSnapshot;
      mcpToken?: string;
      isNewSignup: boolean;
    }) => {
      if (syncTimeoutRef.current !== null) {
        window.clearTimeout(syncTimeoutRef.current);
        syncTimeoutRef.current = null;
      }
      // Completely clear any leftover Guest Mode storage, caches, and transient UI state on login/signup
      clearActiveTimerInterval();
      endTimestampRef.current = null;
      flowStartTimestampRef.current = null;
      clearStoredDeskData([WELCOME_CHOICE_KEY]);
      void clearPrivateClientCaches();
      setLastAgentAction(null);
      setMcpRecentActive(false);
      setRevealedMcpToken(null);
      setSelectedNoteId(null);
      setPendingReflectionSessionId(null);
      setReflectionDraft('');
      setJourneyModal(null);
      setBreathingOpen(false);
      setZenOpen(false);
      setSoundDrawerOpen(false);
      setPaletteOpen(false);
      setHasPendingSync(false);
      setIsSyncingQueue(false);
      savedRealStateRef.current = null;
      setPreviewReturnInfo(null);
      demoModeRef.current = false;
      setDemoMode(false);
      setAuthDefaultImportGuest(false);
      setWelcomeDismissed(true);
      saveWelcomeChoice('auth');
      setAuthChecked(true);
      setUser(payload.user);
      setAuthModalOpen(false);
      applyServerSnapshot(payload.snapshot);
      hydratedRef.current = true;
      if (payload.mcpToken) {
        setRevealedMcpToken(payload.mcpToken);
      }
      if (payload.isNewSignup) {
        setSettingsTab('mcp');
        setSettingsOpen(true);
        notify(`Welcome, ${payload.user.displayName}! Your personal MCP token is ready.`);
      } else {
        setSettingsOpen(false);
        notify(`Signed in as ${payload.user.displayName}.`);
      }
    },
    [applyServerSnapshot, clearActiveTimerInterval, notify],
  );

  const handleLogout = useCallback(async () => {
    if (syncTimeoutRef.current !== null) {
      window.clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = null;
    }
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'X-Requested-With': 'Stilldesk' },
      });
    } catch {
      // Proceed locally even if offline
    }
    suppressSyncRef.current = true;
    clearActiveTimerInterval();
    endTimestampRef.current = null;
    flowStartTimestampRef.current = null;
    clearStoredDeskData([WELCOME_CHOICE_KEY]);
    await clearPrivateClientCaches();

    const freshDesk = createEmptyDeskData();
    const freshSeconds = getModeDurationSeconds('focus', freshDesk.settings);
    savedRealStateRef.current = null;
    setPreviewReturnInfo(null);
    demoModeRef.current = false;
    setUser(null);
    setDemoMode(false);
    setAuthDefaultImportGuest(false);
    setDesk(freshDesk);
    setActiveView('focus');
    setMode('focus');
    setTotalSeconds(freshSeconds);
    setRemainingSeconds(freshSeconds);
    setElapsedSeconds(0);
    setIsRunning(false);
    setCycleCount(0);
    setRevealedMcpToken(null);
    setLastAgentAction(null);
    setMcpRecentActive(false);
    setSelectedNoteId(null);
    setPendingReflectionSessionId(null);
    setReflectionDraft('');
    setJourneyModal(null);
    setBreathingOpen(false);
    setZenOpen(false);
    setSoundDrawerOpen(false);
    setPaletteOpen(false);
    setHasPendingSync(false);
    setIsSyncingQueue(false);
    setSettingsOpen(false);
    hydratedRef.current = false;
    window.setTimeout(() => {
      suppressSyncRef.current = false;
    }, 350);
    notify('Signed out. Back in Guest Mode.');
  }, [clearActiveTimerInterval, notify]);

  const handleEnterDemo = useCallback(() => {
    if (syncTimeoutRef.current !== null) {
      window.clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = null;
    }

    const alreadyInPreview = demoModeRef.current;
    const realHasProgress = Boolean(user) || hasDeskProgress(desk);

    if (!alreadyInPreview) {
      const realLevel = computeJourneyProgress(
        desk.sessions,
        false,
        desk.totalXp,
      ).currentLevel.level;
      savedRealStateRef.current = {
        desk: cloneDeskSnapshot(desk),
        activeView,
        mode,
        totalSeconds,
        remainingSeconds: remainingRef.current,
        elapsedSeconds: elapsedRef.current,
        cycleCount,
        isRunning,
        endTimestampMs: mode !== 'flowtime' && isRunning ? endTimestampRef.current : null,
        flowStartTimestampMs: mode === 'flowtime' && isRunning ? flowStartTimestampRef.current : null,
        realLevel,
        hasRealProgress: realHasProgress,
      };
      setPreviewReturnInfo({ level: realLevel, hasRealProgress: realHasProgress });
    }

    if (!user && !realHasProgress && !alreadyInPreview) {
      saveWelcomeChoice('demo');
    }
    setWelcomeDismissed(true);
    clearActiveTimerInterval();
    calmAudio.stopAllAmbient();
    endTimestampRef.current = null;
    flowStartTimestampRef.current = null;
    const currentTheme = activeTheme;
    const demoDesk = createSeedData();
    demoDesk.settings.theme = currentTheme;
    demoDesk.settings.darkMode = currentTheme === 'dark';
    demoDesk.settings.ambientMuted = true;
    const focusSecs = getModeDurationSeconds('focus', demoDesk.settings);
    demoModeRef.current = true;
    setDemoMode(true);
    setDesk(demoDesk);
    setActiveView('focus');
    setMode('focus');
    setTotalSeconds(focusSecs);
    setRemainingSeconds(focusSecs);
    setElapsedSeconds(0);
    setIsRunning(false);
    setCycleCount(2);
    setSelectedNoteId(null);
    setPendingReflectionSessionId(null);
    setReflectionDraft('');
    setJourneyModal(null);
    setSettingsOpen(false);
    setPaletteOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0 });
    }
    notify(
      user || realHasProgress
        ? 'Example Overview (read-only) — your progress is safely saved.'
        : 'Example Overview (read-only) — browse unlocked Lv. 12 layouts.',
    );
  }, [
    activeTheme,
    activeView,
    clearActiveTimerInterval,
    cycleCount,
    desk,
    isRunning,
    mode,
    notify,
    totalSeconds,
    user,
  ]);

  const handleExitDemoToReal = useCallback(async () => {
    if (syncTimeoutRef.current !== null) {
      window.clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = null;
    }
    suppressSyncRef.current = true;
    clearActiveTimerInterval();
    calmAudio.stopAllAmbient();

    const saved = savedRealStateRef.current;
    savedRealStateRef.current = null;
    setPreviewReturnInfo(null);
    setSelectedNoteId(null);
    setPendingReflectionSessionId(null);
    setReflectionDraft('');
    setJourneyModal(null);
    setZenOpen(false);
    setBreathingOpen(false);
    setSoundDrawerOpen(false);
    setSettingsOpen(false);
    setPaletteOpen(false);
    demoModeRef.current = false;
    setDemoMode(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0 });
    }

    if (saved) {
      const now = Date.now();
      const isFlow = saved.mode === 'flowtime';
      setDesk(cloneDeskSnapshot(saved.desk));
      setActiveView(saved.activeView);
      setMode(saved.mode);
      setTotalSeconds(saved.totalSeconds);
      setCycleCount(saved.cycleCount);
      if (isFlow) {
        const liveElapsed =
          saved.isRunning && saved.flowStartTimestampMs !== null
            ? calculateElapsedFromStart(saved.flowStartTimestampMs, now)
            : saved.elapsedSeconds;
        setElapsedSeconds(liveElapsed);
        setRemainingSeconds(0);
        endTimestampRef.current = null;
        flowStartTimestampRef.current =
          saved.isRunning && saved.flowStartTimestampMs !== null
            ? saved.flowStartTimestampMs
            : null;
        setIsRunning(saved.isRunning);
      } else {
        const liveRemaining =
          saved.isRunning && saved.endTimestampMs !== null
            ? calculateRemainingFromEnd(saved.endTimestampMs, now)
            : saved.remainingSeconds;
        const stillRunning = saved.isRunning && liveRemaining > 0;
        setRemainingSeconds(Math.max(0, liveRemaining));
        setElapsedSeconds(0);
        endTimestampRef.current = stillRunning ? saved.endTimestampMs : null;
        flowStartTimestampRef.current = null;
        setIsRunning(stillRunning);
      }
      window.setTimeout(() => {
        suppressSyncRef.current = false;
      }, 350);
      notify(
        user
          ? `Returned to your Lv. ${saved.realLevel} account.`
          : `Returned to your Lv. ${saved.realLevel} desk.`,
      );
      return;
    }

    // Defensive fallback if signed in and stashed snapshot is somehow missing
    if (user) {
      try {
        const res = await fetch('/api/desk');
        if (res.ok) {
          const data = (await res.json()) as { snapshot?: ServerDeskSnapshot };
          if (data.snapshot) {
            applyServerSnapshot(data.snapshot);
            notify('Returned to your account.');
            return;
          }
        }
      } catch {
        // Fall through to safe release
      }
    }
    window.setTimeout(() => {
      suppressSyncRef.current = false;
    }, 350);
  }, [applyServerSnapshot, clearActiveTimerInterval, notify, user]);

  const handleExitDemoToFresh = useCallback(() => {
    if (user || savedRealStateRef.current?.hasRealProgress) {
      void handleExitDemoToReal();
      return;
    }
    savedRealStateRef.current = null;
    setPreviewReturnInfo(null);
    demoModeRef.current = false;
    saveWelcomeChoice('guest');
    setWelcomeDismissed(true);
    clearActiveTimerInterval();
    calmAudio.stopAllAmbient();
    endTimestampRef.current = null;
    flowStartTimestampRef.current = null;
    clearStoredDeskData([WELCOME_CHOICE_KEY, GUEST_BACKUP_DISMISSED_KEY]);
    const preserveTheme = {
      ...DEFAULT_SETTINGS,
      theme: activeTheme,
      darkMode: activeTheme === 'dark',
    };
    const freshDesk = createEmptyDeskData(preserveTheme);
    const focusSecs = getModeDurationSeconds('focus', freshDesk.settings);
    setDemoMode(false);
    setDesk(freshDesk);
    setActiveView('focus');
    setMode('focus');
    setTotalSeconds(focusSecs);
    setRemainingSeconds(focusSecs);
    setElapsedSeconds(0);
    setIsRunning(false);
    setCycleCount(0);
    setSelectedNoteId(null);
    setPendingReflectionSessionId(null);
    setReflectionDraft('');
    setJourneyModal(null);
    setZenOpen(false);
    setBreathingOpen(false);
    setSoundDrawerOpen(false);
    setPaletteOpen(false);
    notify('Left Example Overview. Your desk is clean and ready.');
  }, [activeTheme, clearActiveTimerInterval, handleExitDemoToReal, notify, user]);

  const handleWelcomeStartFresh = useCallback(() => {
    saveWelcomeChoice('guest');
    setWelcomeDismissed(true);
  }, []);

  const handleWelcomeSignIn = useCallback(() => {
    saveWelcomeChoice('auth');
    setWelcomeDismissed(true);
    setAuthDefaultImportGuest(false);
    setAuthMode('login');
    setAuthModalOpen(true);
  }, []);

  const handleWelcomeDismiss = useCallback(() => {
    saveWelcomeChoice('dismissed');
    setWelcomeDismissed(true);
  }, []);

  const handleDismissGuestBackup = useCallback(() => {
    dismissGuestBackupNudge();
    setGuestBackupDismissed(true);
  }, []);

  const handleProtectGuestProgress = useCallback(() => {
    setAuthDefaultImportGuest(true);
    setAuthMode('signup');
    setAuthModalOpen(true);
  }, []);

  const handleRegenerateMcpToken = useCallback(async () => {
    if (blockIfPreview()) return;
    try {
      const res = await fetch('/api/auth/mcp-token/regenerate', {
        method: 'POST',
        headers: { 'X-Requested-With': 'Stilldesk' },
      });
      if (!res.ok) {
        notify('Could not regenerate token. Please sign in again.');
        return;
      }
      const data = (await res.json()) as {
        mcpToken: string;
        mcpTokenHint: string;
        mcpTokenCreatedAt: string;
      };
      setRevealedMcpToken(data.mcpToken);
      setUser((prev) =>
        prev
          ? {
              ...prev,
              mcpTokenHint: data.mcpTokenHint,
              mcpTokenCreatedAt: data.mcpTokenCreatedAt,
            }
          : prev,
      );
      notify('New personal MCP token issued. Old token revoked.');
    } catch {
      notify('Unable to reach server to regenerate token.');
    }
  }, [blockIfPreview, notify]);

  // Global keyboard shortcuts (uses pure guard helper to ignore inputs, contenteditable, Command Palette, repeats, and modifier combos)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const action = resolveGlobalShortcut(
        {
          key: e.key,
          code: e.code,
          metaKey: e.metaKey,
          ctrlKey: e.ctrlKey,
          altKey: e.altKey,
          shiftKey: e.shiftKey,
          repeat: e.repeat,
          target: e.target as HTMLElement | null,
        },
        {
          paletteOpen,
          hasOpenOverlay: Boolean(
            journeyModal || authModalOpen || breathingOpen || settingsOpen || soundDrawerOpen || zenOpen,
          ),
          mode,
          soundscapeUnlocked,
          commandPaletteUnlocked,
          zenUnlocked,
        },
      );

      switch (action.type) {
        case 'togglePalette':
          e.preventDefault();
          e.stopPropagation();
          setPaletteOpen((v) => !v);
          return;
        case 'paletteLocked':
          e.preventDefault();
          e.stopPropagation();
          notify('Command Palette unlocks at Level 10 (or in Demo / Unlock All).');
          return;
        case 'escape':
          if (paletteOpen) setPaletteOpen(false);
          else if (journeyModal) setJourneyModal(null);
          else if (authModalOpen) setAuthModalOpen(false);
          else if (breathingOpen) setBreathingOpen(false);
          else if (settingsOpen) setSettingsOpen(false);
          else if (soundDrawerOpen) setSoundDrawerOpen(false);
          else if (zenOpen) setZenOpen(false);
          return;
        case 'toggleRun':
          e.preventDefault();
          if (blockIfPreview()) return;
          handleToggleRun();
          return;
        case 'reset':
          if (blockIfPreview()) return;
          handleReset();
          return;
        case 'skip':
          if (blockIfPreview()) return;
          handleSkip();
          return;
        case 'selectMode':
          if (blockIfPreview()) return;
          handleSelectMode(action.mode);
          return;
        case 'toggleMute':
          if (blockIfPreview()) return;
          setDesk((prev) => {
            const nextMuted = !prev.settings.ambientMuted;
            notify(nextMuted ? 'Soundscape muted.' : 'Soundscape unmuted.');
            return {
              ...prev,
              settings: { ...prev.settings, ambientMuted: nextMuted },
            };
          });
          return;
        case 'toggleZen':
          setZenOpen((v) => !v);
          return;
        default:
          return;
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [
    paletteOpen,
    journeyModal,
    authModalOpen,
    breathingOpen,
    settingsOpen,
    soundDrawerOpen,
    zenOpen,
    mode,
    soundscapeUnlocked,
    commandPaletteUnlocked,
    zenUnlocked,
    blockIfPreview,
    handleToggleRun,
    handleReset,
    handleSkip,
    handleSelectMode,
    notify,
  ]);

  const goalPct = Math.min(
    100,
    Math.round(
      (todayStats.todaySessions / Math.max(1, desk.settings.dailyGoalPomodoros)) *
        100,
    ),
  );

  const showSecondaryColumn = tasksUnlocked || scratchpadUnlocked;
  const showStreakSummary = insightsUnlocked || desk.sessions.length > 0;
  const activeSoundCount = Object.values(desk.settings.ambientVolumes).filter(
    (v) => v > 0.01,
  ).length;

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--text-primary)] transition-colors duration-200">
      <TopBar
        activeView={activeView}
        unlockedViews={unlockedViewsSet}
        newFeatures={newFeatures}
        onChangeView={setActiveView}
        zenUnlocked={zenUnlocked}
        soundscapeUnlocked={soundDrawerUnlocked}
        soundActiveCount={activeSoundCount}
        soundMuted={desk.settings.ambientMuted}
        onOpenSoundscape={() => setSoundDrawerOpen(true)}
        commandPaletteUnlocked={commandPaletteUnlocked}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        breathingUnlocked={breathingUnlocked}
        mcpUnlocked={mcpUnlocked}
        onEnterZen={() => setZenOpen(true)}
        theme={activeTheme}
        onCycleTheme={handleCycleTheme}
        onOpenBreathing={() => setBreathingOpen(true)}
        onOpenMcp={() => {
          setSettingsTab('mcp');
          setSettingsOpen(true);
        }}
        onOpenJourney={() => setJourneyModal({ mode: 'roadmap' })}
        onOpenPreferences={() => {
          setSettingsTab('timer');
          setSettingsOpen(true);
        }}
        user={user}
        onOpenAuth={() => {
          setAuthDefaultImportGuest(false);
          setAuthMode('login');
          setAuthModalOpen(true);
        }}
        onLogout={handleLogout}
        mcpRecentActive={mcpRecentActive}
        journeyProgress={journey}
        hasNewUnlock={newFeatures.size > 0}
        levelPulseKey={journeyPulseKey}
        demoMode={demoMode}
      />

      {demoMode && (
        <DemoModeBanner
          isSignedIn={Boolean(user)}
          returnLevel={previewReturnInfo?.level ?? null}
          hasSavedDesk={Boolean(previewReturnInfo?.hasRealProgress)}
          onExitToReal={handleExitDemoToReal}
          onStartFresh={handleExitDemoToFresh}
          onSignIn={() => {
            setAuthDefaultImportGuest(false);
            setAuthMode('login');
            setAuthModalOpen(true);
          }}
        />
      )}

      {shouldShowGuestBackupNudge({
        isSignedIn: Boolean(user),
        isDemoMode: demoMode,
        currentLevel: journey.currentLevel.level,
        dismissed: guestBackupDismissed,
      }) && (
        <GuestBackupBanner
          level={journey.currentLevel.level}
          onProtectProgress={handleProtectGuestProgress}
          onDismiss={handleDismissGuestBackup}
        />
      )}

      <main className="mx-auto max-w-[1200px] px-4 py-6 sm:px-8 sm:py-8 pb-28 md:pb-9">
        {/* Active View */}
        {activeView === 'focus' && (
          <div className={showSecondaryColumn ? 'space-y-5' : 'mx-auto max-w-[540px] space-y-5 pt-2 sm:pt-6'}>
            {/* Calm inline streak/goal summary once user has history or Insights unlocked */}
            {showStreakSummary && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 tabular-nums">
                  <span>{streaks.currentStreak}-day streak</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatMinutesAsHours(todayStats.todayMinutes)} today</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {todayStats.todaySessions}/{desk.settings.dailyGoalPomodoros} pomodoros ({goalPct}%)
                  </span>
                </div>
              </div>
            )}

            {/* Layout adapts serenely: pure centered timer at Level 1, 2-column desk once tools unlock */}
            <div className={showSecondaryColumn ? 'grid grid-cols-1 gap-6 lg:grid-cols-12 items-start' : 'space-y-5'}>
              <div className={showSecondaryColumn ? 'lg:col-span-7 space-y-5' : 'space-y-5'}>
                <div
                  id="desk-timer-card"
                  className={`rounded-3xl ${
                    highlightedFeature === 'flowtime' ? 'animate-feature-highlight' : ''
                  }`}
                >
                  <TimerRing
                    mode={mode}
                    remainingSeconds={remainingSeconds}
                    elapsedSeconds={elapsedSeconds}
                    totalSeconds={totalSeconds}
                    isRunning={isRunning}
                    cycleCount={cycleCount}
                    longBreakInterval={desk.settings.longBreakInterval}
                    activeTask={activeTask}
                    tasksUnlocked={tasksUnlocked}
                    flowtimeUnlocked={flowtimeUnlocked}
                    miniTimerUnlocked={miniTimerUnlocked}
                    breathingUnlocked={breathingUnlocked}
                    flowtimeIsNew={newFeatures.has('flowtime')}
                    miniTimerIsNew={newFeatures.has('miniTimer')}
                    miniTimerOpen={miniTimerOpen}
                    demoMode={demoMode}
                    onSelectMode={handleSelectMode}
                    onToggleRun={handleToggleRun}
                    onReset={handleReset}
                    onSkip={handleSkip}
                    onFinishFlowtime={handleFinishFlowtime}
                    onAdjustSeconds={handleAdjustSeconds}
                    onToggleMiniTimer={handleToggleMiniTimer}
                    onOpenBreathing={() => setBreathingOpen(true)}
                    onGoToTasks={() => setActiveView('tasks')}
                  />
                </div>

                {/* Optional calm reflection capture right after a completed pomodoro */}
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
                        Quick reflection from that pomodoro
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

                {/* Inline Soundscape card on desktop once unlocked (mobile uses sleek floating button) */}
                {soundscapeUnlocked && (
                  <div
                    id="desk-soundscape"
                    className={`hidden md:block rounded-3xl ${
                      highlightedFeature === 'soundscape' ? 'animate-feature-highlight' : ''
                    }`}
                  >
                    <AmbientMixer
                      settings={desk.settings}
                      journey={journey}
                      isNew={newFeatures.has('soundscape')}
                      demoMode={demoMode}
                      onChangeAmbientVolume={handleChangeAmbientVolume}
                      onToggleAmbientMute={() =>
                        handleUpdateSettings({ ambientMuted: !desk.settings.ambientMuted })
                      }
                      onResetAmbient={handleResetAmbient}
                      onPreviewChime={handlePreviewChime}
                      onUpdateSettings={handleUpdateSettings}
                    />
                  </div>
                )}
              </div>

              {/* Secondary Right Column: unlocked progressively */}
              {showSecondaryColumn && (
                <div className="lg:col-span-5 space-y-6">
                  {tasksUnlocked && (
                    <InlineTaskList
                      tasks={desk.tasks}
                      activeTaskId={desk.activeTaskId}
                      isNew={newFeatures.has('tasks')}
                      demoMode={demoMode}
                      onSelectActive={(id) => {
                        if (blockIfPreview()) return;
                        setDesk((prev) => ({ ...prev, activeTaskId: id }));
                      }}
                      onToggleComplete={handleToggleTaskComplete}
                      onAddTask={(title, est, cat) => handleAddTask(title, est, cat)}
                      onIncrementPomodoro={handleIncrementPomodoro}
                      onDeleteTask={handleDeleteTask}
                      onClearCompleted={handleClearCompletedTasks}
                      onOpenFullTasks={() => setActiveView('tasks')}
                    />
                  )}

                  {scratchpadUnlocked && (
                    <div
                      id="desk-scratchpad"
                      className={`rounded-3xl ${
                        highlightedFeature === 'scratchpad' ? 'animate-feature-highlight' : ''
                      }`}
                    >
                      <QuickScratchpad
                        items={desk.scratchpad}
                        isNew={newFeatures.has('scratchpad')}
                        demoMode={demoMode}
                        onAdd={handleAddScratch}
                        onPromoteToTask={handlePromoteScratch}
                        onDelete={handleDeleteScratch}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {activeView === 'tasks' && (
          <div className={`rounded-3xl ${highlightedFeature === 'tasks' ? 'animate-feature-highlight' : ''}`}>
            <TasksView
              tasks={desk.tasks}
              activeTaskId={desk.activeTaskId}
              tags={desk.tags ?? []}
              notes={desk.notes}
              tagsUnlocked={tagsUnlocked}
              notesUnlocked={notesUnlocked}
              onOpenOrCreateLinkedNote={handleOpenOrCreateLinkedNote}
              onAddTask={handleAddTask}
              onUpdateTask={handleUpdateTask}
              onDeleteTask={handleDeleteTask}
              onToggleComplete={handleToggleTaskComplete}
              onIncrementPomodoro={handleIncrementPomodoro}
              onMoveTask={handleMoveTask}
              onFocusTask={(id) => {
                if (blockIfPreview()) return;
                setDesk((prev) => ({ ...prev, activeTaskId: id }));
                handleSelectMode('focus');
                setActiveView('focus');
              }}
              onAddSubtask={handleAddSubtask}
              onToggleSubtask={handleToggleSubtask}
              onDeleteSubtask={handleDeleteSubtask}
              onClearCompleted={handleClearCompletedTasks}
            />
          </div>
        )}

        {activeView === 'tags' && (
          <TagsView
            tags={desk.tags ?? []}
            tasks={desk.tasks}
            notes={desk.notes}
            notesUnlocked={notesUnlocked}
            onAddTag={handleAddTag}
            onUpdateTag={handleUpdateTag}
            onDeleteTag={handleDeleteTag}
            onFocusTask={(id) => {
              if (blockIfPreview()) return;
              setDesk((prev) => ({ ...prev, activeTaskId: id }));
              handleSelectMode('focus');
              setActiveView('focus');
            }}
            onOpenNote={(noteId) => {
              setSelectedNoteId(noteId);
              setActiveView('notes');
            }}
          />
        )}

        {activeView === 'insights' && (
          <div className={`rounded-3xl ${highlightedFeature === 'insights' ? 'animate-feature-highlight' : ''}`}>
            <InsightsView
              sessions={desk.sessions}
              focusMinutesSetting={desk.settings.focusMinutes}
              dailyGoalPomodoros={desk.settings.dailyGoalPomodoros}
              onLogManualSession={handleLogManualSession}
              onDeleteSession={handleDeleteSession}
              onExportCsv={handleExportCsv}
            />
          </div>
        )}

        {activeView === 'notes' && (
          <div className={`rounded-3xl ${highlightedFeature === 'notes' ? 'animate-feature-highlight' : ''}`}>
            <NotesView
              notes={desk.notes}
              tasks={desk.tasks}
              tags={desk.tags ?? []}
              tagsUnlocked={tagsUnlocked}
              initialSelectedNoteId={selectedNoteId}
              isSynced={Boolean(user)}
              onFocusTask={(id) => {
                if (blockIfPreview()) return;
                setDesk((prev) => ({ ...prev, activeTaskId: id }));
                handleSelectMode('focus');
                setActiveView('focus');
              }}
              onCreateNote={handleCreateNote}
              onUpdateNote={handleUpdateNote}
              onDeleteNote={handleDeleteNote}
            />
          </div>
        )}
      </main>

      <footer className="mx-auto max-w-[1200px] px-5 pb-24 md:pb-10 pt-2 sm:px-8 text-center text-xs text-[var(--text-muted)]">
        Stilldesk ·{' '}
        {demoMode
          ? user || previewReturnInfo?.hasRealProgress
            ? 'Example Overview (read-only) · your progress is safely saved.'
            : 'Example Overview (read-only) · sample data is not saved.'
          : user
            ? 'Synced privately to your account.'
            : 'Guest Mode · saved in your browser.'}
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

      {/* Mobile-only fixed bottom navigation (hidden cleanly at Level 1) */}
      <MobileBottomNav
        activeView={activeView}
        unlockedViews={unlockedViewsList}
        newFeatures={newFeatures}
        demoMode={demoMode}
        onChangeView={setActiveView}
      />

      {/* Compact single floating Sound button (shown on mobile once Soundscape unlocks) */}
      {soundscapeUnlocked && (
        <SoundscapeDrawer
          open={soundDrawerOpen}
          onOpenChange={setSoundDrawerOpen}
          settings={desk.settings}
          journey={journey}
          demoMode={demoMode}
          onChangeAmbientVolume={handleChangeAmbientVolume}
          onToggleAmbientMute={() =>
            handleUpdateSettings({ ambientMuted: !desk.settings.ambientMuted })
          }
          onResetAmbient={handleResetAmbient}
          onPreviewChime={handlePreviewChime}
          onUpdateSettings={handleUpdateSettings}
        />
      )}

      <OfflineIndicator hasPendingSync={hasPendingSync} isSyncing={isSyncingQueue} />

      {/* Modals & Overlays */}
      {journeyModal && (
        <JourneyModal
          mode={journeyModal.mode}
          progress={journey}
          celebratedLevel={journeyModal.level}
          newFeatures={newFeatures}
          unlockAllOverride={Boolean(desk.settings.unlockAllFeatures)}
          demoMode={demoMode}
          onToggleUnlockAll={(next) => {
            if (blockIfPreview()) return;
            handleUpdateSettings({ unlockAllFeatures: next });
            notify(next ? 'All Stilldesk features unlocked.' : 'Returned to guided unlocks.');
          }}
          onTryLevel={(level) => {
            const wasCelebration = journeyModal.mode === 'celebration';
            setJourneyModal(null);
            if (wasCelebration) {
              setJourneyPulseKey((k) => k + 1);
            }
            const target = level.highlightTarget;
            if (target) {
              if (highlightTimeoutRef.current !== null) {
                window.clearTimeout(highlightTimeoutRef.current);
              }
              setHighlightedFeature(target);
              highlightTimeoutRef.current = window.setTimeout(() => {
                setHighlightedFeature(null);
              }, 2400);
            }
            if (target === 'breathing') {
              setActiveView('focus');
              setBreathingOpen(true);
            } else if (target === 'flowtime') {
              if (!demoMode) {
                handleSelectMode('flowtime');
              }
              setActiveView('focus');
              window.requestAnimationFrame(() => {
                document.getElementById('desk-timer-card')?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'center',
                });
              });
            } else if (target === 'soundscape') {
              setActiveView('focus');
              if (window.innerWidth < 768) {
                setSoundDrawerOpen(true);
              } else {
                window.requestAnimationFrame(() => {
                  document.getElementById('desk-soundscape')?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'center',
                  });
                });
              }
            } else if (target === 'scratchpad') {
              setActiveView('focus');
              window.requestAnimationFrame(() => {
                const el = document.getElementById('desk-scratchpad');
                el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                document.getElementById('scratchpad-input')?.focus();
              });
            } else if (level.targetView) {
              setActiveView(level.targetView);
            }
          }}
          onLoadExamples={() => {
            handleEnterDemo();
          }}
          onExitPreview={() => {
            if (user || previewReturnInfo?.hasRealProgress) {
              void handleExitDemoToReal();
            } else {
              setJourneyModal(null);
            }
          }}
          onClose={() => {
            const wasCelebration = journeyModal.mode === 'celebration';
            setJourneyModal(null);
            if (wasCelebration) {
              setJourneyPulseKey((k) => k + 1);
            }
          }}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          initialTab={settingsTab}
          settings={desk.settings}
          journey={journey}
          demoMode={demoMode}
          user={user}
          revealedMcpToken={revealedMcpToken}
          lastAgentAction={lastAgentAction}
          onUpdateSettings={handleUpdateSettings}
          onPreviewChime={handlePreviewChime}
          onOpenAuth={() => {
            setAuthMode('login');
            setAuthModalOpen(true);
          }}
          onRegenerateMcpToken={handleRegenerateMcpToken}
          onStartFresh={handleStartFresh}
          onExportJson={handleExportJson}
          onExportCsv={handleExportCsv}
          onImportJson={handleImportJson}
          onResetDemoData={() => {
            setSettingsOpen(false);
            handleEnterDemo();
          }}
          onClearAllData={handleClearAllData}
          onOpenJourney={() => setJourneyModal({ mode: 'roadmap' })}
          onClose={() => setSettingsOpen(false)}
          onNotify={notify}
        />
      )}

      {authModalOpen && (
        <AuthModal
          initialMode={authMode}
          guestDesk={demoMode ? createEmptyDeskData() : desk}
          defaultImportGuest={!demoMode && authDefaultImportGuest}
          onSuccess={handleAuthSuccess}
          onClose={() => {
            setAuthModalOpen(false);
            setAuthDefaultImportGuest(false);
          }}
        />
      )}

      {authChecked &&
        !user &&
        !demoMode &&
        !welcomeDismissed &&
        !authModalOpen &&
        !hasDeskProgress(desk) && (
          <WelcomePromptCard
            onStartFresh={handleWelcomeStartFresh}
            onSignIn={handleWelcomeSignIn}
            onTryDemo={handleEnterDemo}
            onDismiss={handleWelcomeDismiss}
          />
        )}

      {breathingOpen && (
        <BreathingPacer onClose={() => setBreathingOpen(false)} />
      )}

      {zenOpen && (
        <ZenOverlay
          mode={mode}
          remainingSeconds={mode === 'flowtime' ? elapsedSeconds : remainingSeconds}
          totalSeconds={totalSeconds}
          isRunning={isRunning}
          backdropId={desk.settings.zenBackdrop}
          activeTask={activeTask}
          ambientMuted={desk.settings.ambientMuted}
          ambientVolumes={desk.settings.ambientVolumes}
          settings={desk.settings}
          journey={journey}
          demoMode={demoMode}
          soundscapeUnlocked={soundscapeUnlocked}
          onToggleRun={handleToggleRun}
          onSkip={handleSkip}
          onToggleMute={() =>
            handleUpdateSettings({ ambientMuted: !desk.settings.ambientMuted })
          }
          onChangeAmbientVolume={handleChangeAmbientVolume}
          onResetAmbient={handleResetAmbient}
          onUpdateSettings={handleUpdateSettings}
          onChangeBackdrop={(id) => handleUpdateSettings({ zenBackdrop: id })}
          onOpenBreathing={() => setBreathingOpen(true)}
          onExit={() => setZenOpen(false)}
        />
      )}

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        isRunning={isRunning}
        mode={mode}
        theme={activeTheme}
        ambientMuted={desk.settings.ambientMuted}
        unlockedViews={unlockedViewsSet}
        flowtimeUnlocked={flowtimeUnlocked}
        zenUnlocked={zenUnlocked}
        soundscapeUnlocked={soundscapeUnlocked}
        breathingUnlocked={breathingUnlocked}
        paperThemeUnlocked={paperThemeUnlocked}
        darkThemeUnlocked={darkThemeUnlocked}
        tasks={desk.tasks}
        activeTaskId={desk.activeTaskId}
        onToggleRun={handleToggleRun}
        onReset={handleReset}
        onSkip={handleSkip}
        onSelectMode={handleSelectMode}
        onChangeView={setActiveView}
        onSelectTask={(taskId) => {
          if (blockIfPreview()) return;
          setDesk((prev) => ({ ...prev, activeTaskId: taskId }));
        }}
        onEnterZen={() => setZenOpen(true)}
        onOpenSoundscape={() => setSoundDrawerOpen(true)}
        onToggleMute={() =>
          handleUpdateSettings({ ambientMuted: !desk.settings.ambientMuted })
        }
        onOpenBreathing={() => setBreathingOpen(true)}
        onSetTheme={(nextTheme) =>
          handleUpdateSettings({
            theme: nextTheme,
            darkMode: nextTheme === 'dark',
          })
        }
        onOpenJourney={() => setJourneyModal({ mode: 'roadmap' })}
        onOpenPreferences={() => {
          setSettingsTab('timer');
          setSettingsOpen(true);
        }}
      />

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
