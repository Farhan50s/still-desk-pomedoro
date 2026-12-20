import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { DEFAULT_SETTINGS, ZEN_BACKDROPS, type FocusSession } from '../types/desk.ts';
import { createEmptyDeskData } from './seedData.ts';
import { computeHourlyDistribution, formatHourLabel } from './stats.ts';
import {
  clearQueuedDeskSync,
  enqueueDeskSync,
  flushQueuedDeskSync,
  getSyncQueueStorageKey,
  readQueuedDeskSync,
  type StorageLike,
} from './offlineSyncQueue.ts';
import { clearStoredDeskData } from './storage.ts';
import {
  getFeatureUnlockLevel,
  getFeatureUnlockTooltip,
} from './journey.ts';
import {
  GUEST_BACKUP_NUDGE_LEVEL,
  dismissGuestBackupNudge,
  isGuestBackupNudgeDismissed,
  readWelcomeChoice,
  saveWelcomeChoice,
  shouldShowGuestBackupNudge,
} from './welcomePrefs.ts';

function createMemoryStorage(): StorageLike & {
  length: number;
  key(index: number): string | null;
  dump(): Record<string, string>;
} {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(k: string) {
      return map.has(k) ? map.get(k)! : null;
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
    removeItem(k: string) {
      map.delete(k);
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

function makeLocalIso(hour: number, minute = 15): string {
  const dt = new Date(2026, 11, 19, hour, minute, 0, 0);
  return dt.toISOString();
}

test('computeHourlyDistribution handles empty sessions and ignores breaks', () => {
  const empty = computeHourlyDistribution([]);
  assert.equal(empty.buckets.length, 24);
  assert.equal(empty.totalMinutes, 0);
  assert.equal(empty.peakHour, null);
  assert.equal(empty.peakWindowLabel, null);

  const breakOnly: FocusSession[] = [
    {
      id: 'b1',
      mode: 'shortBreak',
      durationMinutes: 5,
      completedAt: makeLocalIso(10),
      taskId: null,
      taskTitle: 'Break',
      category: 'General',
      reflection: '',
    },
  ];
  const res = computeHourlyDistribution(breakOnly);
  assert.equal(res.totalMinutes, 0);
  assert.equal(res.peakHour, null);
});

test('computeHourlyDistribution finds peak hour, intensity, and 2-hour sweet spot', () => {
  const sessions: FocusSession[] = [
    {
      id: 's1',
      mode: 'focus',
      durationMinutes: 25,
      completedAt: makeLocalIso(9),
      taskId: null,
      taskTitle: 'Morning write',
      category: 'Writing',
      reflection: '',
    },
    {
      id: 's2',
      mode: 'focus',
      durationMinutes: 50,
      completedAt: makeLocalIso(10),
      taskId: null,
      taskTitle: 'Deep block',
      category: 'Deep Work',
      reflection: '',
    },
    {
      id: 's3',
      mode: 'flowtime',
      durationMinutes: 25,
      completedAt: makeLocalIso(15),
      taskId: null,
      taskTitle: 'Reading',
      category: 'Reading',
      reflection: '',
    },
  ];

  const dist = computeHourlyDistribution(sessions);
  assert.equal(dist.totalMinutes, 100);
  assert.equal(dist.maxMinutes, 50);
  assert.equal(dist.peakHour, 10);
  assert.equal(dist.peakWindowLabel, '9 AM – 11 AM');
  assert.equal(dist.buckets[10].isPeak, true);
  assert.equal(dist.buckets[10].intensity, 1);
  assert.equal(dist.buckets[9].intensity, 0.5);
  assert.equal(formatHourLabel(0, 'short'), '12a');
  assert.equal(formatHourLabel(12, 'full'), '12 PM');
});

test('ZEN_BACKDROPS reference production /images assets that exist in public/images', () => {
  for (const bg of ZEN_BACKDROPS) {
    if (!bg.src) continue;
    assert.ok(bg.src.startsWith('/images/'), `Expected /images/ path, got ${bg.src}`);
    assert.equal(bg.src.includes('/src/assets/'), false);
    const fullPath = path.resolve(process.cwd(), 'public', bg.src.slice(1));
    assert.equal(fs.existsSync(fullPath), true, `Missing backdrop file: ${fullPath}`);
  }
});

test('offlineSyncQueue coalesces per user, enforces userId isolation, and flushes safely', async () => {
  const storage = createMemoryStorage();
  const baseDesk = createEmptyDeskData(DEFAULT_SETTINGS);
  const payloadA = {
    activeView: 'focus' as const,
    timer: {
      mode: 'focus' as const,
      totalSeconds: 1500,
      remainingSeconds: 1200,
      isRunning: false,
      cycleCount: 1,
      endTimestampMs: null,
    },
    desk: { ...baseDesk, activeTaskId: 't1' },
  };
  const payloadB = {
    ...payloadA,
    desk: { ...baseDesk, activeTaskId: 't2' },
  };

  enqueueDeskSync('user-a', 'client-1', payloadA, storage);
  enqueueDeskSync('user-a', 'client-1', payloadB, storage);

  // Coalesced to latest payload
  const readA = readQueuedDeskSync('user-a', storage);
  assert.equal(readA?.payload.desk.activeTaskId, 't2');
  // Strict user isolation
  assert.equal(readQueuedDeskSync('user-b', storage), null);

  // Network failure retains queue and increments attempts
  const retryRes = await flushQueuedDeskSync({
    userId: 'user-a',
    storage,
    fetchImpl: async () => {
      throw new Error('offline');
    },
  });
  assert.equal(retryRes, 'retry');
  assert.equal(readQueuedDeskSync('user-a', storage)?.attempts, 1);

  // 500 error also retains queue
  const serverErrRes = await flushQueuedDeskSync({
    userId: 'user-a',
    storage,
    fetchImpl: async () => new Response('fail', { status: 500 }),
  });
  assert.equal(serverErrRes, 'retry');
  assert.equal(readQueuedDeskSync('user-a', storage)?.attempts, 2);

  // Successful replay clears queue
  let sentClientId = '';
  const okRes = await flushQueuedDeskSync({
    userId: 'user-a',
    storage,
    fetchImpl: async (_url, init) => {
      sentClientId = (init?.headers as Record<string, string>)['X-Client-Id'] ?? '';
      return new Response('{}', { status: 200 });
    },
  });
  assert.equal(okRes, 'flushed');
  assert.equal(sentClientId, 'client-1');
  assert.equal(readQueuedDeskSync('user-a', storage), null);

  // Auth error clears queue so we never loop retrying stale sessions
  enqueueDeskSync('user-a', 'client-2', payloadA, storage);
  const authRes = await flushQueuedDeskSync({
    userId: 'user-a',
    storage,
    fetchImpl: async () => new Response('{}', { status: 401 }),
  });
  assert.equal(authRes, 'auth_error');
  assert.equal(readQueuedDeskSync('user-a', storage), null);
  clearQueuedDeskSync('user-a', storage);
});

test('clearStoredDeskData preserves only explicitly requested queue key on reload', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const local = createMemoryStorage();
  const session = createMemoryStorage();
  const keepKey = getSyncQueueStorageKey('user-a');
  const otherKey = getSyncQueueStorageKey('user-b');
  local.setItem('stilldesk_state_v1', '{}');
  local.setItem('stilldesk_timer_v1', '{}');
  local.setItem(keepKey, '{"userId":"user-a"}');
  local.setItem(otherKey, '{"userId":"user-b"}');
  local.setItem('other_app', 'ok');
  session.setItem('stilldesk_temp', '1');

  (globalThis as { window?: unknown }).window = { localStorage: local, sessionStorage: session };
  try {
    clearStoredDeskData([keepKey]);
    assert.deepEqual(Object.keys(local.dump()).sort(), ['other_app', keepKey].sort());
    assert.deepEqual(session.dump(), {});

    clearStoredDeskData();
    assert.deepEqual(local.dump(), { other_app: 'ok' });
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('welcome prompt choice and Level 5+ guest backup nudge behave predictably', () => {
  const storage = createMemoryStorage();
  assert.equal(readWelcomeChoice(storage), null);
  saveWelcomeChoice('demo', storage);
  assert.equal(readWelcomeChoice(storage), 'demo');
  saveWelcomeChoice('guest', storage);
  assert.equal(readWelcomeChoice(storage), 'guest');

  assert.equal(isGuestBackupNudgeDismissed(storage), false);
  assert.equal(
    shouldShowGuestBackupNudge({
      isSignedIn: false,
      isDemoMode: false,
      currentLevel: GUEST_BACKUP_NUDGE_LEVEL - 1,
      dismissed: false,
    }),
    false,
  );
  assert.equal(
    shouldShowGuestBackupNudge({
      isSignedIn: false,
      isDemoMode: false,
      currentLevel: GUEST_BACKUP_NUDGE_LEVEL,
      dismissed: false,
    }),
    true,
  );
  assert.equal(
    shouldShowGuestBackupNudge({
      isSignedIn: false,
      isDemoMode: true,
      currentLevel: 8,
      dismissed: false,
    }),
    false,
  );
  assert.equal(
    shouldShowGuestBackupNudge({
      isSignedIn: true,
      isDemoMode: false,
      currentLevel: 8,
      dismissed: false,
    }),
    false,
  );

  dismissGuestBackupNudge(storage);
  assert.equal(isGuestBackupNudgeDismissed(storage), true);
  assert.equal(
    shouldShowGuestBackupNudge({
      isSignedIn: false,
      isDemoMode: false,
      currentLevel: 7,
      dismissed: true,
    }),
    false,
  );
});

test('getFeatureUnlockLevel and getFeatureUnlockTooltip map features to exact Journey levels', () => {
  assert.equal(getFeatureUnlockLevel('timer')?.level, 1);
  assert.equal(getFeatureUnlockLevel('scratchpad')?.level, 1);
  assert.equal(getFeatureUnlockLevel('soundscape')?.level, 1);
  assert.equal(getFeatureUnlockLevel('tasks')?.level, 2);
  assert.equal(getFeatureUnlockLevel('soundDrawer')?.level, 3);
  assert.equal(getFeatureUnlockLevel('zen')?.level, 4);
  assert.equal(getFeatureUnlockLevel('miniTimer')?.level, 5);
  assert.equal(getFeatureUnlockLevel('flowtime')?.level, 6);
  assert.equal(getFeatureUnlockLevel('tags')?.level, 7);
  assert.equal(getFeatureUnlockLevel('notes')?.level, 8);
  assert.equal(getFeatureUnlockLevel('insights')?.level, 9);
  assert.equal(getFeatureUnlockLevel('commandPalette')?.level, 10);
  assert.equal(getFeatureUnlockLevel('breathing')?.level, 11);
  assert.equal(getFeatureUnlockLevel('mcp')?.level, 12);

  assert.equal(
    getFeatureUnlockTooltip('tasks'),
    'Unlocks at Level 2 (First Step) · 50 XP',
  );
  assert.equal(
    getFeatureUnlockTooltip('commandPalette'),
    'Unlocks at Level 10 (Quick Command) · 990 XP',
  );
  assert.equal(
    getFeatureUnlockTooltip('soundscape'),
    'Available from the start',
  );
});
