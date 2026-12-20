import { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Minimize2,
  Volume2,
  VolumeX,
  Wind,
  SkipForward,
  Sliders,
  Settings2,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  AMBIENT_CHANNELS,
  ZEN_BACKDROPS,
  normalizeVisibleAmbientChannels,
  type AmbientChannelId,
  type BackdropId,
  type DeskSettings,
  type Task,
  type TimerMode,
} from '../types/desk';
import {
  calculateProgress,
  formatTime,
  getModeLabel,
  getPrimaryActionLabel,
  isBreakMode,
} from '../utils/timer';
import {
  getUnlockLevelForItem,
  isItemUnlocked,
  type JourneyProgress,
} from '../utils/journey';
import { SoundscapeSettingsPanel } from './SoundscapeSettingsPanel';
import { RegistryLevelPill } from './DemoUnlockBadge';

interface ZenOverlayProps {
  mode: TimerMode;
  remainingSeconds: number;
  totalSeconds: number;
  isRunning: boolean;
  backdropId: BackdropId;
  activeTask: Task | null;
  ambientMuted: boolean;
  ambientVolumes: Record<AmbientChannelId, number>;
  settings: DeskSettings;
  journey?: JourneyProgress;
  demoMode?: boolean;
  soundscapeUnlocked?: boolean;
  onToggleRun: () => void;
  onSkip: () => void;
  onToggleMute: () => void;
  onChangeAmbientVolume: (id: AmbientChannelId, volume: number) => void;
  onResetAmbient: () => void;
  onUpdateSettings: (partial: Partial<DeskSettings>) => void;
  onChangeBackdrop: (id: BackdropId) => void;
  onOpenBreathing: () => void;
  onExit: () => void;
}

export function ZenOverlay({
  mode,
  remainingSeconds,
  totalSeconds,
  isRunning,
  backdropId,
  activeTask,
  ambientMuted,
  ambientVolumes,
  settings,
  journey,
  demoMode = false,
  soundscapeUnlocked = true,
  onToggleRun,
  onSkip,
  onToggleMute,
  onChangeAmbientVolume,
  onResetAmbient,
  onUpdateSettings,
  onChangeBackdrop,
  onOpenBreathing,
  onExit,
}: ZenOverlayProps) {
  const [mixerOpen, setMixerOpen] = useState(false);
  const [mixerSettingsOpen, setMixerSettingsOpen] = useState(false);
  const mixerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!mixerOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (mixerRef.current && !mixerRef.current.contains(e.target as Node)) {
        setMixerOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setMixerOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [mixerOpen]);

  const unlocked = (id: string) => (journey ? isItemUnlocked(journey, id) : true);
  const backdrop =
    ZEN_BACKDROPS.find((b) => b.id === backdropId) ?? ZEN_BACKDROPS[0];
  const progress = calculateProgress(remainingSeconds, totalSeconds);
  const hasPhoto = Boolean(backdrop.src);
  const activeChannelCount = Object.entries(ambientVolumes).filter(
    ([id, v]) => v > 0.01 && unlocked(`sound:${id}`),
  ).length;
  const visibleChannels = normalizeVisibleAmbientChannels(settings.visibleAmbientChannels)
    .filter((id) => unlocked(`sound:${id}`))
    .map((id) => AMBIENT_CHANNELS.find((ch) => ch.id === id))
    .filter((ch): ch is (typeof AMBIENT_CHANNELS)[number] => Boolean(ch));

  const size = 320;
  const stroke = 6;
  const radius = (size - stroke * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Zen focus mode"
      className={`fixed inset-0 z-40 flex flex-col justify-between p-6 sm:p-10 transition-colors duration-300 ${
        hasPhoto ? 'bg-[#0e1513] text-white' : 'bg-[var(--canvas)] text-[var(--text-primary)]'
      }`}
    >
      {/* Ambient photography backdrop with measured contrast scrim */}
      {backdrop.src && (
        <>
          <img
            key={backdrop.id}
            src={backdrop.src}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-500"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0d1412]/60 via-[#0d1412]/50 to-[#0d1412]/70"
          />
        </>
      )}

      {/* Top row */}
      <div className="relative z-20 flex items-center justify-between gap-4">
        <span
          className="text-lg font-medium tracking-[-0.02em]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Stilldesk
        </span>

        <div className="flex items-center gap-2">
          {soundscapeUnlocked && (
            <div ref={mixerRef} className="relative">
              <button
                type="button"
                onClick={() => setMixerOpen((v) => !v)}
                aria-label="Open Zen sound mixer"
                aria-expanded={mixerOpen}
                aria-haspopup="dialog"
                data-testid="zen-mixer-toggle"
                className={`relative inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors cursor-pointer ${
                  hasPhoto
                    ? mixerOpen
                      ? 'bg-white/25 text-white backdrop-blur-sm'
                      : 'bg-white/15 text-white hover:bg-white/25 backdrop-blur-sm'
                    : mixerOpen
                      ? 'border border-[var(--accent-focus)]/40 bg-[var(--accent-focus-soft)] text-[var(--accent-focus)]'
                      : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Mixer</span>
                {!ambientMuted && activeChannelCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums ${
                      hasPhoto
                        ? 'bg-white/25 text-white'
                        : 'bg-[var(--accent-focus)]/15 text-[var(--accent-focus)]'
                    }`}
                  >
                    {activeChannelCount}
                  </span>
                )}
              </button>

              {mixerOpen && (
                <div
                  role="dialog"
                  aria-label="Zen ambient sound mixer"
                  data-testid="zen-mixer-panel"
                  className={`absolute right-0 mt-2.5 w-[min(336px,calc(100vw-2.5rem))] max-h-[82vh] overflow-y-auto rounded-2xl border p-4 shadow-2xl ${
                    hasPhoto
                      ? 'border-white/15 bg-[#101815]/90 text-white backdrop-blur-xl'
                      : 'border-[var(--border)] bg-[var(--surface)]/96 text-[var(--text-primary)] backdrop-blur-md'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-current/10">
                    <div>
                      <div className="text-sm font-semibold leading-tight">
                        {mixerSettingsOpen ? 'Sound Settings' : 'Sound Mixer'}
                      </div>
                      <div
                        className={`mt-0.5 text-[11px] tabular-nums ${
                          hasPhoto ? 'text-white/65' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {mixerSettingsOpen
                          ? 'Presets, warmth & visible sounds'
                          : activeChannelCount === 0
                            ? 'Layer calm ambient sounds'
                            : ambientMuted
                              ? `${activeChannelCount} paused (muted)`
                              : `${activeChannelCount} active`}
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {activeChannelCount > 0 && !mixerSettingsOpen && (
                        <button
                          type="button"
                          onClick={onResetAmbient}
                          aria-label="Reset ambient channels"
                          title="Reset all"
                          className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                            hasPhoto
                              ? 'text-white/70 hover:bg-white/12 hover:text-white'
                              : 'text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setMixerSettingsOpen((v) => !v)}
                        aria-label={mixerSettingsOpen ? 'Back to mixer sliders' : 'Soundscape settings'}
                        aria-expanded={mixerSettingsOpen}
                        title="Sound settings"
                        data-testid="zen-soundscape-settings-toggle"
                        className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                          mixerSettingsOpen
                            ? hasPhoto
                              ? 'bg-white/20 text-white'
                              : 'bg-[var(--accent-focus-soft)] text-[var(--accent-focus)]'
                            : hasPhoto
                              ? 'text-white/70 hover:bg-white/12 hover:text-white'
                              : 'text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setMixerOpen(false)}
                        aria-label="Close Zen sound mixer"
                        className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                          hasPhoto
                            ? 'text-white/70 hover:bg-white/12 hover:text-white'
                            : 'text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {mixerSettingsOpen ? (
                    <div className="mt-3">
                      <SoundscapeSettingsPanel
                        settings={settings}
                        journey={journey}
                        demoMode={demoMode}
                        onUpdateSettings={onUpdateSettings}
                        variant={hasPhoto ? 'glass' : 'surface'}
                        idPrefix="zen-"
                        constrainVisibleHeight={false}
                      />
                    </div>
                  ) : (
                    <div className="mt-3 space-y-3">
                      {visibleChannels.map((channel) => {
                        const val = ambientVolumes[channel.id] ?? 0;
                        const pct = Math.round(val * 100);
                        return (
                          <div key={channel.id} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <label
                                htmlFor={`zen-ambient-${channel.id}`}
                                className="flex items-center gap-1.5 font-medium"
                              >
                                <span>{channel.label}</span>
                                <span
                                  className={`text-[10px] font-normal ${
                                    hasPhoto ? 'text-white/50' : 'text-[var(--text-muted)]'
                                  }`}
                                >
                                  {channel.hint}
                                </span>
                              </label>
                              <span
                                className={`text-[11px] tabular-nums ${
                                  pct > 0
                                    ? hasPhoto
                                      ? 'text-white font-medium'
                                      : 'text-[var(--accent-focus)] font-medium'
                                    : hasPhoto
                                      ? 'text-white/45'
                                      : 'text-[var(--text-muted)]'
                                }`}
                              >
                                {pct}%
                              </span>
                            </div>
                            <input
                              id={`zen-ambient-${channel.id}`}
                              type="range"
                              min={0}
                              max={1}
                              step={0.05}
                              value={val}
                              onChange={(e) =>
                                onChangeAmbientVolume(channel.id, Number(e.target.value))
                              }
                              aria-label={`${channel.label} volume`}
                              className={`h-1.5 w-full cursor-pointer appearance-none rounded-full ${
                                hasPhoto
                                  ? 'bg-white/20 accent-white'
                                  : 'bg-[var(--surface-subtle)] accent-[var(--accent-focus)]'
                              }`}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={ambientMuted ? 'Unmute ambient audio' : 'Mute ambient audio'}
            title={ambientMuted ? 'Unmute ambient audio (M)' : 'Mute ambient audio (M)'}
            className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors cursor-pointer ${
              hasPhoto
                ? 'bg-white/15 text-white hover:bg-white/25 backdrop-blur-sm'
                : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {ambientMuted ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onExit}
            className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-medium transition-colors cursor-pointer ${
              hasPhoto
                ? 'bg-white/15 text-white hover:bg-white/25 backdrop-blur-sm'
                : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
            }`}
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>Exit Zen</span>
          </button>
        </div>
      </div>

      {/* Center serene timer */}
      <div className="relative z-10 flex flex-col items-center text-center my-auto">
        <p
          className={`text-sm font-medium ${
            hasPhoto ? 'text-white/85' : 'text-[var(--text-secondary)]'
          }`}
        >
          {getModeLabel(mode)}
          {activeTask && mode === 'focus' ? ` · ${activeTask.title}` : ''}
        </p>

        <div className="relative mt-6 flex items-center justify-center">
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className="max-w-[78vw] h-auto"
            aria-hidden="true"
          >
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={hasPhoto ? 'rgba(255,255,255,0.22)' : 'var(--border)'}
              strokeWidth={stroke}
            />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={
                hasPhoto
                  ? '#ffffff'
                  : mode === 'shortBreak'
                    ? 'var(--accent-short)'
                    : mode === 'longBreak'
                      ? 'var(--accent-long)'
                      : 'var(--accent-focus)'
              }
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              style={{ transition: 'stroke-dashoffset 600ms linear, stroke 250ms ease' }}
            />
          </svg>

          <div
            className="absolute inset-0 flex flex-col items-center justify-center text-[64px] sm:text-[74px] font-medium tracking-[-0.03em] tabular-nums"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {formatTime(remainingSeconds)}
          </div>
        </div>

        <div className="mt-8 flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleRun}
            style={
              hasPhoto
                ? undefined
                : {
                    backgroundColor:
                      mode === 'shortBreak'
                        ? 'var(--accent-short)'
                        : mode === 'longBreak'
                          ? 'var(--accent-long)'
                          : 'var(--accent-focus)',
                  }
            }
            className={`inline-flex h-12 min-w-[148px] items-center justify-center gap-2 rounded-2xl px-7 text-sm font-semibold transition-all active:scale-[0.98] cursor-pointer ${
              hasPhoto
                ? 'bg-white text-[#14201c] hover:bg-white/90'
                : 'text-white hover:opacity-92 dark:text-[#0f1714]'
            }`}
          >
            {isRunning ? (
              <>
                <Pause className="h-4 w-4 fill-current" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current" />
                <span>
                  {getPrimaryActionLabel(
                    mode,
                    isRunning,
                    remainingSeconds,
                    totalSeconds,
                    mode === 'flowtime' ? remainingSeconds : 0,
                  )}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onSkip}
            aria-label="Skip phase"
            className={`flex h-12 w-12 items-center justify-center rounded-2xl transition-colors cursor-pointer ${
              hasPhoto
                ? 'bg-white/15 text-white hover:bg-white/25 backdrop-blur-sm'
                : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)]'
            }`}
          >
            <SkipForward className="h-4 w-4" />
          </button>

          {isBreakMode(mode) && (
            <button
              type="button"
              onClick={onOpenBreathing}
              className={`inline-flex h-12 items-center gap-2 rounded-2xl px-4 text-xs font-medium cursor-pointer ${
                hasPhoto
                  ? 'bg-white/15 text-white hover:bg-white/25 backdrop-blur-sm'
                  : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)]'
              }`}
            >
              <Wind className="h-4 w-4" />
              <span>Breathe</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom backdrop switcher */}
      <div className="relative z-10 flex flex-wrap items-center justify-center gap-2">
        {ZEN_BACKDROPS.map((bg) => {
          const bgId = `backdrop:${bg.id}`;
          const isLocked = !unlocked(bgId);
          const reqLvl = getUnlockLevelForItem(bgId);
          return (
            <button
              key={bg.id}
              type="button"
              disabled={isLocked}
              title={isLocked ? `Unlocks at Lv. ${reqLvl}` : bg.label}
              onClick={() => {
                if (!isLocked) onChangeBackdrop(bg.id);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                isLocked
                  ? hasPhoto
                    ? 'text-white/40 opacity-70 cursor-not-allowed'
                    : 'text-[var(--text-muted)] opacity-65 cursor-not-allowed'
                  : backdropId === bg.id
                    ? hasPhoto
                      ? 'bg-white/25 text-white backdrop-blur-sm cursor-pointer'
                      : 'bg-[var(--accent-focus-soft)] text-[var(--accent-focus)] cursor-pointer'
                    : hasPhoto
                      ? 'text-white/70 hover:text-white hover:bg-white/10 cursor-pointer'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer'
              }`}
            >
              <span>{bg.label}</span>
              <RegistryLevelPill
                registryId={bgId}
                locked={isLocked}
                demoMode={demoMode}
                glass={hasPhoto}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
