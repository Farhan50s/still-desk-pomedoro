import { Volume2, VolumeX, X, SlidersHorizontal } from 'lucide-react';
import type { AmbientChannelId, ChimeTone, DeskSettings } from '../types/desk';
import { AmbientMixer } from './AmbientMixer';

interface SoundscapeDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: DeskSettings;
  onChangeAmbientVolume: (id: AmbientChannelId, volume: number) => void;
  onToggleAmbientMute: () => void;
  onResetAmbient: () => void;
  onPreviewChime: (tone: ChimeTone) => void;
  onUpdateSettings: (partial: Partial<DeskSettings>) => void;
}

export function SoundscapeDrawer({
  open,
  onOpenChange,
  settings,
  onChangeAmbientVolume,
  onToggleAmbientMute,
  onResetAmbient,
  onPreviewChime,
  onUpdateSettings,
}: SoundscapeDrawerProps) {
  const activeCount = Object.values(settings.ambientVolumes).filter(
    (v) => v > 0.01,
  ).length;
  const isPlaying = !settings.ambientMuted && activeCount > 0;

  return (
    <>
      {/* Compact floating Soundscape pill above mobile bottom nav */}
      <div className="fixed right-4 bottom-nav-offset z-30 md:hidden flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleAmbientMute}
          aria-label={settings.ambientMuted ? 'Unmute ambient sound' : 'Mute ambient sound'}
          className={`flex h-10 w-10 items-center justify-center rounded-full border shadow-md backdrop-blur-md transition-colors cursor-pointer ${
            isPlaying
              ? 'border-[var(--accent-focus)]/30 bg-[var(--accent-focus)] text-white dark:text-[#0f1714]'
              : 'border-[var(--border)] bg-[var(--surface)]/95 text-[var(--text-secondary)]'
          }`}
        >
          {settings.ambientMuted ? (
            <VolumeX className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onOpenChange(true)}
          aria-label="Open soundscape mixer"
          aria-expanded={open}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-3.5 text-xs font-medium text-[var(--text-primary)] shadow-md backdrop-blur-md active:scale-[0.98] transition-transform cursor-pointer"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
          <span className="tabular-nums">
            {settings.ambientMuted
              ? 'Muted'
              : activeCount > 0
                ? `Sound · ${activeCount}`
                : 'Sound'}
          </span>
        </button>
      </div>

      {/* Slide-up bottom drawer */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Soundscape controls"
          className="fixed inset-0 z-50 md:hidden flex items-end justify-center bg-black/40 backdrop-blur-xs"
          onClick={() => onOpenChange(false)}
        >
          <div
            className="animate-sheet-up w-full max-h-[82vh] overflow-y-auto rounded-t-3xl border-t border-[var(--border)] bg-[var(--canvas)] p-4 pb-safe shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)]" aria-hidden="true" />
            <div className="mb-3 flex items-center justify-between px-2">
              <span
                className="text-lg font-medium text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Soundscape
              </span>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close soundscape drawer"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <AmbientMixer
              idPrefix="drawer-"
              hideTitle
              settings={settings}
              onChangeAmbientVolume={onChangeAmbientVolume}
              onToggleAmbientMute={onToggleAmbientMute}
              onResetAmbient={onResetAmbient}
              onPreviewChime={onPreviewChime}
              onUpdateSettings={onUpdateSettings}
            />
          </div>
        </div>
      )}
    </>
  );
}
