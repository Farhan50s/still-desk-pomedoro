export interface ShortcutTargetLike {
  tagName?: string;
  type?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
  closest?: (selector: string) => unknown;
}

export interface ShortcutEventLike {
  key: string;
  code?: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  repeat?: boolean;
  target?: ShortcutTargetLike | null;
}

export interface GlobalShortcutState {
  paletteOpen: boolean;
  hasOpenOverlay: boolean;
  mode: 'focus' | 'shortBreak' | 'longBreak' | 'flowtime';
  soundscapeUnlocked: boolean;
  commandPaletteUnlocked: boolean;
  zenUnlocked: boolean;
}

export type GlobalShortcutAction =
  | { type: 'none' }
  | { type: 'togglePalette' }
  | { type: 'paletteLocked' }
  | { type: 'escape' }
  | { type: 'toggleRun' }
  | { type: 'reset' }
  | { type: 'skip' }
  | { type: 'selectMode'; mode: 'focus' | 'shortBreak' | 'longBreak' }
  | { type: 'toggleMute' }
  | { type: 'toggleZen' };

const NON_TEXT_INPUT_TYPES = new Set([
  'range',
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'color',
  'file',
]);

export function isEditableTarget(target: ShortcutTargetLike | null | undefined): boolean {
  if (!target) return false;
  const tag = (target.tagName ?? '').toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const inputType = (target.type ?? target.getAttribute?.('type') ?? 'text').toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(inputType);
  }
  if (target.isContentEditable) return true;
  const contentEditableAttr = target.getAttribute?.('contenteditable');
  if (contentEditableAttr === '' || contentEditableAttr === 'true') return true;
  const roleAttr = (target.getAttribute?.('role') ?? '').toLowerCase();
  if (roleAttr === 'textbox' || roleAttr === 'searchbox') return true;
  if (
    typeof target.closest === 'function' &&
    target.closest('[contenteditable="true"], [role="textbox"], [data-testid="command-palette"]')
  ) {
    return true;
  }
  return false;
}

export function resolveGlobalShortcut(
  event: ShortcutEventLike,
  state: GlobalShortcutState,
): GlobalShortcutAction {
  const keyLower = (event.key ?? '').toLowerCase();
  const hasPrimaryModifier = Boolean(event.metaKey || event.ctrlKey);
  const hasAlt = Boolean(event.altKey);
  const hasShift = Boolean(event.shiftKey);

  // Quick command palette: Cmd/Ctrl + K (always intercepts to prevent browser URL bar hijack)
  if (hasPrimaryModifier && !hasShift && !hasAlt && (keyLower === 'k' || event.code === 'KeyK')) {
    if (event.repeat) return { type: 'none' };
    return state.commandPaletteUnlocked ? { type: 'togglePalette' } : { type: 'paletteLocked' };
  }

  if (event.key === 'Escape') {
    if (state.paletteOpen || state.hasOpenOverlay) {
      return { type: 'escape' };
    }
    return { type: 'none' };
  }

  // Strictly ignore shortcuts inside Command Palette, text inputs, contenteditable, or modified combos
  if (state.paletteOpen || isEditableTarget(event.target) || hasPrimaryModifier || hasAlt) {
    return { type: 'none' };
  }

  if (event.code === 'Space' || event.key === ' ') {
    if (event.repeat) return { type: 'none' };
    return { type: 'toggleRun' };
  }

  if (keyLower === 'm') {
    if (event.repeat || !state.soundscapeUnlocked) return { type: 'none' };
    return { type: 'toggleMute' };
  }

  if (keyLower === 'r') {
    return event.repeat ? { type: 'none' } : { type: 'reset' };
  }

  if (keyLower === 's' && state.mode !== 'flowtime') {
    return event.repeat ? { type: 'none' } : { type: 'skip' };
  }

  if (event.key === '1') return { type: 'selectMode', mode: 'focus' };
  if (event.key === '2') return { type: 'selectMode', mode: 'shortBreak' };
  if (event.key === '3') return { type: 'selectMode', mode: 'longBreak' };

  if (keyLower === 'z' && state.zenUnlocked) {
    return event.repeat ? { type: 'none' } : { type: 'toggleZen' };
  }

  return { type: 'none' };
}
