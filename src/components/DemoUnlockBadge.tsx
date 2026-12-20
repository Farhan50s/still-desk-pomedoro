import { Lock } from 'lucide-react';
import {
  getFeatureUnlockLevel,
  getFeatureUnlockTooltip,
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
  if (!level) return null;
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
