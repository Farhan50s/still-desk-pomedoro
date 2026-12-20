import type { AppView, DeskData, TimerMode } from '../types/desk.ts';

export const SYNC_QUEUE_KEY_PREFIX = 'stilldesk_sync_queue_v1:';

export interface QueuedDeskSyncPayload {
  activeView: AppView;
  timer: {
    mode: TimerMode;
    totalSeconds: number;
    remainingSeconds: number;
    isRunning: boolean;
    cycleCount: number;
    endTimestampMs: number | null;
  };
  desk: DeskData;
}

export interface QueuedDeskSyncRecord {
  userId: string;
  clientId: string;
  payload: QueuedDeskSyncPayload;
  queuedAt: number;
  attempts: number;
}

export type SyncFlushResult =
  | 'empty'
  | 'flushed'
  | 'retry'
  | 'auth_error'
  | 'rejected';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function getSyncQueueStorageKey(userId: string): string {
  return `${SYNC_QUEUE_KEY_PREFIX}${userId}`;
}

export function readQueuedDeskSync(
  userId: string,
  storage: StorageLike | null = getDefaultStorage(),
): QueuedDeskSyncRecord | null {
  if (!storage || !userId) return null;
  try {
    const raw = storage.getItem(getSyncQueueStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<QueuedDeskSyncRecord>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.userId !== userId ||
      !parsed.payload ||
      typeof parsed.payload !== 'object' ||
      !parsed.payload.desk ||
      typeof parsed.payload.timer !== 'object'
    ) {
      return null;
    }
    return {
      userId: parsed.userId,
      clientId: typeof parsed.clientId === 'string' ? parsed.clientId : 'offline-sync',
      payload: parsed.payload,
      queuedAt: typeof parsed.queuedAt === 'number' ? parsed.queuedAt : Date.now(),
      attempts: typeof parsed.attempts === 'number' ? parsed.attempts : 0,
    };
  } catch {
    return null;
  }
}

export function enqueueDeskSync(
  userId: string,
  clientId: string,
  payload: QueuedDeskSyncPayload,
  storage: StorageLike | null = getDefaultStorage(),
): QueuedDeskSyncRecord | null {
  if (!storage || !userId) return null;
  const previous = readQueuedDeskSync(userId, storage);
  const record: QueuedDeskSyncRecord = {
    userId,
    clientId,
    payload,
    queuedAt: Date.now(),
    attempts: previous?.attempts ?? 0,
  };
  try {
    storage.setItem(getSyncQueueStorageKey(userId), JSON.stringify(record));
    return record;
  } catch {
    return null;
  }
}

export function clearQueuedDeskSync(
  userId: string,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage || !userId) return;
  try {
    storage.removeItem(getSyncQueueStorageKey(userId));
  } catch {
    // Ignore storage removal errors gracefully
  }
}

export async function flushQueuedDeskSync(options: {
  userId: string;
  fetchImpl?: typeof fetch;
  storage?: StorageLike | null;
}): Promise<SyncFlushResult> {
  const storage = options.storage !== undefined ? options.storage : getDefaultStorage();
  const fetchImpl = options.fetchImpl ?? fetch;
  const record = readQueuedDeskSync(options.userId, storage);
  if (!record) return 'empty';

  try {
    const res = await fetchImpl('/api/desk', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Id': record.clientId,
        'X-Requested-With': 'Stilldesk',
      },
      body: JSON.stringify(record.payload),
    });

    if (res.ok) {
      clearQueuedDeskSync(options.userId, storage);
      return 'flushed';
    }

    if (res.status === 401 || res.status === 403) {
      clearQueuedDeskSync(options.userId, storage);
      return 'auth_error';
    }

    if (res.status >= 400 && res.status < 500) {
      clearQueuedDeskSync(options.userId, storage);
      return 'rejected';
    }

    // 5xx server error: keep queued for retry
    if (storage) {
      try {
        storage.setItem(
          getSyncQueueStorageKey(options.userId),
          JSON.stringify({ ...record, attempts: record.attempts + 1 }),
        );
      } catch {
        // Ignore storage failures
      }
    }
    return 'retry';
  } catch {
    // Network error: keep queued for retry on reconnect
    if (storage) {
      try {
        storage.setItem(
          getSyncQueueStorageKey(options.userId),
          JSON.stringify({ ...record, attempts: record.attempts + 1 }),
        );
      } catch {
        // Ignore storage failures
      }
    }
    return 'retry';
  }
}
