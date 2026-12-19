import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTime,
  calculateProgress,
  calculateRemainingFromEnd,
  calculateElapsedFromStart,
  calculateFlowtimeBreakMinutes,
  BREAK_MICRO_PROMPTS,
  getBreakMicroPrompt,
  getModeDurationSeconds,
  getModeStatusLabel,
  getNextModeAfterCompletion,
  getPrimaryActionLabel,
  isBreakMode,
  resolveModeTransition,
  clampMinutes,
} from './timer.ts';
import {
  computeStreaks,
  computeTodayStats,
  computeDailySeries,
  computeHeatmapDays,
  computeCategoryBreakdown,
  buildSessionsCsv,
  parseImportedDeskJson,
  countWords,
  formatMinutesAsHours,
} from './stats';
import type { FocusSession } from '../types/desk';

test('formatTime formats mm:ss and hh:mm:ss cleanly', () => {
  assert.equal(formatTime(1500), '25:00');
  assert.equal(formatTime(59), '00:59');
  assert.equal(formatTime(0), '00:00');
  assert.equal(formatTime(-5), '00:00');
  assert.equal(formatTime(3661), '01:01:01');
});

test('calculateProgress clamps cleanly between 0 and 1', () => {
  assert.equal(calculateProgress(1500, 1500), 0);
  assert.equal(calculateProgress(750, 1500), 0.5);
  assert.equal(calculateProgress(0, 1500), 1);
  assert.equal(calculateProgress(-10, 1500), 1);
  assert.equal(calculateProgress(10, 0), 0);
});

test('calculateRemainingFromEnd prevents drift and floors at zero', () => {
  assert.equal(calculateRemainingFromEnd(10_500, 5_000), 6);
  assert.equal(calculateRemainingFromEnd(10_000, 10_000), 0);
  assert.equal(calculateRemainingFromEnd(9_000, 10_000), 0);
});

test('getModeDurationSeconds respects bounds and settings', () => {
  const settings = {
    focusMinutes: 50,
    shortBreakMinutes: 10,
    longBreakMinutes: 20,
  };
  assert.equal(getModeDurationSeconds('focus', settings), 3000);
  assert.equal(getModeDurationSeconds('shortBreak', settings), 600);
  assert.equal(getModeDurationSeconds('longBreak', settings), 1200);
  assert.equal(clampMinutes(0), 1);
  assert.equal(clampMinutes(999), 120);
});

test('getNextModeAfterCompletion transitions through short and long breaks', () => {
  assert.deepEqual(getNextModeAfterCompletion('focus', 0, 4), {
    nextMode: 'shortBreak',
    nextCycleCount: 1,
  });
  assert.deepEqual(getNextModeAfterCompletion('focus', 3, 4), {
    nextMode: 'longBreak',
    nextCycleCount: 4,
  });
  assert.deepEqual(getNextModeAfterCompletion('shortBreak', 2, 4), {
    nextMode: 'focus',
    nextCycleCount: 2,
  });
  assert.deepEqual(getNextModeAfterCompletion('longBreak', 4, 4), {
    nextMode: 'focus',
    nextCycleCount: 4,
  });
});

function makeSession(
  id: string,
  daysAgo: number,
  minutes: number,
  category: FocusSession['category'] = 'Study',
  mode: FocusSession['mode'] = 'focus',
): FocusSession {
  const dt = new Date(2026, 11, 18, 10, 0, 0);
  dt.setDate(dt.getDate() - daysAgo);
  return {
    id,
    mode,
    durationMinutes: minutes,
    completedAt: dt.toISOString(),
    taskId: null,
    taskTitle: `Task ${id}`,
    category,
    reflection: '',
  };
}

test('computeStreaks computes current and longest streaks accurately', () => {
  const today = new Date(2026, 11, 18, 12, 0, 0);
  const sessions = [
    makeSession('a', 0, 25),
    makeSession('b', 1, 25),
    makeSession('c', 2, 25),
    // gap on day 3
    makeSession('d', 4, 25),
    makeSession('e', 5, 25),
    makeSession('f', 6, 25),
    makeSession('g', 7, 25),
    // break session should not affect streak
    makeSession('brk', 3, 5, 'General', 'shortBreak'),
  ];
  assert.deepEqual(computeStreaks(sessions, today), {
    currentStreak: 3,
    longestStreak: 4,
    activeDays: 7,
  });
});

test('computeTodayStats ignores breaks and past days', () => {
  const today = new Date(2026, 11, 18, 12, 0, 0);
  const sessions = [
    makeSession('1', 0, 25),
    makeSession('2', 0, 50),
    makeSession('3', 0, 10, 'General', 'shortBreak'),
    makeSession('4', 1, 25),
  ];
  assert.deepEqual(computeTodayStats(sessions, today), {
    todayMinutes: 75,
    todaySessions: 2,
  });
});

test('computeDailySeries and computeHeatmapDays return exact length and levels', () => {
  const today = new Date(2026, 11, 18, 12, 0, 0);
  const sessions = [makeSession('1', 0, 100), makeSession('2', 2, 25)];
  const series = computeDailySeries(sessions, 7, today);
  assert.equal(series.length, 7);
  assert.equal(series[6].minutes, 100);
  assert.equal(series[6].isToday, true);

  const heatmap = computeHeatmapDays(sessions, 28, 100, today);
  assert.equal(heatmap.length, 28);
  assert.equal(heatmap[27].level, 4);
  assert.equal(heatmap[25].level, 1);
  assert.equal(heatmap[26].level, 0);
});

test('computeCategoryBreakdown sorts descending and sums shares to 1', () => {
  const sessions = [
    makeSession('1', 0, 50, 'Writing'),
    makeSession('2', 0, 25, 'Reading'),
    makeSession('3', 1, 25, 'Reading'),
    makeSession('4', 1, 25, 'Study'),
  ];
  const breakdown = computeCategoryBreakdown(sessions);
  assert.equal(breakdown.length, 3);
  assert.equal(breakdown[0].minutes, 50);
  const totalShare = breakdown.reduce((s, item) => s + item.share, 0);
  assert.ok(Math.abs(totalShare - 1) < 1e-6);
});

test('buildSessionsCsv escapes commas and quotes properly', () => {
  const session: FocusSession = {
    id: 'csv1',
    mode: 'focus',
    durationMinutes: 25,
    completedAt: new Date(2026, 11, 18, 9, 30, 0).toISOString(),
    taskId: null,
    taskTitle: 'Read "Quiet", Chapter 3',
    category: 'Reading',
    reflection: 'Steady focus',
  };
  const csv = buildSessionsCsv([session]);
  assert.ok(csv.includes('"Read ""Quiet"", Chapter 3"'));
});

test('parseImportedDeskJson validates required fields and rejects malformed input', () => {
  assert.equal(parseImportedDeskJson('not json'), null);
  assert.equal(parseImportedDeskJson('{}'), null);
  const valid = parseImportedDeskJson(
    JSON.stringify({
      version: 1,
      settings: { focusMinutes: 25 },
      tasks: [],
      sessions: [],
    }),
  );
  assert.ok(valid !== null);
  assert.equal(valid?.version, 1);
});

test('countWords and formatMinutesAsHours work cleanly', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('  one  two\nthree '), 3);
  assert.equal(formatMinutesAsHours(45), '45m');
  assert.equal(formatMinutesAsHours(60), '1h');
  assert.equal(formatMinutesAsHours(135), '2h 15m');
});

test('Flowtime helpers compute elapsed time and proportional earned breaks', () => {
  assert.equal(calculateElapsedFromStart(10_000, 15_900), 5);
  assert.equal(calculateElapsedFromStart(10_000, 5_000), 0);
  assert.equal(calculateFlowtimeBreakMinutes(60), 1);
  assert.equal(calculateFlowtimeBreakMinutes(25 * 60), 5);
  assert.equal(calculateFlowtimeBreakMinutes(50 * 60), 10);
  assert.equal(calculateFlowtimeBreakMinutes(300 * 60), 30);
});

test('getBreakMicroPrompt wraps safely across calm suggestions', () => {
  assert.ok(BREAK_MICRO_PROMPTS.length >= 4);
  const first = getBreakMicroPrompt(0);
  assert.equal(getBreakMicroPrompt(BREAK_MICRO_PROMPTS.length), first);
  assert.equal(getBreakMicroPrompt(-1).length > 0, true);
});

test('isBreakMode identifies only shortBreak and longBreak', () => {
  assert.equal(isBreakMode('focus'), false);
  assert.equal(isBreakMode('flowtime'), false);
  assert.equal(isBreakMode('shortBreak'), true);
  assert.equal(isBreakMode('longBreak'), true);
});

test('resolveModeTransition flows seamlessly from running Focus into breaks and stops cleanly otherwise', () => {
  const settings = { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15 };
  const now = 1_700_000_000_000;

  const runningToShort = resolveModeTransition({
    currentMode: 'focus',
    targetMode: 'shortBreak',
    isRunning: true,
    settings,
    nowMs: now,
  });
  assert.equal(runningToShort.mode, 'shortBreak');
  assert.equal(runningToShort.isRunning, true);
  assert.equal(runningToShort.totalSeconds, 300);
  assert.equal(runningToShort.remainingSeconds, 300);
  assert.equal(runningToShort.endTimestampMs, now + 300_000);

  const runningToLong = resolveModeTransition({
    currentMode: 'focus',
    targetMode: 'longBreak',
    isRunning: true,
    settings,
    nowMs: now,
  });
  assert.equal(runningToLong.mode, 'longBreak');
  assert.equal(runningToLong.isRunning, true);
  assert.equal(runningToLong.totalSeconds, 900);
  assert.equal(runningToLong.endTimestampMs, now + 900_000);

  const pausedToShort = resolveModeTransition({
    currentMode: 'focus',
    targetMode: 'shortBreak',
    isRunning: false,
    settings,
    nowMs: now,
  });
  assert.equal(pausedToShort.isRunning, false);
  assert.equal(pausedToShort.endTimestampMs, null);
  assert.equal(pausedToShort.remainingSeconds, 300);

  const breakToFocus = resolveModeTransition({
    currentMode: 'shortBreak',
    targetMode: 'focus',
    isRunning: true,
    settings,
    nowMs: now,
  });
  assert.equal(breakToFocus.mode, 'focus');
  assert.equal(breakToFocus.isRunning, false);
  assert.equal(breakToFocus.endTimestampMs, null);
  assert.equal(breakToFocus.remainingSeconds, 1500);

  const toFlow = resolveModeTransition({
    currentMode: 'focus',
    targetMode: 'flowtime',
    isRunning: true,
    settings,
    nowMs: now,
  });
  assert.equal(toFlow.mode, 'flowtime');
  assert.equal(toFlow.isRunning, false);
  assert.equal(toFlow.elapsedSeconds, 0);
  assert.equal(toFlow.flowStartTimestampMs, null);
});

test('getPrimaryActionLabel and getModeStatusLabel stay in sync for every mode and state', () => {
  assert.equal(getPrimaryActionLabel('focus', false, 1500, 1500), 'Start Focus');
  assert.equal(getPrimaryActionLabel('focus', false, 900, 1500), 'Resume');
  assert.equal(getPrimaryActionLabel('focus', true, 900, 1500), 'Pause');

  assert.equal(getPrimaryActionLabel('shortBreak', false, 300, 300), 'Start Break');
  assert.equal(getPrimaryActionLabel('longBreak', false, 900, 900), 'Start Break');
  assert.equal(getPrimaryActionLabel('shortBreak', false, 120, 300), 'Resume Break');
  assert.equal(getPrimaryActionLabel('shortBreak', true, 120, 300), 'Pause');

  assert.equal(getPrimaryActionLabel('flowtime', false, 0, 1500, 0), 'Start Flow');
  assert.equal(getPrimaryActionLabel('flowtime', false, 0, 1500, 42), 'Resume Flow');
  assert.equal(getPrimaryActionLabel('flowtime', true, 0, 1500, 42), 'Pause');

  assert.equal(getModeStatusLabel('focus', false, 1500, 1500), 'Ready');
  assert.equal(getModeStatusLabel('focus', true, 1400, 1500), 'In pomodoro');
  assert.equal(getModeStatusLabel('shortBreak', true, 250, 300), 'Resting');
  assert.equal(getModeStatusLabel('shortBreak', false, 250, 300), 'Paused');
  assert.equal(getModeStatusLabel('flowtime', false, 0, 1500, 0, 1), 'Count up freely');
  assert.equal(getModeStatusLabel('flowtime', true, 0, 1500, 600, 2), 'In flow · ~2m break earned');
});
