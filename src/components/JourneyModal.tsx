import { useEffect, useRef, useState } from 'react';
import {
  X,
  Check,
  Lock,
  Sparkles,
  ArrowRight,
  CheckSquare,
  Volume2,
  NotebookPen,
  Tag,
  BookOpen,
  BarChart3,
  Wind,
} from 'lucide-react';
import {
  JOURNEY_LEVELS,
  MAX_CORE_LEVEL,
  computeOverallJourneyPct,
  getMilestoneMessage,
  getUnlockAvailabilityText,
  isOngoingLevel,
  type JourneyLevelDef,
  type JourneyProgress,
  type UnlockFeatureId,
} from '../utils/journey';
import { NewFeatureTag } from './NewFeatureTag';

interface JourneyModalProps {
  mode: 'roadmap' | 'celebration';
  progress: JourneyProgress;
  celebratedLevel?: JourneyLevelDef | null;
  newFeatures?: Set<UnlockFeatureId>;
  unlockAllOverride: boolean;
  demoMode?: boolean;
  onToggleUnlockAll: (next: boolean) => void;
  onTryLevel?: (level: JourneyLevelDef) => void;
  onLoadExamples: () => void;
  onExitPreview?: () => void;
  onClose: () => void;
}

/**
 * Warm dust-in-morning-sunlight motes drifting along gentle organic arcs.
 * Kept intentionally sparse, soft, and golden-sage — never noisy confetti.
 */
const SUNLIGHT_MOTES = [
  { x: '-74px', y: '-56px', top: '26%', left: '38%', size: 5.5, delay: '160ms', dur: '3.2s', peak: '0.78', warm: false },
  { x: '78px', y: '-52px', top: '27%', left: '62%', size: 6, delay: '260ms', dur: '3.5s', peak: '0.74', warm: true },
  { x: '-96px', y: '-22px', top: '34%', left: '30%', size: 4, delay: '440ms', dur: '3.0s', peak: '0.58', warm: true },
  { x: '98px', y: '-18px', top: '35%', left: '70%', size: 4.5, delay: '380ms', dur: '3.1s', peak: '0.62', warm: false },
  { x: '-38px', y: '-78px', top: '22%', left: '46%', size: 4, delay: '300ms', dur: '3.4s', peak: '0.72', warm: true },
  { x: '42px', y: '-74px', top: '21%', left: '55%', size: 5, delay: '500ms', dur: '3.3s', peak: '0.66', warm: false },
  { x: '-62px', y: '-8px', top: '44%', left: '24%', size: 3.5, delay: '680ms', dur: '2.9s', peak: '0.48', warm: false },
  { x: '66px', y: '-12px', top: '42%', left: '76%', size: 3.5, delay: '620ms', dur: '3.0s', peak: '0.5', warm: true },
  { x: '-16px', y: '-62px', top: '26%', left: '42%', size: 3, delay: '780ms', dur: '2.8s', peak: '0.54', warm: false },
  { x: '24px', y: '-58px', top: '24%', left: '60%', size: 3, delay: '840ms', dur: '2.9s', peak: '0.52', warm: true },
];

const STAR_GLINTS = [
  { x: '-44px', y: '-34px', top: '22%', left: '35%', size: 12, delay: '220ms', dur: '2.7s' },
  { x: '48px', y: '-28px', top: '24%', left: '66%', size: 10, delay: '460ms', dur: '2.6s' },
  { x: '18px', y: '-42px', top: '16%', left: '52%', size: 9, delay: '660ms', dur: '2.8s' },
  { x: '-26px', y: '-12px', top: '31%', left: '26%', size: 8, delay: '820ms', dur: '2.5s' },
];

// Delicate 8-petal botanical halo angles radiating around the crest center (56, 56)
const PETAL_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

function getLevelFeatureIcon(level: JourneyLevelDef) {
  const first = level.unlocks[0];
  if (first === 'tasks') return CheckSquare;
  if (first === 'soundscape') return Volume2;
  if (first === 'scratchpad') return NotebookPen;
  if (first === 'flowtime' || first === 'tags') return Tag;
  if (first === 'notes') return BookOpen;
  if (first === 'insights') return BarChart3;
  if (first === 'breathing' || first === 'mcp') return Wind;
  return Sparkles;
}

export function JourneyModal({
  mode,
  progress,
  celebratedLevel,
  newFeatures,
  unlockAllOverride,
  demoMode = false,
  onToggleUnlockAll,
  onTryLevel,
  onLoadExamples,
  onExitPreview,
  onClose,
}: JourneyModalProps) {
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const [barFilled, setBarFilled] = useState(false);
  const [replayKey, setReplayKey] = useState(0);

  // Restore focus cleanly to whatever triggered the modal
  useEffect(() => {
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const focusTarget =
      mode === 'celebration' ? primaryBtnRef.current : closeBtnRef.current;
    const id = window.requestAnimationFrame(() => {
      focusTarget?.focus();
    });
    return () => {
      window.cancelAnimationFrame(id);
      restoreFocusRef.current?.focus?.();
    };
  }, [mode, celebratedLevel?.level]);

  // Smoothly animate the Journey progress bar fill after staggered card entrance
  useEffect(() => {
    if (mode !== 'celebration') return;
    setBarFilled(false);
    const t = window.setTimeout(() => setBarFilled(true), 720);
    return () => window.clearTimeout(t);
  }, [mode, celebratedLevel?.level, replayKey]);

  // Escape handling at dialog scope for consistent accessibility
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (mode === 'celebration' && celebratedLevel) {
    const ongoing = isOngoingLevel(celebratedLevel.level);
    const FeatureIcon = ongoing ? Sparkles : getLevelFeatureIcon(celebratedLevel);
    const nextDef = progress.nextLevel;
    const prevLevel = Math.max(1, celebratedLevel.level - 1);
    const startPct = ongoing ? 0 : computeOverallJourneyPct(prevLevel);
    const targetPct = ongoing ? 100 : computeOverallJourneyPct(celebratedLevel.level);
    const earnedCount = progress.completedPomodoros;

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="journey-celebration-title"
        aria-describedby="journey-celebration-desc"
        data-testid="journey-celebration-modal"
        className="animate-celebration-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/32 dark:bg-black/52 backdrop-blur-[6px]"
        onClick={onClose}
      >
        <div
          className="animate-celebration-card relative w-full max-w-[420px] overflow-hidden rounded-[30px] border border-[var(--border)] bg-[var(--surface)]/97 px-6 py-7 sm:px-9 sm:py-9 text-center shadow-[0_30px_80px_-24px_rgba(16,32,26,0.28),inset_0_1px_0_rgba(255,255,255,0.55)] dark:shadow-[0_32px_90px_-20px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.06)]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Warm breathing dawn aurora behind the botanical crest (pure radial gradient for silky 60fps rendering) */}
          <div
            aria-hidden="true"
            className="animate-celebration-aurora pointer-events-none absolute -top-28 left-1/2 h-80 w-[420px] rounded-full"
            style={{
              background:
                'radial-gradient(ellipse at 50% 48%, color-mix(in srgb, var(--accent-focus) 34%, transparent) 0%, color-mix(in srgb, #e4be7a 22%, transparent) 36%, color-mix(in srgb, var(--accent-focus) 7%, transparent) 58%, transparent 74%)',
            }}
          />

          {/* Delicate resting ambient star glints framing the crest */}
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="pointer-events-none absolute top-11 left-[26%] h-3.5 w-3.5 text-[var(--accent-focus)]/50"
          >
            <path d="M12 1.5C12.5 8 16 11.5 22.5 12C16 12.5 12.5 16 12 22.5C11.5 16 8 12.5 1.5 12C8 11.5 11.5 8 12 1.5Z" fill="currentColor" />
          </svg>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="pointer-events-none absolute top-20 right-[23%] h-3 w-3 text-[#d4b26f]/60"
          >
            <path d="M12 1.5C12.5 8 16 11.5 22.5 12C16 12.5 12.5 16 12 22.5C11.5 16 8 12.5 1.5 12C8 11.5 11.5 8 12 1.5Z" fill="currentColor" />
          </svg>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="pointer-events-none absolute top-[124px] left-[22%] h-2.5 w-2.5 text-[#d4b26f]/45"
          >
            <path d="M12 1.5C12.5 8 16 11.5 22.5 12C16 12.5 12.5 16 12 22.5C11.5 16 8 12.5 1.5 12C8 11.5 11.5 8 12 1.5Z" fill="currentColor" />
          </svg>

          {/* Soft golden-sage dust motes & delicate 4-point star glints */}
          <div
            key={`motes-${replayKey}`}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            {SUNLIGHT_MOTES.map((mote, idx) => {
              const haloSize = Math.round(mote.size * 3.0);
              const coreColor = mote.warm
                ? 'color-mix(in srgb, #d9b674 88%, var(--accent-focus))'
                : 'var(--accent-focus)';
              return (
                <span
                  key={idx}
                  className="animate-celebration-firefly absolute rounded-full"
                  style={{
                    top: mote.top,
                    left: mote.left,
                    width: `${haloSize}px`,
                    height: `${haloSize}px`,
                    background: `radial-gradient(circle, ${coreColor} 0%, color-mix(in srgb, ${coreColor} 45%, transparent) 42%, transparent 72%)`,
                    ['--mote-x' as string]: mote.x,
                    ['--mote-y' as string]: mote.y,
                    ['--mote-delay' as string]: mote.delay,
                    ['--mote-dur' as string]: mote.dur,
                    ['--mote-peak' as string]: mote.peak,
                  }}
                />
              );
            })}

            {STAR_GLINTS.map((star, idx) => (
              <svg
                key={`star-${idx}`}
                viewBox="0 0 24 24"
                className="animate-celebration-star absolute"
                style={{
                  top: star.top,
                  left: star.left,
                  width: `${star.size}px`,
                  height: `${star.size}px`,
                  color: idx % 2 === 0 ? 'var(--accent-focus)' : '#d4b26f',
                  ['--mote-x' as string]: star.x,
                  ['--mote-y' as string]: star.y,
                  ['--mote-delay' as string]: star.delay,
                  ['--mote-dur' as string]: star.dur,
                }}
              >
                <path
                  d="M12 1.5C12.5 8 16 11.5 22.5 12C16 12.5 12.5 16 12 22.5C11.5 16 8 12.5 1.5 12C8 11.5 11.5 8 12 1.5Z"
                  fill="currentColor"
                />
              </svg>
            ))}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close level-up message"
            className="absolute top-4 right-4 z-10 flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="relative z-10 flex flex-col items-center">
            {/* Interactive Botanical Crest (click to replay the gentle ripple & motes) */}
            <button
              type="button"
              onClick={() => setReplayKey((k) => k + 1)}
              title="Replay calm sparkle"
              aria-label={`Level ${celebratedLevel.level} crest. Activate to replay animation.`}
              className="group relative flex h-[126px] w-[126px] items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-focus)]/40 cursor-pointer"
            >
              {/* Soft inner dawn halo right behind the crest */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-1 rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, color-mix(in srgb, var(--accent-focus) 16%, transparent) 0%, color-mix(in srgb, #e4be7a 10%, transparent) 52%, transparent 74%)',
                }}
              />

              {/* Concentric calm water-ripple rings */}
              <span
                key={`r1-${replayKey}`}
                aria-hidden="true"
                className="animate-celebration-ripple pointer-events-none absolute inset-3 rounded-full border border-[var(--accent-focus)]/38"
                style={{ ['--ripple-delay' as string]: '120ms' }}
              />
              <span
                key={`r2-${replayKey}`}
                aria-hidden="true"
                className="animate-celebration-ripple pointer-events-none absolute inset-3 rounded-full border border-[#d4b26f]/34"
                style={{ ['--ripple-delay' as string]: '520ms' }}
              />

              {/* Animated drawn circular wreath & botanical unfurling lotus petals */}
              <svg
                key={`crest-${replayKey}`}
                viewBox="0 0 112 112"
                className="absolute inset-0 h-full w-full"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="stilldesk-crest-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" style={{ stopColor: 'var(--accent-focus)', stopOpacity: 0.95 }} />
                    <stop offset="100%" style={{ stopColor: '#d4b26f', stopOpacity: 0.85 }} />
                  </linearGradient>
                </defs>

                {/* Unfurling minimal botanical lotus petals cleanly framed inside the wreath */}
                <g className="animate-celebration-petals">
                  {PETAL_ANGLES.map((angle) => (
                    <path
                      key={angle}
                      d="M56 12.5 C60.8 18.2 60.4 23.8 56 27.5 C51.6 23.8 51.2 18.2 56 12.5 Z"
                      fill="url(#stilldesk-crest-grad)"
                      fillOpacity="0.18"
                      stroke="url(#stilldesk-crest-grad)"
                      strokeWidth="1.1"
                      strokeLinejoin="round"
                      transform={`rotate(${angle} 56 56)`}
                    />
                  ))}
                </g>

                {/* Faint resting inner halo track */}
                <circle
                  cx="56"
                  cy="56"
                  r="47"
                  fill="none"
                  stroke="var(--border)"
                  strokeWidth="1"
                  strokeOpacity="0.65"
                />

                {/* Smoothly self-drawing circular progress wreath */}
                <circle
                  cx="56"
                  cy="56"
                  r="47"
                  fill="none"
                  stroke="url(#stilldesk-crest-grad)"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  transform="rotate(-90 56 56)"
                  className="animate-celebration-wreath"
                />
              </svg>

              {/* Soft glowing medallion with unmistakable rolling level number (prev -> new) */}
              <div
                key={`emblem-${replayKey}`}
                className="animate-celebration-emblem relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-[var(--accent-focus)]/28 bg-[var(--accent-focus-soft)]/95 text-[var(--accent-focus)] shadow-[0_10px_28px_-10px_color-mix(in_srgb,var(--accent-focus)_50%,transparent)] transition-transform duration-300 group-hover:scale-105"
              >
                {celebratedLevel.level > 1 && (
                  <span
                    aria-hidden="true"
                    className="animate-level-num-exit absolute inset-0 flex items-center justify-center text-[30px] font-medium leading-none text-[var(--text-secondary)] tabular-nums"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {prevLevel}
                  </span>
                )}
                <span
                  data-testid="celebration-level-number"
                  className={`${
                    celebratedLevel.level > 1 ? 'animate-level-num-enter' : ''
                  } absolute inset-0 flex items-center justify-center text-[32px] font-semibold leading-none text-[var(--accent-focus)] tabular-nums`}
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {celebratedLevel.level}
                </span>
              </div>

              {/* Subtle feature emblem badge tucked gently on the rim */}
              <span
                key={`seal-${replayKey}`}
                aria-hidden="true"
                className="animate-celebration-seal absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[var(--surface)] bg-[var(--accent-focus)] text-white shadow-xs dark:text-[#0f1714]"
              >
                <FeatureIcon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              </span>
            </button>

            {/* Stagger 1: Prominent Level Unlocked / Milestone Pill */}
            <div
              className="animate-celebration-stagger mt-3.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-focus)]/28 bg-[var(--accent-focus-soft)] px-3.5 py-1 text-xs font-semibold tracking-[0.02em] text-[var(--accent-focus)] tabular-nums"
              style={{ ['--stagger-delay' as string]: '220ms' }}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {ongoing
                  ? `Level ${celebratedLevel.level} Milestone`
                  : `Level ${celebratedLevel.level} Unlocked`}
              </span>
            </div>

            {/* Stagger 2: Heart-touching serif reflection */}
            <p
              className="animate-celebration-stagger mt-3 text-[22px] sm:text-[24px] leading-[1.3] font-medium tracking-[-0.02em] text-[var(--text-primary)] text-balance max-w-[26ch]"
              style={{
                fontFamily: 'var(--font-display)',
                ['--stagger-delay' as string]: '320ms',
              }}
            >
              {getMilestoneMessage(celebratedLevel)}
            </p>

            {/* Stagger 3: Delicate expanding hairline divider with center bead */}
            <div
              aria-hidden="true"
              className="animate-celebration-divider mt-4 flex w-28 items-center gap-2 origin-center"
            >
              <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[var(--accent-focus)]/45" />
              <span className="h-1 w-1 rounded-full bg-[var(--accent-focus)]/75" />
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[var(--accent-focus)]/45" />
            </div>

            {/* Stagger 4: Grammatically accurate unlocked tool name & single clean metric */}
            <div
              className="animate-celebration-stagger mt-4 space-y-1.5"
              style={{ ['--stagger-delay' as string]: '520ms' }}
            >
              <h2
                id="journey-celebration-title"
                className="text-base font-semibold tracking-[-0.01em] text-[var(--text-primary)] text-balance"
              >
                {getUnlockAvailabilityText(celebratedLevel)}
              </h2>
              <p
                id="journey-celebration-desc"
                className="mx-auto text-xs leading-relaxed text-[var(--text-secondary)] text-balance max-w-[33ch]"
              >
                {celebratedLevel.unlockSummary}
              </p>
              <div className="pt-1 text-xs font-medium text-[var(--text-secondary)] tabular-nums">
                {earnedCount} {earnedCount === 1 ? 'quiet pomodoro' : 'quiet pomodoros'} completed
              </div>
            </div>

            {/* Stagger 5: Overall Journey progress bar (or Ongoing milestone bar for Levels 9+) */}
            <div
              className="animate-celebration-stagger mt-5 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/75 px-4 py-3.5 text-left"
              style={{ ['--stagger-delay' as string]: '620ms' }}
            >
              <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                <span className="font-semibold text-[var(--text-primary)] whitespace-nowrap truncate">
                  {ongoing
                    ? celebratedLevel.title
                    : `Level ${celebratedLevel.level} of ${JOURNEY_LEVELS.length}`}
                </span>
                <span className="font-medium text-[var(--text-secondary)] whitespace-nowrap shrink-0">
                  {nextDef
                    ? `${progress.pomodorosToNext} ${progress.pomodorosToNext === 1 ? 'pomodoro' : 'pomodoros'} to Lv. ${nextDef.level}`
                    : 'Every tool unlocked'}
                </span>
              </div>
              <div className="relative mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--border-strong)]/65">
                <div
                  data-testid="celebration-progress-fill"
                  className="relative h-full overflow-hidden rounded-full bg-[var(--accent-focus)] transition-all duration-1000 ease-out"
                  style={{ width: `${barFilled ? targetPct : startPct}%` }}
                >
                  <span
                    aria-hidden="true"
                    className="animate-celebration-shimmer pointer-events-none absolute inset-y-0 w-12 bg-gradient-to-r from-transparent via-white/75 to-transparent"
                  />
                </div>
              </div>
              {nextDef && (
                <div className="mt-2 flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--text-secondary)]">
                  <span>
                    {ongoing
                      ? `Next milestone: Level ${nextDef.level} · ${nextDef.title}`
                      : `Next gift: ${nextDef.unlockLabel}`}
                  </span>
                  {!ongoing && (
                    <span className="tabular-nums text-[var(--text-muted)]">
                      {Math.round(targetPct)}%
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Stagger 6: Calm, accessible actions (ongoing milestones show clean Keep focusing only) */}
            <div
              className="animate-celebration-stagger mt-6 flex w-full flex-col gap-2"
              style={{ ['--stagger-delay' as string]: '700ms' }}
            >
              {!ongoing && onTryLevel ? (
                <>
                  <button
                    ref={primaryBtnRef}
                    type="button"
                    onClick={() => onTryLevel(celebratedLevel)}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent-focus)] px-4 text-xs font-semibold text-white shadow-[0_10px_24px_-12px_color-mix(in_srgb,var(--accent-focus)_75%,transparent)] hover:bg-[var(--accent-focus-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-focus)]/45 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)] transition-all active:scale-[0.99] cursor-pointer dark:text-[#0f1714]"
                  >
                    <span>{celebratedLevel.ctaLabel || 'Try it now'}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-10 w-full rounded-2xl text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-focus)]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)] transition-colors cursor-pointer"
                  >
                    Keep focusing
                  </button>
                </>
              ) : (
                <button
                  ref={primaryBtnRef}
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-11 w-full items-center justify-center rounded-2xl bg-[var(--accent-focus)] px-4 text-xs font-semibold text-white shadow-[0_10px_24px_-12px_color-mix(in_srgb,var(--accent-focus)_75%,transparent)] hover:bg-[var(--accent-focus-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-focus)]/45 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)] transition-all active:scale-[0.99] cursor-pointer dark:text-[#0f1714]"
                >
                  Keep focusing
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="journey-roadmap-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl pb-safe sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-6 py-5">
          <div>
            <h2
              id="journey-roadmap-title"
              className="text-2xl font-medium tracking-[-0.02em] text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Your Quiet Journey
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              Stilldesk grows gently as you focus — one calm tool at a time, so nothing feels overwhelming.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close journey"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Summary strip */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-subtle)]/55 px-6 py-3 text-xs tabular-nums">
          <span className="font-medium text-[var(--text-primary)]">
            Level {progress.currentLevel.level} · {progress.currentLevel.title}
          </span>
          <span className="text-[var(--text-secondary)]">
            {progress.xp} XP · {progress.xpToNext} XP to Lv. {progress.nextLevel.level}
          </span>
        </div>

        {/* Level roadmap */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2.5">
          {progress.isOngoing && (
            <div
              data-testid="roadmap-ongoing-card"
              className="rounded-2xl border border-[var(--accent-focus)]/40 bg-[var(--accent-focus-soft)]/55 p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-focus)]">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>All core unlocks open · Uncapped journey</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    Keep leveling up indefinitely — each new milestone gently asks for slightly more XP than the last.
                  </p>
                </div>
                <span className="shrink-0 text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                  Lv. {progress.currentLevel.level}
                </span>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] tabular-nums">
                  <span className="font-medium text-[var(--text-primary)]">
                    Next: Level {progress.nextLevel.level} · {progress.nextLevel.title}
                  </span>
                  <span>
                    {progress.xpIntoLevel} / {progress.xpRequiredForNext} XP
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-strong)]/60">
                  <div
                    className="h-full rounded-full bg-[var(--accent-focus)] transition-all duration-700 ease-out"
                    style={{ width: `${Math.max(4, progress.progressPct)}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {JOURNEY_LEVELS.map((level) => {
            const unlocked =
              unlockAllOverride || progress.currentLevel.level >= level.level;
            const isCurrent = progress.currentLevel.level === level.level && !unlockAllOverride;
            const hasNew = level.unlocks.some((feat) => newFeatures?.has(feat));
            const hasRegistryGifts = level.registryItems.length > 0 && level.level <= MAX_CORE_LEVEL;
            return (
              <div
                key={level.level}
                className={`flex items-start gap-3.5 rounded-2xl border p-3.5 transition-colors ${
                  isCurrent
                    ? 'border-[var(--accent-focus)]/50 bg-[var(--accent-focus-soft)]/50'
                    : unlocked
                      ? 'border-[var(--border)] bg-[var(--surface)]'
                      : 'border-[var(--border)]/70 bg-[var(--surface-subtle)]/40 opacity-80'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
                    unlocked
                      ? 'bg-[var(--accent-focus)] text-white dark:text-[#0f1714]'
                      : 'bg-[var(--surface-subtle)] text-[var(--text-muted)] border border-[var(--border)]'
                  }`}
                >
                  {unlocked ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3 w-3" aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                      <span>Level {level.level} · {level.unlockLabel}</span>
                      {hasNew && <NewFeatureTag compact />}
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      {level.xpRequired === 0 ? 'Start' : `${level.xpRequired} XP`}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    {level.unlockSummary}
                  </p>
                  {hasRegistryGifts && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {level.registryItems.slice(0, 6).map((item) => (
                        <span
                          key={item.id}
                          className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)]/75 px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]"
                        >
                          {item.label}
                        </span>
                      ))}
                      {level.registryItems.length > 6 && (
                        <span className="rounded-full px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                          +{level.registryItems.length - 6} more
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Escape hatch for power users / portfolio visitors */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--surface-subtle)]/40 px-6 py-4">
          {demoMode ? (
            <span className="text-xs text-[var(--text-muted)]">
              Read-only preview · unlocks disabled
            </span>
          ) : unlockAllOverride ? (
            <button
              type="button"
              onClick={() => onToggleUnlockAll(false)}
              className="text-xs font-medium text-[var(--accent-focus)] hover:opacity-80 cursor-pointer"
            >
              Return to guided unlocks
            </button>
          ) : progress.isOngoing ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <Check className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
              All core tools unlocked
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onToggleUnlockAll(true)}
              className="text-xs font-medium text-[var(--accent-focus)] hover:opacity-80 cursor-pointer"
            >
              Unlock all features now
            </button>
          )}

          {demoMode ? (
            <button
              type="button"
              onClick={onExitPreview ?? onClose}
              data-testid="journey-exit-preview"
              className="rounded-xl bg-[var(--accent-focus)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-focus-hover)] cursor-pointer dark:text-[#0f1714]"
            >
              Exit example overview
            </button>
          ) : (
            <button
              type="button"
              onClick={onLoadExamples}
              data-testid="journey-preview-overview"
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Preview example overview
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
