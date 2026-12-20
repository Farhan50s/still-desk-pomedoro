import { useEffect, useRef, useState } from 'react';
import {
  X,
  BellRing,
  Sun,
  Moon,
  Download,
  Upload,
  RotateCcw,
  Copy,
  Check,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import {
  CHIME_OPTIONS,
  TIMER_PRESETS,
  ZEN_BACKDROPS,
  type ChimeTone,
  type DeskSettings,
  type DeskTheme,
} from '../types/desk';
import type { PublicUser } from '../server/types';
import { requestNotificationPermission } from '../utils/browserEffects';
import {
  getUnlockLevelForItem,
  isItemUnlocked,
  resolveActiveTheme,
  type JourneyProgress,
} from '../utils/journey';
import { clampMinutes } from '../utils/timer';
import { PWAInstallButton } from './PWAInstallButton';
import { RegistryLevelPill } from './DemoUnlockBadge';

export type SettingsTab = 'timer' | 'sound' | 'appearance' | 'mcp' | 'shortcuts' | 'data';

interface McpInfoResponse {
  server: { name: string; version: string };
  endpoint: string;
  authRequired: boolean;
  requiresSignIn?: boolean;
  mcpTokenHint?: string;
  mcpTokenCreatedAt?: string;
  connectedClients: number;
  toolCount: number;
  tools: Array<{ name: string; description: string }>;
  lastAgentAction: { tool: string; summary: string; at: string } | null;
  persistent?: boolean;
}

interface SettingsModalProps {
  initialTab?: SettingsTab;
  settings: DeskSettings;
  journey?: JourneyProgress;
  demoMode?: boolean;
  user: PublicUser | null;
  revealedMcpToken: string | null;
  lastAgentAction?: { tool: string; summary: string; at: string } | null;
  onUpdateSettings: (partial: Partial<DeskSettings>) => void;
  onPreviewChime: (tone: ChimeTone) => void;
  onOpenAuth: () => void;
  onRegenerateMcpToken: () => Promise<void>;
  onStartFresh: () => void;
  onExportJson: () => void;
  onExportCsv: () => void;
  onImportJson: (raw: string) => boolean;
  onResetDemoData: () => void;
  onClearAllData: () => void;
  onOpenJourney?: () => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const SHORTCUTS = [
  { keys: '⌘K / Ctrl+K', label: 'Open quick command palette' },
  { keys: 'Space', label: 'Start or pause timer' },
  { keys: 'R', label: 'Reset current pomodoro' },
  { keys: 'S', label: 'Skip to next phase' },
  { keys: '1 / 2 / 3', label: 'Switch Focus / Short / Long break' },
  { keys: 'M', label: 'Mute or unmute ambient audio' },
  { keys: 'Z', label: 'Toggle Zen Mode' },
  { keys: 'Esc', label: 'Close modal or exit Zen Mode' },
];

export function SettingsModal({
  initialTab = 'timer',
  settings,
  journey,
  demoMode = false,
  user,
  revealedMcpToken,
  lastAgentAction,
  onUpdateSettings,
  onPreviewChime,
  onOpenAuth,
  onRegenerateMcpToken,
  onStartFresh,
  onExportJson,
  onExportCsv,
  onImportJson,
  onResetDemoData,
  onClearAllData,
  onOpenJourney,
  onClose,
  onNotify,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmStartFresh, setConfirmStartFresh] = useState(false);
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [mcpInfo, setMcpInfo] = useState<McpInfoResponse | null>(null);
  const [mcpError, setMcpError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (tab !== 'mcp') return;
    let cancelled = false;
    setMcpError(null);
    fetch('/api/mcp/info')
      .then((res) => {
        if (!res.ok) throw new Error('Unable to reach MCP discovery endpoint.');
        return res.json() as Promise<McpInfoResponse>;
      })
      .then((data) => {
        if (!cancelled) setMcpInfo(data);
      })
      .catch(() => {
        if (!cancelled) setMcpError('MCP server endpoint is not reachable right now.');
      });
    return () => {
      cancelled = true;
    };
  }, [tab, user]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify('Copied to clipboard.');
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onNotify('Select the text and copy manually.');
    }
  };

  const handleToggleNotifications = async () => {
    if (settings.notificationsEnabled) {
      onUpdateSettings({ notificationsEnabled: false });
      return;
    }
    const perm = await requestNotificationPermission();
    if (perm === 'granted') {
      onUpdateSettings({ notificationsEnabled: true });
      onNotify('Notifications enabled for pomodoro completions.');
    } else if (perm === 'unsupported') {
      onNotify('Notifications are not supported in this browser.');
    } else {
      onNotify('Notification permission was declined.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (demoMode) {
      e.target.value = '';
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportJson(String(reader.result ?? ''));
      onNotify(ok ? 'Study desk backup restored.' : 'That file is not a valid Stilldesk backup.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleRegenerateClick = async () => {
    setRegenerating(true);
    try {
      await onRegenerateMcpToken();
      setConfirmRegen(false);
    } finally {
      setRegenerating(false);
    }
  };

  const fallbackOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const endpointUrl = mcpInfo?.endpoint ?? `${fallbackOrigin}/mcp`;
  const tokenPlaceholder = revealedMcpToken ?? 'YOUR_PERSONAL_MCP_TOKEN';
  const mcpConfigJson = `{\n  "mcpServers": {\n    "stilldesk": {\n      "url": "${endpointUrl}",\n      "headers": {\n        "Authorization": "Bearer ${tokenPlaceholder}"\n      }\n    }\n  }\n}`;
  const curlSnippet = `curl -X POST "${endpointUrl}" \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer ${tokenPlaceholder}" \\\n  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_desk_state","arguments":{}}}'`;

  const recentAction = lastAgentAction ?? mcpInfo?.lastAgentAction ?? null;
  const activeHint = user?.mcpTokenHint ?? mcpInfo?.mcpTokenHint ?? 'sd_mcp_••••';
  const activeTheme: DeskTheme = resolveActiveTheme(settings);
  const unlocked = (id: string) => (journey ? isItemUnlocked(journey, id) : true);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Desk preferences"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up flex max-h-[90vh] sm:max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-xl pb-safe sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-5">
          <div>
            <h2
              className="text-2xl font-medium tracking-[-0.02em] text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Preferences
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Tailor durations, gentle cues, AI agent access, and appearance.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preferences"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Section tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border)] bg-[var(--surface-subtle)]/50 px-4 py-2">
          {(
            [
              ['timer', 'Timer'],
              ['sound', 'Sound & Alerts'],
              ['appearance', 'Appearance'],
              ['mcp', 'AI & MCP'],
              ['shortcuts', 'Shortcuts'],
              ['data', 'Data'],
            ] as Array<[SettingsTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === id
                  ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {tab === 'timer' && (
            <>
              <div>
                <div className="mb-2.5 text-xs font-semibold text-[var(--text-primary)]">
                  Cadence presets
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {TIMER_PRESETS.map((preset) => {
                    const active =
                      settings.focusMinutes === preset.focusMinutes &&
                      settings.shortBreakMinutes === preset.shortBreakMinutes &&
                      settings.longBreakMinutes === preset.longBreakMinutes;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            focusMinutes: preset.focusMinutes,
                            shortBreakMinutes: preset.shortBreakMinutes,
                            longBreakMinutes: preset.longBreakMinutes,
                            longBreakInterval: preset.longBreakInterval,
                          })
                        }
                        className={`rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[var(--accent-focus)] bg-[var(--accent-focus-soft)]'
                            : 'border-[var(--border)] hover:bg-[var(--surface-subtle)]'
                        }`}
                      >
                        <div className="text-sm font-medium text-[var(--text-primary)]">
                          {preset.label}
                        </div>
                        <div className="mt-0.5 text-xs text-[var(--text-secondary)] tabular-nums">
                          {preset.focusMinutes} / {preset.shortBreakMinutes} /{' '}
                          {preset.longBreakMinutes} min
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Focus (min)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={settings.focusMinutes}
                    onChange={(e) =>
                      onUpdateSettings({
                        focusMinutes: clampMinutes(Number(e.target.value), 1, 120),
                      })
                    }
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] tabular-nums"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Short break (min)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={settings.shortBreakMinutes}
                    onChange={(e) =>
                      onUpdateSettings({
                        shortBreakMinutes: clampMinutes(Number(e.target.value), 1, 60),
                      })
                    }
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] tabular-nums"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Long break (min)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={settings.longBreakMinutes}
                    onChange={(e) =>
                      onUpdateSettings({
                        longBreakMinutes: clampMinutes(Number(e.target.value), 1, 90),
                      })
                    }
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] tabular-nums"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Long break every
                  </span>
                  <input
                    type="number"
                    min={2}
                    max={8}
                    value={settings.longBreakInterval}
                    onChange={(e) =>
                      onUpdateSettings({
                        longBreakInterval: clampMinutes(Number(e.target.value), 2, 8),
                      })
                    }
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] tabular-nums"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Daily goal (pomodoros)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={settings.dailyGoalPomodoros}
                    onChange={(e) =>
                      onUpdateSettings({
                        dailyGoalPomodoros: clampMinutes(Number(e.target.value), 1, 20),
                      })
                    }
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] tabular-nums"
                  />
                </label>
              </div>

              <div className="space-y-3 border-t border-[var(--border)] pt-5">
                <ToggleRow
                  label="Auto-start breaks"
                  description="Flow gently into rest when a pomodoro finishes"
                  checked={settings.autoStartBreaks}
                  onChange={(v) => onUpdateSettings({ autoStartBreaks: v })}
                />
                <ToggleRow
                  label="Auto-start next pomodoro"
                  description="Begin the next pomodoro automatically after breaks"
                  checked={settings.autoStartFocus}
                  onChange={(v) => onUpdateSettings({ autoStartFocus: v })}
                />
              </div>

              <div className="space-y-3 border-t border-[var(--border)] pt-5">
                <ToggleRow
                  label="Show all features (skip guided unlocks)"
                  description="Keep every tool visible right away instead of unlocking level by level"
                  checked={Boolean(settings.unlockAllFeatures)}
                  onChange={(v) => onUpdateSettings({ unlockAllFeatures: v })}
                />
                {onOpenJourney && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenJourney();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/60 px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
                    <span>Open Journey roadmap</span>
                  </button>
                )}
              </div>
            </>
          )}

          {tab === 'sound' && (
            <div className="space-y-5">
              <ToggleRow
                label="Web Audio chime cues"
                description="Play a calm synthesized tone when a pomodoro completes"
                checked={settings.chimeEnabled}
                onChange={(v) => onUpdateSettings({ chimeEnabled: v })}
              />
              <ToggleRow
                label="Level-up celebration chord"
                description="Play a warm gentle chord when you unlock a new Quiet Journey level"
                checked={settings.celebrationSoundEnabled !== false}
                onChange={(v) => onUpdateSettings({ celebrationSoundEnabled: v })}
              />

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {CHIME_OPTIONS.map((opt) => {
                  const chimeId = `chime:${opt.id}`;
                  const isLocked = !unlocked(chimeId);
                  const reqLvl = getUnlockLevelForItem(chimeId);
                  const selected = settings.chimeTone === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isLocked}
                      title={isLocked ? `Unlocks at Lv. ${reqLvl}` : opt.hint}
                      onClick={() => {
                        if (isLocked) return;
                        onUpdateSettings({ chimeTone: opt.id });
                        onPreviewChime(opt.id);
                      }}
                      className={`flex items-center justify-between gap-2 rounded-2xl border p-3.5 text-left transition-colors ${
                        isLocked
                          ? 'border-[var(--border)]/70 bg-[var(--surface-subtle)]/35 opacity-60 cursor-not-allowed'
                          : selected
                            ? 'border-[var(--accent-focus)] bg-[var(--accent-focus-soft)] cursor-pointer'
                            : 'border-[var(--border)] hover:bg-[var(--surface-subtle)] cursor-pointer'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]">
                          <span>{opt.label}</span>
                          <RegistryLevelPill
                            registryId={chimeId}
                            locked={isLocked}
                            demoMode={demoMode}
                          />
                        </div>
                        <div className="text-xs text-[var(--text-secondary)]">
                          {opt.hint}
                        </div>
                      </div>
                      <BellRing className="h-4 w-4 text-[var(--accent-focus)] shrink-0" />
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="chime-volume" className="font-medium text-[var(--text-primary)]">
                    Chime volume
                  </label>
                  <span className="text-[var(--text-muted)] tabular-nums">
                    {Math.round(settings.chimeVolume * 100)}%
                  </span>
                </div>
                <input
                  id="chime-volume"
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(settings.chimeVolume * 100)}
                  onChange={(e) =>
                    onUpdateSettings({ chimeVolume: Number(e.target.value) / 100 })
                  }
                  className="calm-slider"
                />
              </div>

              <div className="space-y-3 border-t border-[var(--border)] pt-5">
                <ToggleRow
                  label="Halfway soft cue"
                  description="Single delicate harmonic chime at the midpoint of focus"
                  checked={settings.halfwayCue}
                  onChange={(v) => onUpdateSettings({ halfwayCue: v })}
                />
                <ToggleRow
                  label="Gentle tick sound"
                  description="Subtle rhythmic pulse during active pomodoros"
                  checked={settings.tickEnabled}
                  onChange={(v) => onUpdateSettings({ tickEnabled: v })}
                />
                <ToggleRow
                  label="Browser notifications"
                  description="Notify softly when pomodoros finish in background tabs"
                  checked={settings.notificationsEnabled}
                  onChange={handleToggleNotifications}
                />
                <ToggleRow
                  label="Keep screen awake"
                  description="Request Screen Wake Lock during active pomodoros"
                  checked={settings.wakeLockEnabled}
                  onChange={(v) => onUpdateSettings({ wakeLockEnabled: v })}
                />
              </div>
            </div>
          )}

          {tab === 'appearance' && (
            <div className="space-y-6">
              <div>
                <div className="mb-2.5 text-xs font-semibold text-[var(--text-primary)]">
                  Color theme
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {(
                    [
                      {
                        id: 'light' as DeskTheme,
                        label: 'Light Mist',
                        hint: 'Soft daylight sage',
                        Icon: Sun,
                      },
                      {
                        id: 'paper' as DeskTheme,
                        label: 'Warm Paper',
                        hint: 'Quiet cream notebook',
                        Icon: BookOpen,
                      },
                      {
                        id: 'dark' as DeskTheme,
                        label: 'Evening Pine',
                        hint: 'Low-glare twilight',
                        Icon: Moon,
                      },
                    ]
                  ).map(({ id, label, hint, Icon }) => {
                    const themeId = `theme:${id}`;
                    const isLocked = !unlocked(themeId);
                    const reqLvl = getUnlockLevelForItem(themeId);
                    const selected = activeTheme === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={isLocked}
                        title={isLocked ? `Unlocks at Lv. ${reqLvl}` : hint}
                        onClick={() => {
                          if (isLocked) return;
                          onUpdateSettings({
                            theme: id,
                            darkMode: id === 'dark',
                          });
                        }}
                        className={`flex items-center gap-3 rounded-2xl border p-3.5 transition-colors ${
                          isLocked
                            ? 'border-[var(--border)]/70 bg-[var(--surface-subtle)]/35 opacity-60 cursor-not-allowed'
                            : selected
                              ? 'border-[var(--accent-focus)] bg-[var(--accent-focus-soft)] cursor-pointer'
                              : 'border-[var(--border)] hover:bg-[var(--surface-subtle)] cursor-pointer'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0 text-[var(--accent-focus)]" />
                        <div className="text-left min-w-0 flex-1">
                          <div className="inline-flex flex-wrap items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]">
                            <span className="truncate">{label}</span>
                            <RegistryLevelPill
                              registryId={themeId}
                              locked={isLocked}
                              demoMode={demoMode}
                            />
                          </div>
                          <div className="text-xs text-[var(--text-secondary)] truncate">
                            {hint}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-2.5 text-xs font-semibold text-[var(--text-primary)]">
                  Zen Mode backdrop
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {ZEN_BACKDROPS.map((bg) => {
                    const bgId = `backdrop:${bg.id}`;
                    const isLocked = !unlocked(bgId);
                    const reqLvl = getUnlockLevelForItem(bgId);
                    const selected = settings.zenBackdrop === bg.id;
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        disabled={isLocked}
                        title={isLocked ? `Unlocks at Lv. ${reqLvl}` : bg.label}
                        onClick={() => {
                          if (!isLocked) onUpdateSettings({ zenBackdrop: bg.id });
                        }}
                        className={`group overflow-hidden rounded-2xl border text-left transition-colors ${
                          isLocked
                            ? 'border-[var(--border)]/70 opacity-60 cursor-not-allowed'
                            : selected
                              ? 'border-[var(--accent-focus)] ring-1 ring-[var(--accent-focus)] cursor-pointer'
                              : 'border-[var(--border)] cursor-pointer'
                        }`}
                      >
                        <div className="relative h-24 w-full bg-[var(--surface-subtle)] overflow-hidden">
                          {bg.src ? (
                            <img
                              src={bg.src}
                              alt={bg.label}
                              referrerPolicy="no-referrer"
                              className={`h-full w-full object-cover transition-transform duration-300 ${
                                isLocked ? 'grayscale-[35%]' : 'group-hover:scale-105'
                              }`}
                            />
                          ) : (
                            <div
                              className="h-full w-full"
                              style={{
                                background:
                                  'radial-gradient(circle at 30% 30%, var(--accent-focus-soft), var(--canvas))',
                              }}
                            />
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-[var(--text-primary)]">
                          <span className="truncate">{bg.label}</span>
                          <RegistryLevelPill
                            registryId={bgId}
                            locked={isLocked}
                            demoMode={demoMode}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'mcp' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Model Context Protocol (MCP)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Connect an AI agent to your private Stilldesk workspace to control the timer,
                  manage tasks, log pomodoros, save notes, and adjust ambient audio.
                </p>
                {mcpError && (
                  <p className="mt-2 text-xs text-rose-600">{mcpError}</p>
                )}
              </div>

              {!user ? (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/70 p-5 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-focus-soft)] text-[var(--accent-focus)]">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <div className="text-sm font-medium text-[var(--text-primary)]">
                        Sign in to get your personal MCP token
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                        Every account receives its own isolated, revocable Bearer token so friends
                        and AI agents can never view or change someone else&apos;s desk.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAuth();
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent-focus)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-focus-hover)] cursor-pointer dark:text-[#0f1714]"
                  >
                    <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign in to sync &amp; use MCP</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Personal Token Card */}
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                        <ShieldCheck className="h-4 w-4 text-[var(--accent-focus)]" aria-hidden="true" />
                        <span>Personal Bearer token</span>
                      </div>
                      <span
                        className="rounded-lg bg-[var(--surface)] border border-[var(--border)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)]"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        {activeHint}
                      </span>
                    </div>

                    {revealedMcpToken ? (
                      <div className="space-y-2 rounded-xl border border-[var(--accent-focus)]/40 bg-[var(--accent-focus-soft)]/50 p-3">
                        <div className="text-[11px] font-medium text-[var(--text-primary)]">
                          Copy your token now — only a masked hint is stored afterward.
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            readOnly
                            value={revealedMcpToken}
                            aria-label="Your personal MCP Bearer token"
                            className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] text-[var(--text-primary)]"
                            style={{ fontFamily: 'var(--font-mono)' }}
                          />
                          <button
                            type="button"
                            onClick={() => handleCopy('token', revealedMcpToken)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--accent-focus)] px-3 text-xs font-semibold text-white cursor-pointer shrink-0 dark:text-[#0f1714]"
                          >
                            {copiedKey === 'token' ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            <span>{copiedKey === 'token' ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                        For your safety, full tokens are only displayed right after sign-up or
                        regeneration. Lost it? Regenerate a fresh token below (the old one stops
                        working immediately).
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {!confirmRegen ? (
                        <button
                          type="button"
                          disabled={demoMode}
                          onClick={() => setConfirmRegen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Regenerate token</span>
                        </button>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] text-rose-600 dark:text-rose-400">
                            Revoke old token &amp; issue a new one?
                          </span>
                          <button
                            type="button"
                            disabled={regenerating}
                            onClick={handleRegenerateClick}
                            className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-medium text-white disabled:opacity-50 cursor-pointer"
                          >
                            {regenerating ? 'Rotating...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRegen(false)}
                            className="rounded-lg px-2 py-1 text-xs text-[var(--text-secondary)] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Endpoint URL */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--text-primary)]">
                        Streamable HTTP endpoint
                      </span>
                      <span className="text-[var(--text-muted)]">
                        Scoped privately to your account
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={endpointUrl}
                        aria-label="MCP endpoint URL"
                        className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)]"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      />
                      <button
                        type="button"
                        onClick={() => handleCopy('url', endpointUrl)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer shrink-0"
                      >
                        {copiedKey === 'url' ? (
                          <Check className="h-3.5 w-3.5 text-[var(--accent-focus)]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedKey === 'url' ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>

                  {recentAction && (
                    <div className="rounded-2xl bg-[var(--accent-focus-soft)]/70 px-4 py-3 text-xs text-[var(--text-primary)]">
                      <span className="font-medium">Last agent action:</span>{' '}
                      {recentAction.summary}
                      <span className="mx-1.5 text-[var(--text-muted)]" aria-hidden="true">·</span>
                      <span className="text-[var(--text-muted)] tabular-nums">
                        {new Date(recentAction.at).toLocaleTimeString('en-US', {
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  )}

                  {/* Client JSON snippet */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--text-primary)]">
                        MCP client configuration
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy('config', mcpConfigJson)}
                        className="inline-flex items-center gap-1 text-[var(--accent-focus)] hover:opacity-80 cursor-pointer"
                      >
                        {copiedKey === 'config' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedKey === 'config' ? 'Copied' : 'Copy JSON'}</span>
                      </button>
                    </div>
                    <pre
                      className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 text-[11px] leading-relaxed text-[var(--text-primary)]"
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      {mcpConfigJson}
                    </pre>
                  </div>

                  {/* Quick cURL test */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--text-primary)]">
                        Quick JSON-RPC test
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy('curl', curlSnippet)}
                        className="inline-flex items-center gap-1 text-[var(--accent-focus)] hover:opacity-80 cursor-pointer"
                      >
                        {copiedKey === 'curl' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedKey === 'curl' ? 'Copied' : 'Copy command'}</span>
                      </button>
                    </div>
                    <pre
                      className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 text-[11px] leading-relaxed text-[var(--text-primary)]"
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      {curlSnippet}
                    </pre>
                  </div>
                </>
              )}

              {/* Available tools list */}
              <div className="border-t border-[var(--border)] pt-4">
                <div className="mb-2.5 text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                  Available tools ({mcpInfo?.toolCount ?? 15})
                </div>
                <ul className="divide-y divide-[var(--border)]">
                  {(mcpInfo?.tools ?? []).map((tool) => (
                    <li key={tool.name} className="py-2.5">
                      <div
                        className="text-xs font-medium text-[var(--text-primary)]"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        {tool.name}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                        {tool.description}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {tab === 'shortcuts' && (
            <div className="divide-y divide-[var(--border)]">
              {SHORTCUTS.map((s) => (
                <div
                  key={s.keys}
                  className="flex items-center justify-between py-3 text-xs"
                >
                  <span className="text-[var(--text-secondary)]">{s.label}</span>
                  <kbd
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)]"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {s.keys}
                  </kbd>
                </div>
              ))}
            </div>
          )}

          {tab === 'data' && (
            <div className="space-y-5">
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {user
                  ? `Signed in as ${user.displayName}. Your tasks, subtasks, streaks, pomodoros, notes, Brain Dump items, timer state, and preferences are stored privately for your account on the server and cached locally for offline use.`
                  : 'You are in Guest Mode. Your tasks, pomodoros, notes, and preferences stay locally in this browser (localStorage). Sign in anytime to sync across devices and unlock your personal MCP token.'}
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                <PWAInstallButton />
                <button
                  type="button"
                  disabled={demoMode}
                  onClick={onExportJson}
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export backup (JSON)</span>
                </button>
                <button
                  type="button"
                  disabled={demoMode}
                  onClick={onExportCsv}
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export pomodoros (CSV)</span>
                </button>
                <button
                  type="button"
                  disabled={demoMode}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Import backup</span>
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  disabled={demoMode}
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              <div className="border-t border-[var(--border)] pt-5 flex flex-wrap items-center gap-3">
                {!confirmStartFresh ? (
                  <button
                    type="button"
                    disabled={demoMode}
                    data-testid="settings-start-fresh-btn"
                    onClick={() => {
                      setConfirmClear(false);
                      setConfirmStartFresh(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent-focus)]" />
                    <span>Start fresh</span>
                  </button>
                ) : (
                  <div className="inline-flex flex-wrap items-center gap-2" data-testid="settings-start-fresh-confirm">
                    <span className="text-xs text-rose-600 dark:text-rose-400">
                      Reset progress to Lv. 1?
                    </span>
                    <button
                      type="button"
                      data-testid="settings-start-fresh-confirm-btn"
                      onClick={() => {
                        onStartFresh();
                        setConfirmStartFresh(false);
                      }}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      data-testid="settings-start-fresh-cancel-btn"
                      onClick={() => setConfirmStartFresh(false)}
                      className="rounded-lg px-2 py-1.5 text-xs text-[var(--text-secondary)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={demoMode}
                  data-testid="settings-preview-overview-btn"
                  onClick={onResetDemoData}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Preview example overview</span>
                </button>

                {!confirmClear ? (
                  <button
                    type="button"
                    disabled={demoMode}
                    onClick={() => {
                      setConfirmStartFresh(false);
                      setConfirmClear(true);
                    }}
                    className="rounded-xl px-4 py-2 text-xs font-medium text-rose-600 hover:bg-rose-500/10 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Clear all data
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-2">
                    <span className="text-xs text-rose-600">Erase everything?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onClearAllData();
                        setConfirmClear(false);
                        onNotify('Desk cleared.');
                      }}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="rounded-lg px-2 py-1.5 text-xs text-[var(--text-secondary)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
              {demoMode && (
                <p className="text-xs text-[var(--text-muted)]">
                  Data changes are disabled while viewing Example Overview. Return to your desk from the banner above to manage backups or reset progress.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <div className="text-sm font-medium text-[var(--text-primary)]">{label}</div>
        <div className="text-xs text-[var(--text-secondary)]">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
          checked ? 'bg-[var(--accent-focus)]' : 'bg-[var(--border-strong)]'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-150 ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}
