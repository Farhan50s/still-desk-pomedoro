import { X } from 'lucide-react';
import type { AmbientChannelId, ChimeTone, DeskSettings } from '../types/desk';
import type { JourneyProgress } from '../utils/journey';
import { AmbientMixer } from './AmbientMixer';

interface SoundscapeDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: DeskSettings;
  journey?: JourneyProgress;
  demoMode?: boolean;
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
  journey,
  demoMode = false,
  onChangeAmbientVolume,
  onToggleAmbientMute,
  onResetAmbient,
  onPreviewChime,
  onUpdateSettings,
}: SoundscapeDrawerProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Soundscape controls"
      className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end justify-center bg-black/35 backdrop-blur-xs"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="animate-sheet-up md:animate-none w-full md:max-w-[380px] max-h-[82vh] md:max-h-none md:h-full overflow-y-auto rounded-t-3xl md:rounded-t-none md:rounded-l-3xl border-t md:border-t-0 md:border-l border-[var(--border)] bg-[var(--canvas)] p-4 md:p-6 pb-safe shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)] md:hidden" aria-hidden="true" />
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
          journey={journey}
          demoMode={demoMode}
          onChangeAmbientVolume={onChangeAmbientVolume}
          onToggleAmbientMute={onToggleAmbientMute}
          onResetAmbient={onResetAmbient}
          onPreviewChime={onPreviewChime}
          onUpdateSettings={onUpdateSettings}
        />
      </div>
    </div>
  );
}
