import { X } from 'lucide-react';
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
  if (!open) return null;

  return (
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
  );
}
