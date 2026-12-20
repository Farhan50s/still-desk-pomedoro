import { useState } from 'react';
import { Check, Lock, Sparkles } from 'lucide-react';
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
import {
  getUnlockLevelForItem,
  isItemUnlocked,
  type JourneyProgress,
} from '../utils/journey';
import { RegistryLevelPill } from './DemoUnlockBadge';

interface SoundscapeSettingsPanelProps {
  settings: DeskSettings;
  onUpdateSettings: (partial: Partial<DeskSettings>) => void;
  journey?: JourneyProgress;
  demoMode?: boolean;
  variant?: 'surface' | 'glass';
  idPrefix?: string;
  constrainVisibleHeight?: boolean;
}

export function SoundscapeSettingsPanel({
  settings,
  onUpdateSettings,
  journey,
  demoMode = false,
  variant = 'surface',
  idPrefix = '',
  constrainVisibleHeight = true,
}: SoundscapeSettingsPanelProps) {
  const isGlass = variant === 'glass';
  const [swapHint, setSwapHint] = useState<string | null>(null);

  const unlocked = (id: string) => (journey ? isItemUnlocked(journey, id) : true);

  const warmthUnlocked = unlocked('audio:warmth');
  const driftUnlocked = unlocked('audio:drift');
  const fadeUnlocked = unlocked('audio:fade');

  const visible = normalizeVisibleAmbientChannels(settings.visibleAmbientChannels);
  const unlockedChannelCount = AMBIENT_CHANNELS.filter((ch) => unlocked(`sound:${ch.id}`)).length;
  const visibleUnlocked = visible.filter((id) => unlocked(`sound:${id}`));
  const maxVisibleSlots = Math.min(VISIBLE_AMBIENT_COUNT, unlockedChannelCount);
  const warmth = settings.ambientWarmth ?? 0.55;
  const drift = settings.ambientDrift ?? 0.35;
  const fadeMs = settings.ambientFadeMs ?? 900;

  const handleApplyPreset = (preset: SoundscapePreset) => {
    if (!unlocked(`preset:${preset.id}`)) return;
    const nextVolumes = createZeroAmbientVolumes();
    for (const [id, vol] of Object.entries(preset.volumes) as Array<[AmbientChannelId, number]>) {
      if (unlocked(`sound:${id}`)) {
        nextVolumes[id] = vol;
      }
    }
    const nextVisible = computePresetVisibleChannels(nextVolumes, visible);
    onUpdateSettings({
      ambientMuted: false,
      ambientVolumes: nextVolumes,
      visibleAmbientChannels: nextVisible,
      ...(preset.warmth !== undefined && warmthUnlocked ? { ambientWarmth: preset.warmth } : {}),
      ...(preset.drift !== undefined && driftUnlocked ? { ambientDrift: preset.drift } : {}),
    });
    setSwapHint(null);
  };

  const handleToggleChannel = (id: AmbientChannelId) => {
    if (!unlocked(`sound:${id}`)) return;
    setSwapHint(null);
    if (visible.includes(id)) {
      if (visible.length <= 1) return;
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

    // At 6/6: politely replace the first quiet (volume 0) unlocked visible sound so customization feels effortless
    const quietIdx = visible.findIndex(
      (cid) => unlocked(`sound:${cid}`) && (settings.ambientVolumes[cid] ?? 0) <= 0.01,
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
    ? 'h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/20 accent-white disabled:cursor-not-allowed disabled:opacity-45'
    : 'calm-slider disabled:cursor-not-allowed disabled:opacity-45';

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
          {SOUNDSCAPE_PRESETS.map((preset) => {
            const presetId = `preset:${preset.id}`;
            const isLocked = !unlocked(presetId);
            const reqLvl = getUnlockLevelForItem(presetId);
            return (
              <button
                key={preset.id}
                type="button"
                disabled={isLocked}
                onClick={() => handleApplyPreset(preset)}
                title={isLocked ? `Unlocks at Lv. ${reqLvl}` : preset.hint}
                data-testid={`${idPrefix}preset-${preset.id}`}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                  isLocked
                    ? isGlass
                      ? 'border border-white/10 bg-white/5 text-white/45 opacity-70 cursor-not-allowed'
                      : 'border border-[var(--border)] bg-[var(--surface-subtle)]/45 text-[var(--text-muted)] opacity-70 cursor-not-allowed'
                    : isGlass
                      ? 'border border-white/15 bg-white/10 text-white/90 hover:bg-white/20 cursor-pointer'
                      : 'border border-[var(--border)] bg-[var(--surface-subtle)]/80 text-[var(--text-primary)] hover:border-[var(--accent-focus)]/45 hover:bg-[var(--accent-focus-soft)] cursor-pointer'
                }`}
              >
                <span>{preset.label}</span>
                <RegistryLevelPill
                  registryId={presetId}
                  locked={isLocked}
                  demoMode={demoMode}
                  glass={isGlass}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Sound Shaping */}
      <div className={`space-y-3 border-t pt-3 ${isGlass ? 'border-white/12' : 'border-[var(--border)]'}`}>
        <div className={sectionTitleClass}>Sound Shaping</div>

        <div className={`space-y-1 ${!warmthUnlocked ? 'opacity-60' : ''}`}>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`${idPrefix}ambient-warmth`} className={`inline-flex items-center gap-1.5 ${labelClass}`}>
              <span>Warmth &amp; Softness</span>
              <RegistryLevelPill registryId="audio:warmth" locked={!warmthUnlocked} demoMode={demoMode} glass={isGlass} />
            </label>
            <span className={valueClass}>
              {warmthUnlocked ? `${Math.round(warmth * 100)}%` : <Lock className="h-3 w-3" aria-hidden="true" />}
            </span>
          </div>
          <input
            id={`${idPrefix}ambient-warmth`}
            type="range"
            min={0}
            max={100}
            step={5}
            disabled={!warmthUnlocked}
            value={Math.round(warmth * 100)}
            onChange={(e) => onUpdateSettings({ ambientWarmth: Number(e.target.value) / 100 })}
            className={sliderClass}
          />
        </div>

        <div className={`space-y-1 ${!driftUnlocked ? 'opacity-60' : ''}`}>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`${idPrefix}ambient-drift`} className={`inline-flex items-center gap-1.5 ${labelClass}`}>
              <span>Natural Drift</span>
              <RegistryLevelPill registryId="audio:drift" locked={!driftUnlocked} demoMode={demoMode} glass={isGlass} />
            </label>
            <span className={valueClass}>
              {driftUnlocked ? `${Math.round(drift * 100)}%` : <Lock className="h-3 w-3" aria-hidden="true" />}
            </span>
          </div>
          <input
            id={`${idPrefix}ambient-drift`}
            type="range"
            min={0}
            max={100}
            step={5}
            disabled={!driftUnlocked}
            value={Math.round(drift * 100)}
            onChange={(e) => onUpdateSettings({ ambientDrift: Number(e.target.value) / 100 })}
            className={sliderClass}
          />
        </div>

        <div className={`space-y-1 ${!fadeUnlocked ? 'opacity-60' : ''}`}>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`${idPrefix}ambient-fade`} className={`inline-flex items-center gap-1.5 ${labelClass}`}>
              <span>Fade Transition</span>
              <RegistryLevelPill registryId="audio:fade" locked={!fadeUnlocked} demoMode={demoMode} glass={isGlass} />
            </label>
            <span className={valueClass}>
              {fadeUnlocked ? `${(fadeMs / 1000).toFixed(1)}s` : <Lock className="h-3 w-3" aria-hidden="true" />}
            </span>
          </div>
          <input
            id={`${idPrefix}ambient-fade`}
            type="range"
            min={300}
            max={2500}
            step={100}
            disabled={!fadeUnlocked}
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
            {visibleUnlocked.length} / {maxVisibleSlots}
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
                    const soundId = `sound:${ch.id}`;
                    const isLocked = !unlocked(soundId);
                    const reqLvl = getUnlockLevelForItem(soundId);
                    const selected = !isLocked && visible.includes(ch.id);
                    const playing = !isLocked && (settings.ambientVolumes[ch.id] ?? 0) > 0.01;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        disabled={isLocked}
                        onClick={() => handleToggleChannel(ch.id)}
                        title={isLocked ? `Unlocks at Lv. ${reqLvl}` : ch.hint}
                        aria-pressed={selected}
                        data-testid={`${idPrefix}visible-chip-${ch.id}`}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                          isLocked
                            ? isGlass
                              ? 'bg-white/4 text-white/40 border border-white/8 opacity-70 cursor-not-allowed'
                              : 'bg-[var(--surface-subtle)]/40 text-[var(--text-muted)] border border-[var(--border)]/70 opacity-65 cursor-not-allowed'
                            : selected
                              ? isGlass
                                ? 'bg-white/22 text-white border border-white/30 cursor-pointer'
                                : 'bg-[var(--accent-focus-soft)] text-[var(--accent-focus)] border border-[var(--accent-focus)]/35 cursor-pointer'
                              : isGlass
                                ? 'bg-white/6 text-white/65 border border-white/10 hover:bg-white/14 hover:text-white cursor-pointer'
                                : 'bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer'
                        }`}
                      >
                        {selected && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                        <span>{ch.label}</span>
                        <RegistryLevelPill
                          registryId={soundId}
                          locked={isLocked}
                          demoMode={demoMode}
                          glass={isGlass}
                        />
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
