import { useEffect, useState } from 'react';
import { X, Play, Pause } from 'lucide-react';

type BreathPatternId = 'box' | 'relax';

interface Phase {
  label: string;
  seconds: number;
  scale: number;
}

const PATTERNS: Record<
  BreathPatternId,
  { name: string; subtitle: string; phases: Phase[] }
> = {
  box: {
    name: 'Box Breathing',
    subtitle: '4 · 4 · 4 · 4 steadying rhythm',
    phases: [
      { label: 'Inhale gently', seconds: 4, scale: 1.32 },
      { label: 'Hold softly', seconds: 4, scale: 1.32 },
      { label: 'Exhale slowly', seconds: 4, scale: 0.88 },
      { label: 'Rest empty', seconds: 4, scale: 0.88 },
    ],
  },
  relax: {
    name: 'Calm Unwind',
    subtitle: '4 · 7 · 8 restorative exhale',
    phases: [
      { label: 'Inhale through nose', seconds: 4, scale: 1.34 },
      { label: 'Hold gently', seconds: 7, scale: 1.34 },
      { label: 'Exhale fully', seconds: 8, scale: 0.86 },
    ],
  },
};

interface BreathingPacerProps {
  onClose: () => void;
}

export function BreathingPacer({ onClose }: BreathingPacerProps) {
  const [patternId, setPatternId] = useState<BreathPatternId>('box');
  const [running, setRunning] = useState(true);
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(PATTERNS.box.phases[0].seconds);
  const [cycles, setCycles] = useState(0);

  const pattern = PATTERNS[patternId];
  const currentPhase = pattern.phases[phaseIndex] ?? pattern.phases[0];

  useEffect(() => {
    setPhaseIndex(0);
    setSecondsLeft(PATTERNS[patternId].phases[0].seconds);
    setCycles(0);
  }, [patternId]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        setPhaseIndex((idx) => {
          const next = (idx + 1) % pattern.phases.length;
          if (next === 0) setCycles((c) => c + 1);
          setSecondsLeft(pattern.phases[next].seconds);
          return next;
        });
        return 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, pattern]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Guided breathing pacer"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-7 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              className="text-2xl font-medium tracking-[-0.02em] text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Quiet Breath
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {pattern.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close breathing pacer"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Pattern switcher */}
        <div className="mt-5 inline-flex items-center gap-1 rounded-xl bg-[var(--surface-subtle)] p-1">
          {(['box', 'relax'] as BreathPatternId[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setPatternId(id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                patternId === id
                  ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {PATTERNS[id].name}
            </button>
          ))}
        </div>

        {/* Visual breathing orb */}
        <div className="my-10 flex flex-col items-center justify-center">
          <div className="relative flex h-44 w-44 items-center justify-center">
            <div
              className="absolute inset-4 rounded-full bg-[var(--accent-short-soft)] border border-[var(--accent-short)]/30"
              style={{
                transform: `scale(${running ? currentPhase.scale : 1})`,
                transition: `transform ${running ? currentPhase.seconds : 0.4}s ease-in-out`,
              }}
            />
            <div className="relative z-10 flex flex-col items-center text-center">
              <span
                className="text-4xl font-medium text-[var(--text-primary)] tabular-nums"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {secondsLeft}
              </span>
              <span className="mt-1 text-xs font-medium text-[var(--text-secondary)]">
                {running ? currentPhase.label : 'Paused'}
              </span>
            </div>
          </div>
          <p className="mt-5 text-xs text-[var(--text-muted)] tabular-nums">
            {cycles} {cycles === 1 ? 'cycle' : 'cycles'} completed
          </p>
        </div>

        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-short)] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-short-hover)] cursor-pointer dark:text-[#0f171a]"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{running ? 'Pause' : 'Resume'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--border)] px-5 py-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Return to desk
          </button>
        </div>
      </div>
    </div>
  );
}
