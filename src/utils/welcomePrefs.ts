export const WELCOME_CHOICE_KEY = 'stilldesk_welcome_choice_v1';
export const GUEST_BACKUP_DISMISSED_KEY = 'stilldesk_guest_backup_dismissed_v1';
export const GUEST_BACKUP_NUDGE_LEVEL = 5;

export type WelcomeChoice = 'guest' | 'auth' | 'demo' | 'dismissed';

interface StorageReader {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageReader | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readWelcomeChoice(
  storage: StorageReader | null = getDefaultStorage(),
): WelcomeChoice | null {
  if (!storage) return null;
  try {
    const val = storage.getItem(WELCOME_CHOICE_KEY);
    if (val === 'guest' || val === 'auth' || val === 'demo' || val === 'dismissed') {
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveWelcomeChoice(
  choice: WelcomeChoice,
  storage: StorageReader | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(WELCOME_CHOICE_KEY, choice);
  } catch {
    // Ignore storage failures gracefully
  }
}

export function isGuestBackupNudgeDismissed(
  storage: StorageReader | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(GUEST_BACKUP_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissGuestBackupNudge(
  storage: StorageReader | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(GUEST_BACKUP_DISMISSED_KEY, '1');
  } catch {
    // Ignore storage failures gracefully
  }
}

export function shouldShowGuestBackupNudge(params: {
  isSignedIn: boolean;
  isDemoMode: boolean;
  currentLevel: number;
  dismissed: boolean;
}): boolean {
  return (
    !params.isSignedIn &&
    !params.isDemoMode &&
    !params.dismissed &&
    params.currentLevel >= GUEST_BACKUP_NUDGE_LEVEL
  );
}
