import { Lock } from 'lucide-react';
import {
  getFeatureUnlockLevel,
  getFeatureUnlockTooltip,
  getUnlockLevelForItem,
  type UnlockFeatureId,
} from '../utils/journey';

interface DemoUnlockBadgeProps {
  feature: UnlockFeatureId;
  show: boolean;
  inverted?: boolean;
  compact?: boolean;
}

export function DemoUnlockBadge({
  feature,
  show,
  inverted = false,
  compact = false,
}: DemoUnlockBadgeProps) {
  if (!show) return null;
  const level = getFeatureUnlockLevel(feature);
  if (!level || level.level <= 1) return null;
  const tooltip = getFeatureUnlockTooltip(feature);

  return (
    <span
      title={tooltip}
      aria-label={tooltip}
      data-testid={`demo-badge-${feature}`}
      className={`inline-flex items-center gap-0.5 rounded-full border font-semibold leading-none tracking-[0.01em] whitespace-nowrap shrink-0 tabular-nums ${
        compact ? 'px-1 py-[1px] text-[9px]' : 'px-1.5 py-[2px] text-[9.5px]'
      } ${
        inverted
          ? 'border-white/30 bg-white/18 text-white/95 dark:border-[#0f1714]/25 dark:bg-[#0f1714]/15 dark:text-[#0f1714]'
          : 'border-[var(--accent-focus)]/25 bg-[var(--accent-focus-soft)]/85 text-[var(--accent-focus)]'
      }`}
    >
      <Lock className={compact ? 'h-2 w-2' : 'h-2.5 w-2.5'} aria-hidden="true" />
      <span>Lv. {level.level}</span>
    </span>
  );
}

interface RegistryLevelPillProps {
  registryId: string;
  locked: boolean;
  demoMode?: boolean;
  glass?: boolean;
  compact?: boolean;
}

export function RegistryLevelPill({
  registryId,
  locked,
  demoMode = false,
  glass = false,
  compact = true,
}: RegistryLevelPillProps) {
  const level = getUnlockLevelForItem(registryId);
  if (level <= 1) return null;
  if (!locked && !demoMode) return null;

  const tooltip = locked
    ? `Unlocks at Lv. ${level}`
    : `Normally unlocks at Lv. ${level}`;

  return (
    <span
      title={tooltip}
      aria-label={tooltip}
      data-testid={locked ? `locked-pill-${registryId}` : `demo-pill-${registryId}`}
      className={`inline-flex items-center gap-0.5 rounded-full border font-semibold leading-none whitespace-nowrap shrink-0 tabular-nums ${
        compact ? 'px-1.5 py-[2px] text-[9px]' : 'px-1.5 py-0.5 text-[10px]'
      } ${
        glass
          ? locked
            ? 'border-white/18 bg-white/10 text-white/70'
            : 'border-white/25 bg-white/14 text-white/85'
          : locked
            ? 'border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--text-muted)]'
            : 'border-[var(--accent-focus)]/25 bg-[var(--accent-focus-soft)]/85 text-[var(--accent-focus)]'
      }`}
    >
      <Lock className="h-2 w-2" aria-hidden="true" />
      <span>Lv. {level}</span>
    </span>
  );
}
