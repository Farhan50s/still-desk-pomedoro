import {
  Play,
  Pause,
  Minimize2,
  Volume2,
  VolumeX,
  Wind,
  SkipForward,
} from 'lucide-react';
import { ZEN_BACKDROPS, type BackdropId, type Task, type TimerMode } from '../types/desk';
import {
  calculateProgress,
  formatTime,
  getModeLabel,
  getPrimaryActionLabel,
  isBreakMode,
} from '../utils/timer';

interface ZenOverlayProps {
  mode: TimerMode;
  remainingSeconds: number;
  totalSeconds: number;
  isRunning: boolean;
  backdropId: BackdropId;
  activeTask: Task | null;
  ambientMuted: boolean;
  onToggleRun: () => void;
  onSkip: () => void;
  onToggleMute: () => void;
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
  onToggleRun,
  onSkip,
  onToggleMute,
  onChangeBackdrop,
  onOpenBreathing,
  onExit,
}: ZenOverlayProps) {
  const backdrop =
    ZEN_BACKDROPS.find((b) => b.id === backdropId) ?? ZEN_BACKDROPS[0];
  const progress = calculateProgress(remainingSeconds, totalSeconds);
  const hasPhoto = Boolean(backdrop.src);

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
        hasPhoto ? 'text-white' : 'bg-[var(--canvas)] text-[var(--text-primary)]'
      }`}
    >
      {/* Ambient photography backdrop with measured contrast scrim */}
      {backdrop.src && (
        <>
          <img
            src={backdrop.src}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0d1412]/60 via-[#0d1412]/50 to-[#0d1412]/70"
          />
        </>
      )}

      {/* Top row */}
      <div className="relative z-10 flex items-center justify-between gap-4">
        <span
          className="text-lg font-medium tracking-[-0.02em]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Stilldesk
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={ambientMuted ? 'Unmute ambient audio' : 'Mute ambient audio'}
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
        {ZEN_BACKDROPS.map((bg) => (
          <button
            key={bg.id}
            type="button"
            onClick={() => onChangeBackdrop(bg.id)}
            className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              backdropId === bg.id
                ? hasPhoto
                  ? 'bg-white/25 text-white backdrop-blur-sm'
                  : 'bg-[var(--accent-focus-soft)] text-[var(--accent-focus)]'
                : hasPhoto
                  ? 'text-white/70 hover:text-white hover:bg-white/10'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {bg.label}
          </button>
        ))}
      </div>
    </div>
  );
}
