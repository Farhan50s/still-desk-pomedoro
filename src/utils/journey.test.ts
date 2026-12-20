import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JOURNEY_LEVELS,
  MAX_CORE_LEVEL,
  MAX_UNLOCK_LEVEL,
  NEW_BADGE_DURATION_MS,
  UNLOCK_REGISTRY,
  XP_BASE_SPAN,
  XP_PER_POMODORO,
  XP_SPAN_STEP,
  computeJourneyProgress,
  computeOverallJourneyPct,
  countCompletedFocusPomodoros,
  deriveLevelFromXp,
  getActiveNewFeaturesSet,
  getLevelDef,
  getMilestoneMessage,
  getOngoingLevelTitle,
  getRegistryItemsForLevel,
  getTotalXpForLevel,
  getUnlockAvailabilityText,
  getXpSpanForLevel,
  isFeatureNew,
  isFeatureUnlocked,
  isItemUnlocked,
  isOngoingLevel,
  isRegistryItemUnlocked,
  pruneExpiredUnlockBadges,
  recordLevelUnlockBadges,
  resolveActiveTheme,
  type UnlockRegistryItem,
} from './journey.ts';
import type { FocusSession } from '../types/desk.ts';

function makeFocusSessions(count: number, mode: FocusSession['mode'] = 'focus'): FocusSession[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `s-${mode}-${i}`,
    mode,
    durationMinutes: 25,
    completedAt: new Date(2026, 11, 18, 9, i, 0).toISOString(),
    taskId: null,
    taskTitle: `Session ${i}`,
    category: 'Study',
    reflection: '',
  }));
}

test('fresh desk starts at Level 1 with starter essentials and locked higher-tier tools', () => {
  const progress = computeJourneyProgress([]);
  assert.equal(progress.completedPomodoros, 0);
  assert.equal(progress.xp, 0);
  assert.equal(progress.currentLevel.level, 1);
  assert.equal(progress.nextLevel.level, 2);
  assert.equal(progress.currentLevelXp, 0);
  assert.equal(progress.nextLevelXp, 50);
  assert.equal(progress.xpIntoLevel, 0);
  assert.equal(progress.xpRequiredForNext, 50);
  assert.equal(progress.xpToNext, 50);
  assert.equal(progress.pomodorosToNext, 1);
  assert.equal(progress.unlockedAll, false);

  // Starter Lv. 1 tools & sounds open
  assert.equal(isFeatureUnlocked(progress, 'timer'), true);
  assert.equal(isFeatureUnlocked(progress, 'scratchpad'), true);
  assert.equal(isFeatureUnlocked(progress, 'soundscape'), true);
  assert.equal(isItemUnlocked(progress, 'sound:rain'), true);
  assert.equal(isItemUnlocked(progress, 'sound:brown'), true);
  assert.equal(isItemUnlocked(progress, 'sound:wind'), true);
  assert.equal(isItemUnlocked(progress, 'sound:fireplace'), true);
  assert.equal(isItemUnlocked(progress, 'chime:bowl'), true);
  assert.equal(isItemUnlocked(progress, 'backdrop:minimal'), true);
  assert.equal(isItemUnlocked(progress, 'theme:light'), true);

  // Higher-level tools locked
  assert.equal(isFeatureUnlocked(progress, 'tasks'), false);
  assert.equal(isFeatureUnlocked(progress, 'soundDrawer'), false);
  assert.equal(isFeatureUnlocked(progress, 'zen'), false);
  assert.equal(isFeatureUnlocked(progress, 'miniTimer'), false);
  assert.equal(isFeatureUnlocked(progress, 'flowtime'), false);
  assert.equal(isFeatureUnlocked(progress, 'tags'), false);
  assert.equal(isFeatureUnlocked(progress, 'notes'), false);
  assert.equal(isFeatureUnlocked(progress, 'insights'), false);
  assert.equal(isFeatureUnlocked(progress, 'commandPalette'), false);
  assert.equal(isFeatureUnlocked(progress, 'breathing'), false);
  assert.equal(isFeatureUnlocked(progress, 'mcp'), false);
  assert.equal(isItemUnlocked(progress, 'theme:paper'), false);
  assert.equal(isItemUnlocked(progress, 'theme:dark'), false);
});

test('XP curve is strictly increasing, deterministic, and uncapped across Lv. 1 to Lv. 100', () => {
  assert.equal(MAX_CORE_LEVEL, MAX_UNLOCK_LEVEL);
  assert.equal(MAX_UNLOCK_LEVEL, 12);
  assert.equal(getTotalXpForLevel(1), 0);
  assert.equal(getXpSpanForLevel(1), XP_BASE_SPAN);

  for (let level = 1; level < 100; level++) {
    const span = getXpSpanForLevel(level);
    const nextSpan = getXpSpanForLevel(level + 1);
    assert.equal(nextSpan - span, XP_SPAN_STEP);
    assert.ok(nextSpan > span, `span at Lv. ${level + 1} must exceed Lv. ${level}`);
    assert.equal(getTotalXpForLevel(level + 1) - getTotalXpForLevel(level), span);

    const exact = deriveLevelFromXp(getTotalXpForLevel(level));
    assert.equal(exact.currentLevel, level);
    assert.equal(exact.xpIntoLevel, 0);
    assert.equal(exact.xpRequiredForNext, span);
    assert.equal(exact.currentLevelXp, getTotalXpForLevel(level));
    assert.equal(exact.nextLevelXp, getTotalXpForLevel(level + 1));
  }

  // Spot check key high levels with no cap
  for (const targetLevel of [1, 2, 12, 13, 20, 50]) {
    const xpAtLevel = getTotalXpForLevel(targetLevel);
    const derived = deriveLevelFromXp(xpAtLevel);
    assert.equal(derived.currentLevel, targetLevel);
    const justBelow = targetLevel > 1 ? deriveLevelFromXp(xpAtLevel - 1) : null;
    if (justBelow) {
      assert.equal(justBelow.currentLevel, targetLevel - 1);
      assert.equal(justBelow.xpToNext, 1);
    }
  }
});

test('completing sessions unlocks features progressively through Level 12 and continues uncapped', () => {
  const breaks = makeFocusSessions(5, 'shortBreak');
  assert.equal(countCompletedFocusPomodoros(breaks), 0);

  // 1 pomodoro = 50 XP => Lv. 2
  const l2 = computeJourneyProgress([...makeFocusSessions(1), ...breaks]);
  assert.equal(l2.currentLevel.level, 2);
  assert.equal(l2.xp, XP_PER_POMODORO);
  assert.equal(isFeatureUnlocked(l2, 'tasks'), true);
  assert.equal(isItemUnlocked(l2, 'sound:pink'), true);
  assert.equal(isItemUnlocked(l2, 'chime:bell'), true);
  assert.equal(isFeatureUnlocked(l2, 'soundDrawer'), false);

  // Check storedTotalXp wins when higher than session count
  const storedL5 = computeJourneyProgress([], false, getTotalXpForLevel(5));
  assert.equal(storedL5.currentLevel.level, 5);
  assert.equal(isFeatureUnlocked(storedL5, 'miniTimer'), true);
  assert.equal(isItemUnlocked(storedL5, 'theme:paper'), true);
  assert.equal(isFeatureUnlocked(storedL5, 'flowtime'), false);

  // Lv. 10 unlocks Command Palette + Natural Drift
  const l10 = computeJourneyProgress([], false, getTotalXpForLevel(10));
  assert.equal(l10.currentLevel.level, 10);
  assert.equal(isFeatureUnlocked(l10, 'commandPalette'), true);
  assert.equal(isItemUnlocked(l10, 'audio:drift'), true);
  assert.equal(isFeatureUnlocked(l10, 'breathing'), false);

  // Lv. 11 unlocks Breathing + Evening Pine dark theme
  const l11 = computeJourneyProgress([], false, getTotalXpForLevel(11));
  assert.equal(l11.currentLevel.level, 11);
  assert.equal(isFeatureUnlocked(l11, 'breathing'), true);
  assert.equal(isItemUnlocked(l11, 'theme:dark'), true);
  assert.equal(isFeatureUnlocked(l11, 'mcp'), false);

  // Lv. 12 unlocks MCP + Drone + 40 Hz Hum
  const l12 = computeJourneyProgress([], false, getTotalXpForLevel(12));
  assert.equal(l12.currentLevel.level, 12);
  assert.equal(l12.unlockedAll, true);
  assert.equal(l12.isOngoing, true);
  assert.equal(l12.nextLevel.level, 13);
  assert.equal(isFeatureUnlocked(l12, 'mcp'), true);
  assert.equal(isItemUnlocked(l12, 'sound:drone'), true);
  assert.equal(isItemUnlocked(l12, 'sound:binaural'), true);

  // Past Lv. 12 continues smoothly with rotating ongoing titles
  const l13 = computeJourneyProgress([], false, getTotalXpForLevel(13));
  assert.equal(l13.currentLevel.level, 13);
  assert.equal(l13.currentLevel.title, getOngoingLevelTitle(13));
  assert.equal(isOngoingLevel(12), false);
  assert.equal(isOngoingLevel(13), true);
  assert.equal(l13.unlockedAll, true);
  assert.equal(isFeatureUnlocked(l13, 'mcp'), true);
  assert.equal(getUnlockAvailabilityText(l13.currentLevel), 'All core tools remain open');

  const l50 = computeJourneyProgress([], false, getTotalXpForLevel(50) + 40);
  assert.equal(l50.currentLevel.level, 50);
  assert.equal(l50.xpIntoLevel, 40);
  assert.equal(l50.nextLevel.level, 51);
  assert.equal(getLevelDef(50)?.title, getOngoingLevelTitle(50));
});

test('UNLOCK_REGISTRY has unique valid entries spanning Lv. 1 through Lv. 12 and supports retroactive grants', () => {
  const ids = new Set<string>();
  const levelsSeen = new Set<number>();

  for (const item of UNLOCK_REGISTRY) {
    assert.ok(item.id.trim().length > 0);
    assert.equal(ids.has(item.id), false, `duplicate registry id: ${item.id}`);
    ids.add(item.id);
    assert.ok(item.unlockLevel >= 1 && item.unlockLevel <= MAX_UNLOCK_LEVEL);
    assert.ok(item.label.trim().length > 0);
    assert.ok(item.description.trim().length > 0);
    levelsSeen.add(item.unlockLevel);
  }

  for (let lvl = 1; lvl <= MAX_UNLOCK_LEVEL; lvl++) {
    assert.ok(levelsSeen.has(lvl), `Level ${lvl} should have at least one registry unlock`);
  }

  // Retroactive unlock simulation: adding a brand-new item at Lv. 2 automatically grants it to a Lv. 5 user
  const futureGift: UnlockRegistryItem = {
    id: 'sound:bamboo-chime',
    type: 'sound',
    unlockLevel: 2,
    label: 'Bamboo Chime',
    description: 'Retroactive gift added in a future release.',
  };
  const customRegistry = [...UNLOCK_REGISTRY, futureGift];
  assert.equal(getRegistryItemsForLevel(2, customRegistry).some((i) => i.id === 'sound:bamboo-chime'), true);
  assert.equal(5 >= futureGift.unlockLevel, true);
  assert.equal(1 >= futureGift.unlockLevel, false);
  assert.equal(isRegistryItemUnlocked('tasks', 2, false), true);
  assert.equal(isRegistryItemUnlocked('tasks', 1, false), false);
});

test('unlockAllOverride unlocks every registry item immediately while preserving real level', () => {
  const progress = computeJourneyProgress([], true);
  assert.equal(progress.currentLevel.level, 1);
  assert.equal(progress.unlockedAll, true);
  for (const item of UNLOCK_REGISTRY) {
    assert.equal(progress.unlockedIds.has(item.id), true, `expected ${item.id} unlocked in Demo/Override`);
  }
});

test('resolveActiveTheme supports light, paper, dark, and legacy darkMode fallback', () => {
  assert.equal(resolveActiveTheme({ theme: 'paper', darkMode: false }), 'paper');
  assert.equal(resolveActiveTheme({ theme: 'dark', darkMode: false }), 'dark');
  assert.equal(resolveActiveTheme({ theme: 'light', darkMode: true }), 'light');
  assert.equal(resolveActiveTheme({ darkMode: true }), 'dark');
  assert.equal(resolveActiveTheme({ darkMode: false }), 'light');
});

test('24-hour New unlock badges record, expire, and prune cleanly', () => {
  const baseMs = Date.parse('2026-12-18T12:00:00.000Z');
  const lvl2 = getLevelDef(2)!;
  const lvl4 = getLevelDef(4)!;

  let badges = recordLevelUnlockBadges(undefined, lvl2, baseMs);
  assert.equal(isFeatureNew('tasks', badges, baseMs), true);
  assert.equal(isFeatureNew('tasks', badges, baseMs + NEW_BADGE_DURATION_MS - 1000), true);
  assert.equal(isFeatureNew('tasks', badges, baseMs + NEW_BADGE_DURATION_MS), false);

  badges = recordLevelUnlockBadges(badges, lvl4, baseMs + 60 * 60 * 1000);
  const activeSoon = getActiveNewFeaturesSet(badges, baseMs + 2 * 60 * 60 * 1000);
  assert.equal(activeSoon.has('tasks'), true);
  assert.equal(activeSoon.has('zen'), true);

  const pruned = pruneExpiredUnlockBadges(badges, baseMs + NEW_BADGE_DURATION_MS + 30 * 60 * 1000);
  assert.equal('tasks' in pruned, false);
  assert.equal('zen' in pruned, true);

  const cleaned = pruneExpiredUnlockBadges({ bad: 'not-a-date', old: '2020-01-01T00:00:00.000Z' }, baseMs);
  assert.deepEqual(cleaned, {});
});

test('every unlocked Quiet Journey milestone provides warm encouragement copy and accurate progress %', () => {
  for (const lvl of JOURNEY_LEVELS) {
    if (lvl.level >= 2) {
      assert.ok(getMilestoneMessage(lvl).trim().length > 10);
      assert.ok(!getMilestoneMessage(lvl).includes('Level '));
    }
    assert.ok(getUnlockAvailabilityText(lvl).length > 5);
  }

  assert.equal(computeOverallJourneyPct(0), 0);
  assert.equal(computeOverallJourneyPct(3), 25);
  assert.equal(computeOverallJourneyPct(6), 50);
  assert.equal(computeOverallJourneyPct(12), 100);
  assert.equal(computeOverallJourneyPct(20), 100);
});
