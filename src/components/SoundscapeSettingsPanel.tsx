import { useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import {
  AMBIENT_CATEGORIES,
  AMBIENT_CHANNELS,
  SOUNDSCAPE_PRESETS,
  VISIBLE_AMBIENT_COUNT,
  computePresetVisibleChannels,
  createZeroAmbientVolumes,
  normalizeVisibleAmbientChannels,
  type AmbientChannelId,
  type DeskSettings,
  type SoundscapePreset,
} from '../types/desk';

interface SoundscapeSettingsPanelProps {
  settings: DeskSettings;
  onUpdateSettings: (partial: Partial<DeskSettings>) => void;
  variant?: 'surface' | 'glass';
  idPrefix?: string;
  constrainVisibleHeight?: boolean;
}

export function SoundscapeSettingsPanel({
  settings,
  onUpdateSettings,
  variant = 'surface',
  idPrefix = '',
  constrainVisibleHeight = true,
}: SoundscapeSettingsPanelProps) {
  const isGlass = variant === 'glass';
  const [swapHint, setSwapHint] = useState<string | null>(null);

  const visible = normalizeVisibleAmbientChannels(settings.visibleAmbientChannels);
  const warmth = settings.ambientWarmth ?? 0.55;
  const drift = settings.ambientDrift ?? 0.35;
  const fadeMs = settings.ambientFadeMs ?? 900;

  const handleApplyPreset = (preset: SoundscapePreset) => {
    const nextVolumes = createZeroAmbientVolumes();
    for (const [id, vol] of Object.entries(preset.volumes) as Array<[AmbientChannelId, number]>) {
      nextVolumes[id] = vol;
    }
    const nextVisible = computePresetVisibleChannels(preset.volumes, visible);
    onUpdateSettings({
      ambientMuted: false,
      ambientVolumes: nextVolumes,
      visibleAmbientChannels: nextVisible,
      ...(preset.warmth !== undefined ? { ambientWarmth: preset.warmth } : {}),
      ...(preset.drift !== undefined ? { ambientDrift: preset.drift } : {}),
    });
    setSwapHint(null);
  };

  const handleToggleChannel = (id: AmbientChannelId) => {
    setSwapHint(null);
    if (visible.includes(id)) {
      if (visible.length <= 1) return;
      // Keep the slot list stable at 6 by swapping only if user picks a replacement,
      // or let them uncheck down to < 6 temporarily while picking.
      onUpdateSettings({
        visibleAmbientChannels: visible.filter((item) => item !== id),
      });
      return;
    }

    if (visible.length < VISIBLE_AMBIENT_COUNT) {
      onUpdateSettings({
        visibleAmbientChannels: [...visible, id],
      });
      return;
    }

    // At 6/6: politely replace the first quiet (volume 0) visible sound so customization feels effortless
    const quietIdx = visible.findIndex(
      (cid) => (settings.ambientVolumes[cid] ?? 0) <= 0.01,
    );
    if (quietIdx !== -1) {
      const next = [...visible];
      next[quietIdx] = id;
      onUpdateSettings({ visibleAmbientChannels: next });
      return;
    }

    setSwapHint('All 6 slots are active. Turn one off first to swap.');
  };

  const sectionTitleClass = isGlass
    ? 'text-[10px] font-semibold uppercase tracking-[0.08em] text-white/60'
    : 'text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]';

  const labelClass = isGlass
    ? 'text-xs font-medium text-white/90'
    : 'text-xs font-medium text-[var(--text-primary)]';

  const valueClass = isGlass
    ? 'text-[11px] tabular-nums text-white/65'
    : 'text-[11px] tabular-nums text-[var(--text-muted)]';

  const sliderClass = isGlass
    ? 'h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/20 accent-white'
    : 'calm-slider';

  return (
    <div
      data-testid={`${idPrefix}soundscape-settings-panel`}
      className={`space-y-4 ${
        isGlass ? 'text-white' : 'text-[var(--text-primary)]'
      }`}
    >
      {/* Mood Presets */}
      <div>
        <div className={`flex items-center gap-1.5 ${sectionTitleClass}`}>
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          <span>Mood Presets</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {SOUNDSCAPE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleApplyPreset(preset)}
              title={preset.hint}
              data-testid={`${idPrefix}preset-${preset.id}`}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                isGlass
                  ? 'border border-white/15 bg-white/10 text-white/90 hover:bg-white/20'
                  : 'border border-[var(--border)] bg-[var(--surface-subtle)]/80 text-[var(--text-primary)] hover:border-[var(--accent-focus)]/45 hover:bg-[var(--accent-focus-soft)]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sound Shaping */}
      <div className={`space-y-3 border-t pt-3 ${isGlass ? 'border-white/12' : 'border-[var(--border)]'}`}>
        <div className={sectionTitleClass}>Sound Shaping</div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label htmlFor={`${idPrefix}ambient-warmth`} className={labelClass}>
              Warmth &amp; Softness
            </label>
            <span className={valueClass}>{Math.round(warmth * 100)}%</span>
          </div>
          <input
            id={`${idPrefix}ambient-warmth`}
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(warmth * 100)}
            onChange={(e) => onUpdateSettings({ ambientWarmth: Number(e.target.value) / 100 })}
            className={sliderClass}
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label htmlFor={`${idPrefix}ambient-drift`} className={labelClass}>
              Natural Drift
            </label>
            <span className={valueClass}>{Math.round(drift * 100)}%</span>
          </div>
          <input
            id={`${idPrefix}ambient-drift`}
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(drift * 100)}
            onChange={(e) => onUpdateSettings({ ambientDrift: Number(e.target.value) / 100 })}
            className={sliderClass}
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label htmlFor={`${idPrefix}ambient-fade`} className={labelClass}>
              Fade Transition
            </label>
            <span className={valueClass}>{(fadeMs / 1000).toFixed(1)}s</span>
          </div>
          <input
            id={`${idPrefix}ambient-fade`}
            type="range"
            min={300}
            max={2500}
            step={100}
            value={fadeMs}
            onChange={(e) => onUpdateSettings({ ambientFadeMs: Number(e.target.value) })}
            className={sliderClass}
          />
        </div>
      </div>

      {/* Customize 6 visible sounds */}
      <div className={`border-t pt-3 ${isGlass ? 'border-white/12' : 'border-[var(--border)]'}`}>
        <div className="flex items-center justify-between gap-2">
          <span className={sectionTitleClass}>Visible Sounds</span>
          <span className={valueClass}>
            {visible.length} / {VISIBLE_AMBIENT_COUNT}
          </span>
        </div>

        {swapHint && (
          <p
            className={`mt-1.5 text-[11px] ${
              isGlass ? 'text-amber-200/90' : 'text-[var(--accent-focus)]'
            }`}
          >
            {swapHint}
          </p>
        )}

        <div
          className={`mt-2.5 space-y-2.5 ${
            constrainVisibleHeight ? 'max-h-[240px] overflow-y-auto pr-1' : ''
          }`}
        >
          {AMBIENT_CATEGORIES.map((cat) => {
            const items = AMBIENT_CHANNELS.filter((c) => c.category === cat.id);
            return (
              <div key={cat.id}>
                <div
                  className={`mb-1.5 text-[11px] font-medium ${
                    isGlass ? 'text-white/55' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {cat.label}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {items.map((ch) => {
                    const selected = visible.includes(ch.id);
                    const playing = (settings.ambientVolumes[ch.id] ?? 0) > 0.01;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => handleToggleChannel(ch.id)}
                        title={ch.hint}
                        aria-pressed={selected}
                        data-testid={`${idPrefix}visible-chip-${ch.id}`}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          selected
                            ? isGlass
                              ? 'bg-white/22 text-white border border-white/30'
                              : 'bg-[var(--accent-focus-soft)] text-[var(--accent-focus)] border border-[var(--accent-focus)]/35'
                            : isGlass
                              ? 'bg-white/6 text-white/65 border border-white/10 hover:bg-white/14 hover:text-white'
                              : 'bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {selected && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                        <span>{ch.label}</span>
                        {playing && !selected && (
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 rounded-full ${
                              isGlass ? 'bg-white/80' : 'bg-[var(--accent-focus)]'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
