import test from 'node:test';
import assert from 'node:assert/strict';
import { isEditableTarget, resolveGlobalShortcut, type GlobalShortcutState } from './shortcuts.ts';
import {
  UNLOCK_REGISTRY,
  computeJourneyProgress,
  deriveLevelFromXp,
  getRegistryItemsForLevel,
  getTotalXpForLevel,
  getXpSpanForLevel,
  isItemUnlocked,
  type UnlockRegistryItem,
} from './journey.ts';
import { buildSessionsCsv, parseImportedDeskJson } from './stats.ts';
import { shouldShowGuestBackupNudge } from './welcomePrefs.ts';
import { loadDeskData, loadTimerRuntime } from './storage.ts';
import { calculateRemainingFromEnd } from './timer.ts';
import {
  createZeroAmbientVolumes,
  normalizeAmbientVolumes,
  normalizeVisibleAmbientChannels,
  SOUNDSCAPE_PRESETS,
} from '../types/desk.ts';

function baseState(overrides: Partial<GlobalShortcutState> = {}): GlobalShortcutState {
  return {
    paletteOpen: false,
    hasOpenOverlay: false,
    mode: 'focus',
    soundscapeUnlocked: true,
    commandPaletteUnlocked: true,
    zenUnlocked: true,
    ...overrides,
  };
}

test('M shortcut toggles mute globally outside editable controls and ignores modifiers/repeats', () => {
  assert.deepEqual(resolveGlobalShortcut({ key: 'm' }, baseState()), { type: 'toggleMute' });
  assert.deepEqual(resolveGlobalShortcut({ key: 'M' }, baseState()), { type: 'toggleMute' });

  // Ignored when soundscape locked
  assert.deepEqual(
    resolveGlobalShortcut({ key: 'm' }, baseState({ soundscapeUnlocked: false })),
    { type: 'none' },
  );

  // Ignored on OS key repeat so holding M never chatters mute
  assert.deepEqual(resolveGlobalShortcut({ key: 'm', repeat: true }, baseState()), {
    type: 'none',
  });

  // Ignored on Ctrl/Cmd/Alt+M
  assert.deepEqual(resolveGlobalShortcut({ key: 'm', ctrlKey: true }, baseState()), {
    type: 'none',
  });
  assert.deepEqual(resolveGlobalShortcut({ key: 'm', metaKey: true }, baseState()), {
    type: 'none',
  });
  assert.deepEqual(resolveGlobalShortcut({ key: 'm', altKey: true }, baseState()), {
    type: 'none',
  });
});

test('M, Space, and single-key shortcuts are ignored inside inputs, textareas, contenteditable, and Command Palette', () => {
  const targets = [
    { tagName: 'INPUT' },
    { tagName: 'TEXTAREA' },
    { tagName: 'SELECT' },
    { tagName: 'DIV', isContentEditable: true },
    { tagName: 'DIV', getAttribute: (n: string) => (n === 'contenteditable' ? 'true' : null) },
    { tagName: 'DIV', getAttribute: (n: string) => (n === 'role' ? 'textbox' : null) },
    {
      tagName: 'SPAN',
      closest: (sel: string) => (sel.includes('command-palette') ? {} : null),
    },
  ];

  for (const target of targets) {
    assert.equal(isEditableTarget(target), true);
    assert.deepEqual(resolveGlobalShortcut({ key: 'm', target }, baseState()), { type: 'none' });
    assert.deepEqual(resolveGlobalShortcut({ key: ' ', code: 'Space', target }, baseState()), {
      type: 'none',
    });
    assert.deepEqual(resolveGlobalShortcut({ key: 'r', target }, baseState()), { type: 'none' });
    assert.deepEqual(resolveGlobalShortcut({ key: 'z', target }, baseState()), { type: 'none' });
  }

  // Also ignored when paletteOpen is true
  assert.deepEqual(resolveGlobalShortcut({ key: 'm' }, baseState({ paletteOpen: true })), {
    type: 'none',
  });
  assert.deepEqual(
    resolveGlobalShortcut({ key: ' ', code: 'Space' }, baseState({ paletteOpen: true })),
    { type: 'none' },
  );

  // Non-text inputs (e.g. Soundscape volume slider, checkbox) MUST allow M and Space!
  for (const nonText of [
    { tagName: 'INPUT', type: 'range' },
    { tagName: 'INPUT', type: 'checkbox' },
    { tagName: 'INPUT', type: 'radio' },
  ]) {
    assert.equal(isEditableTarget(nonText), false);
    assert.deepEqual(resolveGlobalShortcut({ key: 'm', target: nonText }, baseState()), {
      type: 'toggleMute',
    });
    assert.deepEqual(
      resolveGlobalShortcut({ key: ' ', code: 'Space', target: nonText }, baseState()),
      { type: 'toggleRun' },
    );
  }

  // Cmd/Ctrl+K STILL intercepts even inside inputs (and respects Lv. 10 lock)
  assert.deepEqual(
    resolveGlobalShortcut(
      { key: 'k', code: 'KeyK', ctrlKey: true, target: { tagName: 'INPUT' } },
      baseState({ commandPaletteUnlocked: true }),
    ),
    { type: 'togglePalette' },
  );
  assert.deepEqual(
    resolveGlobalShortcut(
      { key: 'k', code: 'KeyK', metaKey: true, target: { tagName: 'TEXTAREA' } },
      baseState({ commandPaletteUnlocked: false }),
    ),
    { type: 'paletteLocked' },
  );
});

test('uncapped progression spans Lv. 1 -> 12 -> 25 -> 100 with strictly increasing spans and retroactive Lv. 6 gift for Lv. 15', () => {
  for (let level = 2; level <= 100; level++) {
    assert.ok(
      getXpSpanForLevel(level) > getXpSpanForLevel(level - 1),
      `XP span at Lv. ${level} must exceed Lv. ${level - 1}`,
    );
    assert.ok(getTotalXpForLevel(level) > getTotalXpForLevel(level - 1));
  }

  for (const level of [1, 12, 25, 100]) {
    const exactXp = getTotalXpForLevel(level);
    const derived = deriveLevelFromXp(exactXp);
    assert.equal(derived.currentLevel, level);
    assert.equal(derived.xpIntoLevel, 0);
  }

  // Negative, NaN, Infinity XP guard
  assert.equal(deriveLevelFromXp(-500).currentLevel, 1);
  assert.equal(deriveLevelFromXp(Number.NaN).currentLevel, 1);
  assert.equal(deriveLevelFromXp(Number.POSITIVE_INFINITY).currentLevel, 1);

  // Multi-level XP jump (Lv. 1 -> Lv. 15 in one stored XP leap)
  const lv15 = computeJourneyProgress([], false, getTotalXpForLevel(15));
  assert.equal(lv15.currentLevel.level, 15);
  assert.equal(lv15.unlockedAll, true);

  // Simulate adding a retroactive gift at Lv. 6 — Lv. 15 receives it automatically with zero migration
  const gift: UnlockRegistryItem = {
    id: 'sound:bamboo-rain',
    type: 'sound',
    unlockLevel: 6,
    label: 'Bamboo Rain',
    description: 'Retroactive gift test item.',
  };
  const extendedRegistry = [...UNLOCK_REGISTRY, gift];
  assert.equal(
    getRegistryItemsForLevel(6, extendedRegistry).some((item) => item.id === gift.id),
    true,
  );
  assert.equal(lv15.currentLevel.level >= gift.unlockLevel, true);
  assert.equal(computeJourneyProgress([], false, getTotalXpForLevel(5)).currentLevel.level >= gift.unlockLevel, false);
});

test('locked item guards hold strictly below required levels across presets, chimes, themes, and backdrops', () => {
  const lv1 = computeJourneyProgress([], false, 0);
  assert.equal(isItemUnlocked(lv1, 'theme:light'), true);
  assert.equal(isItemUnlocked(lv1, 'theme:paper'), false);
  assert.equal(isItemUnlocked(lv1, 'theme:dark'), false);
  assert.equal(isItemUnlocked(lv1, 'chime:bowl'), true);
  assert.equal(isItemUnlocked(lv1, 'chime:bell'), false);
  assert.equal(isItemUnlocked(lv1, 'backdrop:minimal'), true);
  assert.equal(isItemUnlocked(lv1, 'backdrop:morning'), false);
  for (const preset of SOUNDSCAPE_PRESETS) {
    assert.equal(isItemUnlocked(lv1, `preset:${preset.id}`), false);
  }

  const lv5 = computeJourneyProgress([], false, getTotalXpForLevel(5));
  assert.equal(isItemUnlocked(lv5, 'theme:paper'), true);
  assert.equal(isItemUnlocked(lv5, 'theme:dark'), false);
  assert.equal(isItemUnlocked(lv5, 'preset:cozy-cabin'), true);
  assert.equal(isItemUnlocked(lv5, 'preset:ocean-breath'), false);
});

test('audio volume normalization, mute edge cases, and timer boundaries stay NaN-free', () => {
  const zero = createZeroAmbientVolumes();
  assert.equal(Object.values(zero).every((v) => v === 0), true);

  const normalized = normalizeAmbientVolumes({
    rain: 1.8,
    brown: -0.4,
    wind: Number.NaN,
    fireplace: Number.POSITIVE_INFINITY,
  } as Record<string, number>);
  assert.equal(normalized.rain, 1);
  assert.equal(normalized.brown, 0);
  assert.equal(normalized.wind, 0);
  assert.equal(normalized.fireplace, 0);

  const visible = normalizeVisibleAmbientChannels(['rain', 'rain', 'invalid' as never]);
  assert.equal(visible.length, 6);
  assert.equal(new Set(visible).size, 6);

  // Remaining seconds floors at 0 even when endTimestampMs is far in the past
  assert.equal(calculateRemainingFromEnd(Date.now() - 60_000, Date.now()), 0);
});

test('CSV export neutralizes special chars/quotes and JSON import rejects corrupted/malformed input', () => {
  const xssTitle = '<script>alert("xss")</script>, "quoted" 🎯';
  const csv = buildSessionsCsv([
    {
      id: 's1',
      mode: 'focus',
      durationMinutes: 25,
      completedAt: '2026-12-19T12:00:00.000Z',
      taskId: 't1',
      taskTitle: xssTitle,
      category: 'Study',
      reflection: 'Line1\nLine2',
    },
  ]);
  assert.ok(csv.includes('"<script>alert(""xss"")</script>, ""quoted"" 🎯"'));

  assert.equal(parseImportedDeskJson('not-json'), null);
  assert.equal(parseImportedDeskJson('{}'), null);
  assert.equal(parseImportedDeskJson('{"tasks":"bad"}'), null);
});

test('corrupted localStorage recovers gracefully without crashing', () => {
  const origWindow = (globalThis as { window?: unknown }).window;
  const store = new Map<string, string>([
    ['stilldesk_state_v1', '{broken json!!!'],
    ['stilldesk_timer_v1', '{"mode":"bogus","totalSeconds":-99,"remainingSeconds":"NaN"}'],
  ]);
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
    sessionStorage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    },
  };
  try {
    const desk = loadDeskData();
    assert.deepEqual(desk.tasks, []);
    assert.deepEqual(desk.sessions, []);
    assert.deepEqual(desk.notes, []);

    const timer = loadTimerRuntime(1500);
    assert.equal(timer.mode, 'focus');
    assert.equal(timer.totalSeconds, 60);
    assert.equal(timer.remainingSeconds, 60);
    assert.equal(timer.isRunning, false);

    store.set('stilldesk_timer_v1', '{"mode":"bogus","totalSeconds":"bad","remainingSeconds":"NaN"}');
    const timer2 = loadTimerRuntime(1500);
    assert.equal(timer2.mode, 'focus');
    assert.equal(timer2.totalSeconds, 1500);
    assert.equal(timer2.remainingSeconds, 1500);

    // Also recover from NaN settings cleanly
    store.set(
      'stilldesk_state_v1',
      JSON.stringify({ tasks: [], settings: { ambientWarmth: null, ambientFadeMs: -500 } }),
    );
    const desk2 = loadDeskData();
    assert.ok(Number.isFinite(desk2.settings.ambientWarmth));
    assert.ok((desk2.settings.ambientFadeMs ?? 0) >= 150);
  } finally {
    (globalThis as { window?: unknown }).window = origWindow;
  }
});

test('guest backup nudge triggers only at Lv. 5+ for real Guests, never in Demo or signed-in accounts', () => {
  assert.equal(
    shouldShowGuestBackupNudge({
      isSignedIn: false,
      isDemoMode: false,
      currentLevel: 4,
      dismissed: false,
    }),
    false,
  );
  assert.equal(
    shouldShowGuestBackupNudge({
      isSignedIn: false,
      isDemoMode: false,
      currentLevel: 5,
      dismissed: false,
    }),
    true,
  );
  assert.equal(
    shouldShowGuestBackupNudge({
      isSignedIn: false,
      isDemoMode: true,
      currentLevel: 12,
      dismissed: false,
    }),
    false,
  );
  assert.equal(
    shouldShowGuestBackupNudge({
      isSignedIn: true,
      isDemoMode: false,
      currentLevel: 12,
      dismissed: false,
    }),
    false,
  );
});
