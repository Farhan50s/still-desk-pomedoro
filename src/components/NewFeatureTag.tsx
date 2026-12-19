interface NewFeatureTagProps {
  className?: string;
  compact?: boolean;
}

/**
 * Soft, understated "New" indicator shown for 24 hours after a feature unlocks.
 */
export function NewFeatureTag({ className = '', compact = false }: NewFeatureTagProps) {
  return (
    <span
      data-testid="new-feature-tag"
      className={`inline-flex items-center rounded-md bg-[var(--accent-focus-soft)] font-semibold uppercase tracking-[0.04em] text-[var(--accent-focus)] leading-none whitespace-nowrap shrink-0 ${
        compact ? 'px-1 py-[3px] text-[8px]' : 'px-1.5 py-[3px] text-[9px]'
      } ${className}`}
    >
      New
    </span>
  );
}
