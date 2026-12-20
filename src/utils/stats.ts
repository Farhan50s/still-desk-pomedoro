import type {
  DeskData,
  FocusSession,
  TaskCategory,
} from '../types/desk.ts';

export function getLocalDateKey(input: Date | string): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftDateKey(dateKey: string, daysDelta: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + daysDelta);
  return getLocalDateKey(dt);
}

export function getFocusSessions(sessions: FocusSession[]): FocusSession[] {
  return sessions.filter((s) => s.mode === 'focus' || s.mode === 'flowtime');
}

export function computeMinutesByDate(
  sessions: FocusSession[],
): Map<string, { minutes: number; count: number }> {
  const map = new Map<string, { minutes: number; count: number }>();
  for (const session of getFocusSessions(sessions)) {
    const key = getLocalDateKey(session.completedAt);
    const prev = map.get(key) ?? { minutes: 0, count: 0 };
    map.set(key, {
      minutes: prev.minutes + Math.max(0, session.durationMinutes),
      count: prev.count + 1,
    });
  }
  return map;
}

export function computeStreaks(
  sessions: FocusSession[],
  today: Date = new Date(),
): { currentStreak: number; longestStreak: number; activeDays: number } {
  const byDate = computeMinutesByDate(sessions);
  const sortedKeys = Array.from(byDate.keys()).sort();
  if (sortedKeys.length === 0) {
    return { currentStreak: 0, longestStreak: 0, activeDays: 0 };
  }

  let longestStreak = 1;
  let running = 1;
  for (let i = 1; i < sortedKeys.length; i++) {
    if (shiftDateKey(sortedKeys[i - 1], 1) === sortedKeys[i]) {
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else {
      running = 1;
    }
  }

  const todayKey = getLocalDateKey(today);
  const yesterdayKey = shiftDateKey(todayKey, -1);
  let anchor: string | null = null;
  if (byDate.has(todayKey)) anchor = todayKey;
  else if (byDate.has(yesterdayKey)) anchor = yesterdayKey;

  let currentStreak = 0;
  if (anchor) {
    let cursor = anchor;
    while (byDate.has(cursor)) {
      currentStreak += 1;
      cursor = shiftDateKey(cursor, -1);
    }
  }

  return {
    currentStreak,
    longestStreak,
    activeDays: sortedKeys.length,
  };
}

export function computeTodayStats(
  sessions: FocusSession[],
  today: Date = new Date(),
): { todayMinutes: number; todaySessions: number } {
  const key = getLocalDateKey(today);
  const entry = computeMinutesByDate(sessions).get(key);
  return {
    todayMinutes: entry?.minutes ?? 0,
    todaySessions: entry?.count ?? 0,
  };
}

export interface DailySeriesPoint {
  dateKey: string;
  label: string;
  minutes: number;
  count: number;
  isToday: boolean;
}

export function computeDailySeries(
  sessions: FocusSession[],
  days = 7,
  today: Date = new Date(),
): DailySeriesPoint[] {
  const byDate = computeMinutesByDate(sessions);
  const todayKey = getLocalDateKey(today);
  const weekdayFormatter = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
  const result: DailySeriesPoint[] = [];

  for (let i = days - 1; i >= 0; i--) {
    const key = shiftDateKey(todayKey, -i);
    const [y, m, d] = key.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const entry = byDate.get(key);
    result.push({
      dateKey: key,
      label: weekdayFormatter.format(dt),
      minutes: entry?.minutes ?? 0,
      count: entry?.count ?? 0,
      isToday: i === 0,
    });
  }
  return result;
}

export interface HeatmapCell {
  dateKey: string;
  displayDate: string;
  minutes: number;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  isToday: boolean;
}

export function computeHeatmapDays(
  sessions: FocusSession[],
  days = 28,
  goalMinutes = 200,
  today: Date = new Date(),
): HeatmapCell[] {
  const byDate = computeMinutesByDate(sessions);
  const todayKey = getLocalDateKey(today);
  const dateFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const safeGoal = Math.max(25, goalMinutes);
  const cells: HeatmapCell[] = [];

  for (let i = days - 1; i >= 0; i--) {
    const key = shiftDateKey(todayKey, -i);
    const [y, m, d] = key.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const entry = byDate.get(key);
    const minutes = entry?.minutes ?? 0;
    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (minutes > 0) {
      const ratio = minutes / safeGoal;
      if (ratio >= 1) level = 4;
      else if (ratio >= 0.65) level = 3;
      else if (ratio >= 0.35) level = 2;
      else level = 1;
    }
    cells.push({
      dateKey: key,
      displayDate: dateFormatter.format(dt),
      minutes,
      count: entry?.count ?? 0,
      level,
      isToday: i === 0,
    });
  }
  return cells;
}

export interface CategoryBreakdownItem {
  category: TaskCategory | 'General';
  minutes: number;
  sessions: number;
  share: number;
}

export function computeCategoryBreakdown(
  sessions: FocusSession[],
): CategoryBreakdownItem[] {
  const focus = getFocusSessions(sessions);
  const totalMinutes = focus.reduce((sum, s) => sum + s.durationMinutes, 0);
  const map = new Map<TaskCategory | 'General', { minutes: number; sessions: number }>();

  for (const s of focus) {
    const key = s.category || 'General';
    const prev = map.get(key) ?? { minutes: 0, sessions: 0 };
    map.set(key, {
      minutes: prev.minutes + s.durationMinutes,
      sessions: prev.sessions + 1,
    });
  }

  return Array.from(map.entries())
    .map(([category, data]) => ({
      category,
      minutes: data.minutes,
      sessions: data.sessions,
      share: totalMinutes > 0 ? data.minutes / totalMinutes : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes);
}

export function formatMinutesAsHours(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 60) return `${safe}m`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function csvEscape(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildSessionsCsv(sessions: FocusSession[]): string {
  const header = ['Date', 'Time', 'Mode', 'Duration (min)', 'Task', 'Category', 'Reflection'];
  const rows = sessions.map((s) => {
    const dt = new Date(s.completedAt);
    return [
      getLocalDateKey(dt),
      dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      s.mode,
      s.durationMinutes,
      s.taskTitle || 'Untitled session',
      s.category,
      s.reflection || '',
    ]
      .map(csvEscape)
      .join(',');
  });
  return [header.join(','), ...rows].join('\n');
}

export function parseImportedDeskJson(raw: string): DeskData | null {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (
      !parsed.settings ||
      !Array.isArray(parsed.tasks) ||
      !Array.isArray(parsed.sessions)
    ) {
      return null;
    }
    return {
      version: typeof parsed.version === 'number' ? parsed.version : 1,
      settings: parsed.settings,
      tasks: parsed.tasks,
      activeTaskId:
        typeof parsed.activeTaskId === 'string' ? parsed.activeTaskId : null,
      sessions: parsed.sessions,
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      scratchpad: Array.isArray(parsed.scratchpad) ? parsed.scratchpad : [],
      tags: Array.isArray(parsed.tags) ? parsed.tags : [],
    };
  } catch {
    return null;
  }
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export interface HourlyFocusBucket {
  hour: number; // 0-23
  shortLabel: string; // e.g., "12a", "9a", "12p", "6p"
  fullLabel: string; // e.g., "9 AM"
  minutes: number;
  sessions: number;
  intensity: number; // 0..1 relative to max hour
  isPeak: boolean;
}

export interface HourlyDistributionResult {
  buckets: HourlyFocusBucket[];
  maxMinutes: number;
  totalMinutes: number;
  peakHour: number | null;
  peakWindowLabel: string | null;
}

export function formatHourLabel(hour: number, style: 'short' | 'full' = 'full'): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  const period = h < 12 ? (style === 'short' ? 'a' : ' AM') : style === 'short' ? 'p' : ' PM';
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return `${twelve}${period}`;
}

export function computeHourlyDistribution(
  sessions: FocusSession[],
): HourlyDistributionResult {
  const focus = getFocusSessions(sessions);
  const raw = Array.from({ length: 24 }, () => ({ minutes: 0, sessions: 0 }));

  for (const s of focus) {
    const dt = new Date(s.completedAt);
    const hour = dt.getHours();
    if (!Number.isFinite(hour) || hour < 0 || hour > 23) continue;
    raw[hour].minutes += Math.max(0, s.durationMinutes);
    raw[hour].sessions += 1;
  }

  let maxMinutes = 0;
  let totalMinutes = 0;
  let peakHour: number | null = null;
  for (let h = 0; h < 24; h += 1) {
    totalMinutes += raw[h].minutes;
    if (raw[h].minutes > maxMinutes) {
      maxMinutes = raw[h].minutes;
      peakHour = h;
    }
  }

  let peakWindowLabel: string | null = null;
  if (totalMinutes > 0 && peakHour !== null) {
    // Pick the strongest contiguous 2-hour window (wrapping midnight gracefully)
    let bestStart = peakHour;
    let bestSum = -1;
    for (let h = 0; h < 24; h += 1) {
      const sum = raw[h].minutes + raw[(h + 1) % 24].minutes;
      if (sum > bestSum) {
        bestSum = sum;
        bestStart = h;
      }
    }
    const endHour = (bestStart + 2) % 24;
    peakWindowLabel = `${formatHourLabel(bestStart, 'full')} – ${formatHourLabel(endHour, 'full')}`;
  }

  const buckets: HourlyFocusBucket[] = raw.map((entry, hour) => ({
    hour,
    shortLabel: formatHourLabel(hour, 'short'),
    fullLabel: formatHourLabel(hour, 'full'),
    minutes: entry.minutes,
    sessions: entry.sessions,
    intensity: maxMinutes > 0 ? entry.minutes / maxMinutes : 0,
    isPeak: peakHour !== null && hour === peakHour && entry.minutes > 0,
  }));

  return {
    buckets,
    maxMinutes,
    totalMinutes,
    peakHour,
    peakWindowLabel,
  };
}
