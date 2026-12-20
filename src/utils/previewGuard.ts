import type { AppView, DeskData, TimerMode } from '../types/desk';

export const READ_ONLY_PREVIEW_NOTICE =
  'Example Overview is read-only — return to your desk to use this.';

export interface SavedRealDeskSnapshot {
  desk: DeskData;
  activeView: AppView;
  mode: TimerMode;
  totalSeconds: number;
  remainingSeconds: number;
  elapsedSeconds: number;
  cycleCount: number;
  isRunning: boolean;
  endTimestampMs: number | null;
  flowStartTimestampMs: number | null;
  realLevel: number;
  hasRealProgress: boolean;
}

/**
 * Produces an isolated deep clone of a desk snapshot so mutations in any
 * preview/example state can never alias or contaminate the user's real desk.
 */
export function cloneDeskSnapshot(desk: DeskData): DeskData {
  if (typeof structuredClone === 'function') {
    return structuredClone(desk);
  }
  return JSON.parse(JSON.stringify(desk)) as DeskData;
}

/**
 * Server persistence (PUT /api/desk) must NEVER run while previewing the
 * read-only Example Overview, before hydration finishes, or during snapshot
 * application/restore.
 */
export function shouldSyncToServer(params: {
  isSignedIn: boolean;
  isHydrated: boolean;
  suppressSync: boolean;
  isPreviewMode: boolean;
}): boolean {
  return (
    params.isSignedIn &&
    params.isHydrated &&
    !params.suppressSync &&
    !params.isPreviewMode
  );
}

/**
 * Local Guest persistence (localStorage) must NEVER run while previewing the
 * read-only Example Overview, before auth check completes, or while signed in.
 */
export function shouldPersistLocally(params: {
  authChecked: boolean;
  isSignedIn: boolean;
  isPreviewMode: boolean;
}): boolean {
  return params.authChecked && !params.isSignedIn && !params.isPreviewMode;
}

/**
 * Returns true if the desk contains any user-created progress or history.
 */
export function hasDeskProgress(desk: DeskData): boolean {
  return (
    desk.tasks.length > 0 ||
    desk.sessions.length > 0 ||
    desk.notes.length > 0 ||
    desk.scratchpad.length > 0 ||
    (desk.totalXp ?? 0) > 0
  );
}
