import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JOURNEY_LEVELS,
  MASTER_BASE_POMODOROS,
  NEW_BADGE_DURATION_MS,
  POMODOROS_PER_MASTER_LEVEL,
  XP_PER_POMODORO,
  computeJourneyProgress,
  computeOverallJourneyPct,
  countCompletedFocusPomodoros,
  getActiveNewFeaturesSet,
  getLevelDef,
  getMilestoneMessage,
  getOngoingLevelTitle,
  getUnlockAvailabilityText,
  isFeatureNew,
  isFeatureUnlocked,
  isOngoingLevel,
  pruneExpiredUnlockBadges,
  recordLevelUnlockBadges,
  resolveActiveTheme,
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

test('fresh desk starts at Level 1 with zero unlocked advanced features', () => {
  const progress = computeJourneyProgress([]);
  assert.equal(progress.completedPomodoros, 0);
  assert.equal(progress.xp, 0);
  assert.equal(progress.currentLevel.level, 1);
  assert.equal(progress.nextLevel?.level, 2);
  assert.equal(progress.pomodorosToNext, 1);
  assert.equal(progress.unlockedAll, false);
  assert.equal(isFeatureUnlocked(progress, 'tasks'), false);
  assert.equal(isFeatureUnlocked(progress, 'soundscape'), false);
  assert.equal(isFeatureUnlocked(progress, 'tags'), false);
  assert.equal(isFeatureUnlocked(progress, 'mcp'), false);
});

test('completing pomodoros and flowtime sessions unlocks features progressively through Level 8', () => {
  const breaks = makeFocusSessions(5, 'shortBreak');

  assert.equal(countCompletedFocusPomodoros(breaks), 0);

  const l2 = computeJourneyProgress([...makeFocusSessions(1), ...breaks]);
  assert.equal(l2.currentLevel.level, 2);
  assert.equal(l2.xp, XP_PER_POMODORO);
  assert.equal(isFeatureUnlocked(l2, 'tasks'), true);
  assert.equal(isFeatureUnlocked(l2, 'soundscape'), false);

  const l3 = computeJourneyProgress(makeFocusSessions(2));
  assert.equal(l3.currentLevel.level, 3);
  assert.equal(isFeatureUnlocked(l3, 'soundscape'), true);
  assert.equal(isFeatureUnlocked(l3, 'zen'), true);
  assert.equal(isFeatureUnlocked(l3, 'miniTimer'), false);

  const l4 = computeJourneyProgress(makeFocusSessions(3));
  assert.equal(l4.currentLevel.level, 4);
  assert.equal(isFeatureUnlocked(l4, 'scratchpad'), true);
  assert.equal(isFeatureUnlocked(l4, 'miniTimer'), true);
  assert.equal(isFeatureUnlocked(l4, 'flowtime'), false);

  const l5 = computeJourneyProgress([
    ...makeFocusSessions(3, 'focus'),
    ...makeFocusSessions(2, 'flowtime'),
  ]);
  assert.equal(l5.currentLevel.level, 5);
  assert.equal(isFeatureUnlocked(l5, 'flowtime'), true);
  assert.equal(isFeatureUnlocked(l5, 'tags'), true);
  assert.equal(isFeatureUnlocked(l5, 'notes'), false);

  const l6 = computeJourneyProgress(makeFocusSessions(7));
  assert.equal(l6.currentLevel.level, 6);
  assert.equal(isFeatureUnlocked(l6, 'notes'), true);
  assert.equal(isFeatureUnlocked(l6, 'insights'), false);

  const l7 = computeJourneyProgress(makeFocusSessions(10));
  assert.equal(l7.currentLevel.level, 7);
  assert.equal(isFeatureUnlocked(l7, 'insights'), true);
  assert.equal(isFeatureUnlocked(l7, 'mcp'), false);

  const l8 = computeJourneyProgress(makeFocusSessions(12));
  assert.equal(l8.currentLevel.level, 8);
  assert.equal(l8.unlockedAll, true);
  assert.equal(l8.isOngoing, true);
  assert.equal(l8.nextLevel?.level, 9);
  assert.equal(l8.pomodorosToNext, POMODOROS_PER_MASTER_LEVEL);
  assert.equal(l8.progressPct, 0);
  assert.equal(isFeatureUnlocked(l8, 'breathing'), true);
  assert.equal(isFeatureUnlocked(l8, 'mcp'), true);
});

test('unlockAllOverride unlocks every tool immediately while preserving real level', () => {
  const progress = computeJourneyProgress([], true);
  assert.equal(progress.currentLevel.level, 1);
  assert.equal(progress.unlockedAll, true);
  for (const level of JOURNEY_LEVELS) {
    for (const feat of level.unlocks) {
      assert.equal(isFeatureUnlocked(progress, feat), true);
    }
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
  const lvl3 = getLevelDef(3)!;

  let badges = recordLevelUnlockBadges(undefined, lvl2, baseMs);
  assert.equal(isFeatureNew('tasks', badges, baseMs), true);
  assert.equal(isFeatureNew('tasks', badges, baseMs + NEW_BADGE_DURATION_MS - 1000), true);
  assert.equal(isFeatureNew('tasks', badges, baseMs + NEW_BADGE_DURATION_MS), false);

  // Recording Level 3 later keeps tasks until its own 24h expires
  badges = recordLevelUnlockBadges(badges, lvl3, baseMs + 60 * 60 * 1000);
  const activeSoon = getActiveNewFeaturesSet(badges, baseMs + 2 * 60 * 60 * 1000);
  assert.equal(activeSoon.has('tasks'), true);
  assert.equal(activeSoon.has('soundscape'), true);
  assert.equal(activeSoon.has('zen'), true);

  // After 24h since Level 2 (24.5h), tasks is pruned while soundscape/zen remain active
  const pruned = pruneExpiredUnlockBadges(badges, baseMs + NEW_BADGE_DURATION_MS + 30 * 60 * 1000);
  assert.equal('tasks' in pruned, false);
  assert.equal('soundscape' in pruned, true);
  assert.equal('zen' in pruned, true);

  // Invalid timestamps are safely dropped
  const cleaned = pruneExpiredUnlockBadges({ bad: 'not-a-date', old: '2020-01-01T00:00:00.000Z' }, baseMs);
  assert.deepEqual(cleaned, {});
});

test('every unlocked Quiet Journey milestone provides warm encouragement copy', () => {
  for (const lvl of JOURNEY_LEVELS) {
    if (lvl.level >= 2) {
      assert.ok(getMilestoneMessage(lvl).trim().length > 10);
      assert.ok(!getMilestoneMessage(lvl).includes('Level '));
    }
  }
});

test('getUnlockAvailabilityText uses accurate singular and plural grammar', () => {
  assert.equal(getUnlockAvailabilityText(getLevelDef(1)!), 'Calm Pomodoro Timer is ready');
  assert.equal(getUnlockAvailabilityText(getLevelDef(2)!), 'Tasks are now open');
  assert.equal(getUnlockAvailabilityText(getLevelDef(3)!), 'Soundscape & Zen Mode are now open');
  assert.equal(getUnlockAvailabilityText(getLevelDef(4)!), 'Brain Dump & Mini Timer are now open');
  assert.equal(getUnlockAvailabilityText(getLevelDef(5)!), 'Flowtime & Tags are now open');
  assert.equal(getUnlockAvailabilityText(getLevelDef(6)!), 'Notes & Task Links are now open');
  assert.equal(getUnlockAvailabilityText(getLevelDef(7)!), 'Insights are now open');
  assert.equal(getUnlockAvailabilityText(getLevelDef(8)!), 'Guided Breathing & AI MCP are now open');
});

test('computeOverallJourneyPct computes exact level progression across all 8 levels', () => {
  assert.equal(computeOverallJourneyPct(0), 0);
  assert.equal(computeOverallJourneyPct(1), 12.5);
  assert.equal(computeOverallJourneyPct(3), 37.5);
  assert.equal(computeOverallJourneyPct(4), 50);
  assert.equal(computeOverallJourneyPct(8), 100);
  assert.equal(computeOverallJourneyPct(12), 100);
});

test('levels provide feature-specific CTAs and highlight targets', () => {
  assert.equal(getLevelDef(2)?.ctaLabel, 'Open Tasks');
  assert.equal(getLevelDef(3)?.ctaLabel, 'Try Soundscape');
  assert.equal(getLevelDef(4)?.ctaLabel, 'Try Brain Dump');
  assert.equal(getLevelDef(4)?.highlightTarget, 'scratchpad');
  assert.equal(getLevelDef(5)?.ctaLabel, 'Try Flowtime');
  assert.equal(getLevelDef(5)?.highlightTarget, 'flowtime');
  assert.equal(getLevelDef(6)?.ctaLabel, 'Open Notes');
  assert.equal(getLevelDef(7)?.ctaLabel, 'View Insights');
  assert.equal(getLevelDef(8)?.ctaLabel, 'Try Breathing');
});

test('progression continues indefinitely past Level 8 at a steady calm cadence', () => {
  const l8Mid = computeJourneyProgress(makeFocusSessions(MASTER_BASE_POMODOROS + 2));
  assert.equal(l8Mid.currentLevel.level, 8);
  assert.equal(l8Mid.nextLevel?.level, 9);
  assert.equal(l8Mid.pomodorosToNext, 2);
  assert.equal(l8Mid.progressPct, 50);
  assert.equal(l8Mid.unlockedAll, true);

  const l9 = computeJourneyProgress(makeFocusSessions(MASTER_BASE_POMODOROS + POMODOROS_PER_MASTER_LEVEL));
  assert.equal(l9.currentLevel.level, 9);
  assert.equal(l9.currentLevel.title, getOngoingLevelTitle(9));
  assert.equal(l9.nextLevel?.level, 10);
  assert.equal(l9.pomodorosToNext, POMODOROS_PER_MASTER_LEVEL);
  assert.equal(l9.progressPct, 0);
  assert.equal(l9.unlockedAll, true);
  assert.equal(l9.isOngoing, true);
  assert.equal(isOngoingLevel(8), false);
  assert.equal(isOngoingLevel(9), true);
  assert.equal(isFeatureUnlocked(l9, 'mcp'), true);
  assert.equal(isFeatureUnlocked(l9, 'notes'), true);
  assert.equal(l9.currentLevel.unlocks.length, 0);
  assert.equal(l9.currentLevel.ctaLabel, 'Keep focusing');
  assert.equal(getUnlockAvailabilityText(l9.currentLevel), 'All core tools remain open');
  assert.ok(getMilestoneMessage(l9.currentLevel).trim().length > 10);

  const l10Partial = computeJourneyProgress(
    makeFocusSessions(MASTER_BASE_POMODOROS + POMODOROS_PER_MASTER_LEVEL * 2 + 3),
  );
  assert.equal(l10Partial.currentLevel.level, 10);
  assert.equal(l10Partial.nextLevel?.level, 11);
  assert.equal(l10Partial.pomodorosToNext, 1);
  assert.equal(l10Partial.progressPct, 75);

  const l15 = computeJourneyProgress(
    makeFocusSessions(MASTER_BASE_POMODOROS + POMODOROS_PER_MASTER_LEVEL * 7),
  );
  assert.equal(l15.currentLevel.level, 15);
  assert.equal(l15.nextLevel?.level, 16);
  assert.equal(getLevelDef(15)?.level, 15);
  assert.equal(getLevelDef(15)?.title, getOngoingLevelTitle(15));
});
