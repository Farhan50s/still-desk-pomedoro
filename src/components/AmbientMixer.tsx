import { useState } from 'react';
import { Volume2, VolumeX, BellRing, Clock, Settings2 } from 'lucide-react';
import {
  AMBIENT_CHANNELS,
  CHIME_OPTIONS,
  normalizeVisibleAmbientChannels,
  type AmbientChannelId,
  type ChimeTone,
  type DeskSettings,
} from '../types/desk';
import {
  getUnlockLevelForItem,
  isItemUnlocked,
  type JourneyProgress,
} from '../utils/journey';

import { NewFeatureTag } from './NewFeatureTag';
import { DemoUnlockBadge } from './DemoUnlockBadge';
import { SoundscapeSettingsPanel } from './SoundscapeSettingsPanel';

interface AmbientMixerProps {
  settings: DeskSettings;
  journey?: JourneyProgress;
  onChangeAmbientVolume: (id: AmbientChannelId, volume: number) => void;
  onToggleAmbientMute: () => void;
  onResetAmbient: () => void;
  onPreviewChime: (tone: ChimeTone) => void;
  onUpdateSettings: (partial: Partial<DeskSettings>) => void;
  idPrefix?: string;
  hideTitle?: boolean;
  isNew?: boolean;
  demoMode?: boolean;
}

export function AmbientMixer({
  settings,
  journey,
  onChangeAmbientVolume,
  onToggleAmbientMute,
  onResetAmbient,
  onPreviewChime,
  onUpdateSettings,
  idPrefix = '',
  hideTitle = false,
  isNew = false,
  demoMode = false,
}: AmbientMixerProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);

  const unlocked = (id: string) => (journey ? isItemUnlocked(journey, id) : true);

  const activeCount = Object.entries(settings.ambientVolumes).filter(
    ([id, v]) => v > 0.01 && unlocked(`sound:${id}`),
  ).length;

  const visibleIds = normalizeVisibleAmbientChannels(settings.visibleAmbientChannels);
  const visibleChannels = visibleIds
    .filter((id) => unlocked(`sound:${id}`))
    .map((id) => AMBIENT_CHANNELS.find((ch) => ch.id === id))
    .filter((ch): ch is (typeof AMBIENT_CHANNELS)[number] => Boolean(ch));

  return (
    <section
      aria-label="Sound and ambience"
      className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6"
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          {!hideTitle && (
            <h2 className="inline-flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
              <span>Soundscape</span>
              <DemoUnlockBadge feature="soundscape" show={demoMode} compact />
              {isNew && !demoMode && <NewFeatureTag compact />}
            </h2>
          )}
          <p className={`${hideTitle ? '' : 'mt-0.5 '}text-xs text-[var(--text-secondary)]`}>
            {settingsOpen
              ? 'Presets, tone warmth & visible sounds'
              : settings.ambientMuted
                ? 'Ambient audio muted'
                : activeCount > 0
                  ? `${activeCount} layer${activeCount === 1 ? '' : 's'} active`
                  : 'Synthesized live via Web Audio'}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {activeCount > 0 && !settingsOpen && (
            <button
              type="button"
              onClick={onResetAmbient}
              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Silence
            </button>
          )}
          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-label={settingsOpen ? 'Close soundscape settings' : 'Customize soundscape'}
            aria-expanded={settingsOpen}
            title="Soundscape settings"
            data-testid={`${idPrefix}soundscape-settings-toggle`}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-xl transition-colors cursor-pointer ${
              settingsOpen
                ? 'bg-[var(--accent-focus-soft)] text-[var(--accent-focus)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Settings2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToggleAmbientMute}
            aria-label={settings.ambientMuted ? 'Unmute ambient audio' : 'Mute ambient audio'}
            title={settings.ambientMuted ? 'Unmute ambient audio (M)' : 'Mute ambient audio (M)'}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-xl transition-colors cursor-pointer ${
              settings.ambientMuted
                ? 'bg-[var(--surface-subtle)] text-[var(--text-muted)]'
                : 'bg-[var(--accent-focus-soft)] text-[var(--accent-focus)]'
            }`}
          >
            {settings.ambientMuted ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {settingsOpen ? (
        <div className="mt-5 border-t border-[var(--border)] pt-4">
          <SoundscapeSettingsPanel
            settings={settings}
            journey={journey}
            demoMode={demoMode}
            onUpdateSettings={onUpdateSettings}
            idPrefix={idPrefix}
          />
        </div>
      ) : (
        <>
          {/* Customizable procedural ambient sliders (unlocked only on main desk) */}
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {visibleChannels.map((channel) => {
              const val = settings.ambientVolumes[channel.id] ?? 0;
              const pct = Math.round(val * 100);
              return (
                <div key={channel.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label
                      htmlFor={`${idPrefix}ambient-${channel.id}`}
                      className={`font-medium transition-colors ${
                        pct > 0 && !settings.ambientMuted
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {channel.label}
                    </label>
                    <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      {pct}%
                    </span>
                  </div>
                  <input
                    id={`${idPrefix}ambient-${channel.id}`}
                    type="range"
                    min={0}
                    max={100}
                    step={2}
                    value={pct}
                    onChange={(e) =>
                      onChangeAmbientVolume(channel.id, Number(e.target.value) / 100)
                    }
                    className="calm-slider"
                  />
                </div>
              );
            })}
          </div>

          {/* Soft chime & tick cues */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
            <div className="flex items-center gap-2">
              <label htmlFor={`${idPrefix}quick-chime-select`} className="text-xs text-[var(--text-secondary)]">
                Chime
              </label>
              <select
                id={`${idPrefix}quick-chime-select`}
                value={settings.chimeTone}
                onChange={(e) => {
                  const tone = e.target.value as ChimeTone;
                  if (!unlocked(`chime:${tone}`)) return;
                  onUpdateSettings({ chimeTone: tone });
                  onPreviewChime(tone);
                }}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
              >
                {CHIME_OPTIONS.map((opt) => {
                  const isLocked = !unlocked(`chime:${opt.id}`);
                  const reqLvl = getUnlockLevelForItem(`chime:${opt.id}`);
                  return (
                    <option key={opt.id} value={opt.id} disabled={isLocked}>
                      {isLocked ? `${opt.label} (Lv. ${reqLvl})` : opt.label}
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                onClick={() => onPreviewChime(settings.chimeTone)}
                aria-label="Preview chime sound"
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--accent-focus)] hover:bg-[var(--accent-focus-soft)] transition-colors cursor-pointer"
              >
                <BellRing className="h-3.5 w-3.5" />
                <span>Test</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onUpdateSettings({ tickEnabled: !settings.tickEnabled })}
              aria-pressed={settings.tickEnabled}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                settings.tickEnabled
                  ? 'bg-[var(--accent-focus-soft)] text-[var(--accent-focus)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>Soft tick {settings.tickEnabled ? 'on' : 'off'}</span>
            </button>
          </div>
        </>
      )}
    </section>
  );
}
