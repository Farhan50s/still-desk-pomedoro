import type { AppView, DeskSettings, FocusSession } from '../types/desk.ts';

export type UnlockFeatureId =
  | 'tasks'
  | 'soundscape'
  | 'zen'
  | 'scratchpad'
  | 'miniTimer'
  | 'flowtime'
  | 'tags'
  | 'notes'
  | 'insights'
  | 'breathing'
  | 'mcp';

export interface JourneyLevelDef {
  level: number;
  title: string;
  requiredPomodoros: number;
  xpRequired: number;
  unlocks: UnlockFeatureId[];
  unlockLabel: string;
  unlockSummary: string;
  targetView?: AppView;
  highlightTarget?: UnlockFeatureId;
  ctaLabel?: string;
  encouragement?: string;
}

export const XP_PER_POMODORO = 50;
export const NEW_BADGE_DURATION_MS = 24 * 60 * 60 * 1000;
export const MAX_CORE_LEVEL = 8;
export const MASTER_BASE_POMODOROS = 12;
export const POMODOROS_PER_MASTER_LEVEL = 4;

const ONGOING_TITLES = [
  'Steady Rhythm',
  'Quiet Craft',
  'Deep Presence',
  'Calm Mastery',
  'Still Waters',
  'Gentle Momentum',
];

const ONGOING_ENCOURAGEMENTS = [
  'Your quiet rhythm is becoming second nature.',
  'Another steady chapter of calm, unhurried focus.',
  'Showing up softly, again and again — that is real craft.',
  'Deep presence is built one peaceful pomodoro at a time.',
  'Your consistency speaks quietly and carries far.',
  'All tools are yours; this calm habit is even more so.',
];

export const JOURNEY_LEVELS: JourneyLevelDef[] = [
  {
    level: 1,
    title: 'Quiet Start',
    requiredPomodoros: 0,
    xpRequired: 0,
    unlocks: [],
    unlockLabel: 'Calm Pomodoro Timer',
    unlockSummary: 'Just breathe, press Start, and finish your first pomodoro.',
    targetView: 'focus',
  },
  {
    level: 2,
    title: 'First Step',
    requiredPomodoros: 1,
    xpRequired: 50,
    unlocks: ['tasks'],
    unlockLabel: 'Tasks',
    unlockSummary: 'Add one clear focus task and track pomodoros spent on it.',
    targetView: 'tasks',
    highlightTarget: 'tasks',
    ctaLabel: 'Open Tasks',
    encouragement: 'You showed up for yourself today. That is where good things begin.',
  },
  {
    level: 3,
    title: 'Soft Atmosphere',
    requiredPomodoros: 2,
    xpRequired: 100,
    unlocks: ['soundscape', 'zen'],
    unlockLabel: 'Soundscape & Zen Mode',
    unlockSummary: 'Blend gentle rain, hearth, or wind audio and enter fullscreen calm.',
    targetView: 'focus',
    highlightTarget: 'soundscape',
    ctaLabel: 'Try Soundscape',
    encouragement: 'Quiet consistency adds up. You are making room for gentler focus.',
  },
  {
    level: 4,
    title: 'Clear Mind',
    requiredPomodoros: 3,
    xpRequired: 150,
    unlocks: ['scratchpad', 'miniTimer'],
    unlockLabel: 'Brain Dump & Mini Timer',
    unlockSummary: 'Park stray thoughts safely and pop out a floating desktop mini timer.',
    targetView: 'focus',
    highlightTarget: 'scratchpad',
    ctaLabel: 'Try Brain Dump',
    encouragement: 'Three calm pomodoros in. Your desk is starting to feel like yours.',
  },
  {
    level: 5,
    title: 'Your Own Pace',
    requiredPomodoros: 5,
    xpRequired: 250,
    unlocks: ['flowtime', 'tags'],
    unlockLabel: 'Flowtime & Tags',
    unlockSummary: 'Focus freely with a count-up timer and organize work with soft Tags.',
    targetView: 'focus',
    highlightTarget: 'flowtime',
    ctaLabel: 'Try Flowtime',
    encouragement: 'Steady, unhurried work carries you far. Trust your own pace.',
  },
  {
    level: 6,
    title: 'Study Notebook',
    requiredPomodoros: 7,
    xpRequired: 350,
    unlocks: ['notes'],
    unlockLabel: 'Notes & Task Links',
    unlockSummary: 'Keep study reflections and link any task straight to its own note.',
    targetView: 'notes',
    highlightTarget: 'notes',
    ctaLabel: 'Open Notes',
    encouragement: 'You are building something meaningful, one quiet round at a time.',
  },
  {
    level: 7,
    title: 'Quiet Patterns',
    requiredPomodoros: 10,
    xpRequired: 500,
    unlocks: ['insights'],
    unlockLabel: 'Insights',
    unlockSummary: 'See your focus streaks, weekly trends, and 4-week consistency grid.',
    targetView: 'insights',
    highlightTarget: 'insights',
    ctaLabel: 'View Insights',
    encouragement: 'Ten pomodoros of real presence. Look how softly it adds up.',
  },
  {
    level: 8,
    title: 'Stilldesk Master',
    requiredPomodoros: 12,
    xpRequired: 600,
    unlocks: ['breathing', 'mcp'],
    unlockLabel: 'Guided Breathing & AI MCP',
    unlockSummary: 'Every calm study tool is unlocked, including personal MCP agent access.',
    targetView: 'focus',
    highlightTarget: 'breathing',
    ctaLabel: 'Try Breathing',
    encouragement: 'You made a calm habit yours. Thank you for showing up with care.',
  },
];

export interface JourneyProgress {
  completedPomodoros: number;
  xp: number;
  currentLevel: JourneyLevelDef;
  nextLevel: JourneyLevelDef | null;
  pomodorosToNext: number;
  progressPct: number; // 0 to 100 toward next level
  unlockedAll: boolean;
  isOngoing: boolean;
  unlockedFeatures: Set<UnlockFeatureId>;
}

export function isOngoingLevel(levelNumber: number): boolean {
  return levelNumber > MAX_CORE_LEVEL;
}

export function getOngoingLevelTitle(levelNumber: number): string {
  const index = Math.max(0, levelNumber - (MAX_CORE_LEVEL + 1)) % ONGOING_TITLES.length;
  return ONGOING_TITLES[index];
}

export function buildOngoingLevelDef(levelNumber: number): JourneyLevelDef {
  const safeLevel = Math.max(MAX_CORE_LEVEL + 1, Math.round(levelNumber));
  const stepsPastCore = safeLevel - MAX_CORE_LEVEL;
  const requiredPomodoros = MASTER_BASE_POMODOROS + stepsPastCore * POMODOROS_PER_MASTER_LEVEL;
  const encouragementIndex = (stepsPastCore - 1) % ONGOING_ENCOURAGEMENTS.length;
  return {
    level: safeLevel,
    title: getOngoingLevelTitle(safeLevel),
    requiredPomodoros,
    xpRequired: requiredPomodoros * XP_PER_POMODORO,
    unlocks: [],
    unlockLabel: 'Milestone Reached',
    unlockSummary: 'Every core tool is already open. Your calm focus journey keeps growing.',
    targetView: 'focus',
    ctaLabel: 'Keep focusing',
    encouragement: ONGOING_ENCOURAGEMENTS[encouragementIndex],
  };
}

export function countCompletedFocusPomodoros(sessions: FocusSession[]): number {
  return sessions.filter((s) => s.mode === 'focus' || s.mode === 'flowtime').length;
}

export function computeJourneyProgress(
  sessions: FocusSession[],
  unlockAllOverride = false,
): JourneyProgress {
  const completedPomodoros = countCompletedFocusPomodoros(sessions);
  const xp = completedPomodoros * XP_PER_POMODORO;

  let currentLevel: JourneyLevelDef;
  let nextLevel: JourneyLevelDef | null;
  let isOngoing = false;

  if (completedPomodoros >= MASTER_BASE_POMODOROS) {
    const extraLevels = Math.floor(
      (completedPomodoros - MASTER_BASE_POMODOROS) / POMODOROS_PER_MASTER_LEVEL,
    );
    const levelNumber = MAX_CORE_LEVEL + extraLevels;
    currentLevel =
      levelNumber === MAX_CORE_LEVEL
        ? JOURNEY_LEVELS[JOURNEY_LEVELS.length - 1]
        : buildOngoingLevelDef(levelNumber);
    nextLevel = buildOngoingLevelDef(levelNumber + 1);
    isOngoing = levelNumber >= MAX_CORE_LEVEL;
  } else {
    let currentIndex = 0;
    for (let i = 0; i < JOURNEY_LEVELS.length; i++) {
      if (completedPomodoros >= JOURNEY_LEVELS[i].requiredPomodoros) {
        currentIndex = i;
      } else {
        break;
      }
    }
    currentLevel = JOURNEY_LEVELS[currentIndex];
    nextLevel = JOURNEY_LEVELS[currentIndex + 1] ?? null;
  }

  const pomodorosToNext = nextLevel
    ? Math.max(0, nextLevel.requiredPomodoros - completedPomodoros)
    : 0;

  let progressPct = 0;
  if (nextLevel) {
    const span = Math.max(1, nextLevel.requiredPomodoros - currentLevel.requiredPomodoros);
    const doneInSpan = Math.max(0, completedPomodoros - currentLevel.requiredPomodoros);
    progressPct = Math.min(100, Math.round((doneInSpan / span) * 100));
  }

  const unlockedFeatures = new Set<UnlockFeatureId>();
  const uptoIndex =
    unlockAllOverride || completedPomodoros >= MASTER_BASE_POMODOROS
      ? JOURNEY_LEVELS.length - 1
      : Math.max(0, currentLevel.level - 1);
  for (let i = 0; i <= uptoIndex; i++) {
    for (const feat of JOURNEY_LEVELS[i].unlocks) {
      unlockedFeatures.add(feat);
    }
  }

  return {
    completedPomodoros,
    xp,
    currentLevel,
    nextLevel,
    pomodorosToNext,
    progressPct,
    unlockedAll: Boolean(unlockAllOverride) || completedPomodoros >= MASTER_BASE_POMODOROS,
    isOngoing,
    unlockedFeatures,
  };
}

export function isFeatureUnlocked(
  progress: JourneyProgress,
  feature: UnlockFeatureId,
): boolean {
  return progress.unlockedFeatures.has(feature);
}

export function getLevelDef(levelNumber: number): JourneyLevelDef | null {
  if (levelNumber > MAX_CORE_LEVEL) {
    return buildOngoingLevelDef(levelNumber);
  }
  return JOURNEY_LEVELS.find((l) => l.level === levelNumber) ?? null;
}

export function getFeatureUnlockLevel(
  feature: UnlockFeatureId,
): JourneyLevelDef | null {
  return JOURNEY_LEVELS.find((lvl) => lvl.unlocks.includes(feature)) ?? null;
}

export function getFeatureUnlockTooltip(feature: UnlockFeatureId): string {
  const level = getFeatureUnlockLevel(feature);
  if (!level) return 'Available from the start';
  const countLabel =
    level.requiredPomodoros === 1
      ? '1 pomodoro'
      : `${level.requiredPomodoros} pomodoros`;
  return `Normally unlocks at Level ${level.level} (${level.title}) · after ${countLabel}`;
}

export function resolveActiveTheme(
  settings: Pick<DeskSettings, 'theme' | 'darkMode'>,
): 'light' | 'paper' | 'dark' {
  if (settings.theme === 'paper' || settings.theme === 'dark' || settings.theme === 'light') {
    return settings.theme;
  }
  return settings.darkMode ? 'dark' : 'light';
}

export function getMilestoneMessage(level: JourneyLevelDef): string {
  return (
    level.encouragement ??
    'You showed up for yourself today. That is where good things begin.'
  );
}

/**
 * Returns grammatically accurate singular/plural copy describing what just unlocked.
 */
export function getUnlockAvailabilityText(level: JourneyLevelDef): string {
  if (level.level === 1) {
    return `${level.unlockLabel} is ready`;
  }
  if (isOngoingLevel(level.level)) {
    return 'All core tools remain open';
  }
  const label = level.unlockLabel.trim();
  const isPlural =
    level.unlocks.length > 1 ||
    label.includes('&') ||
    label === 'Tasks' ||
    label === 'Insights' ||
    label === 'Notes';
  return `${label} ${isPlural ? 'are' : 'is'} now open`;
}

/**
 * Overall Journey completion percentage by level (e.g., Level 3 of 8 = 37.5%, Level 4 of 8 = 50%).
 * Clamps at 100% for ongoing mastery levels (9+).
 */
export function computeOverallJourneyPct(
  levelNumber: number,
  totalLevels: number = JOURNEY_LEVELS.length,
): number {
  const safeTotal = Math.max(1, totalLevels);
  const clamped = Math.max(0, Math.min(safeTotal, levelNumber));
  return Math.round((clamped / safeTotal) * 1000) / 10;
}

export function isFeatureNew(
  featureId: UnlockFeatureId,
  unlockBadges?: Record<string, string>,
  nowMs: number = Date.now(),
): boolean {
  if (!unlockBadges) return false;
  const iso = unlockBadges[featureId];
  if (!iso || typeof iso !== 'string') return false;
  const unlockedAtMs = Date.parse(iso);
  if (!Number.isFinite(unlockedAtMs)) return false;
  const age = nowMs - unlockedAtMs;
  return age >= -60_000 && age < NEW_BADGE_DURATION_MS;
}

export function pruneExpiredUnlockBadges(
  unlockBadges?: Record<string, string>,
  nowMs: number = Date.now(),
): Record<string, string> {
  if (!unlockBadges || typeof unlockBadges !== 'object') return {};
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(unlockBadges)) {
    if (typeof value !== 'string') continue;
    const unlockedAtMs = Date.parse(value);
    if (!Number.isFinite(unlockedAtMs)) continue;
    const age = nowMs - unlockedAtMs;
    if (age >= -60_000 && age < NEW_BADGE_DURATION_MS) {
      next[key] = value;
    }
  }
  return next;
}

export function recordLevelUnlockBadges(
  existing: Record<string, string> | undefined,
  unlockedLevel: JourneyLevelDef,
  nowMs: number = Date.now(),
): Record<string, string> {
  const next = pruneExpiredUnlockBadges(existing, nowMs);
  const stamp = new Date(nowMs).toISOString();
  for (const feat of unlockedLevel.unlocks) {
    next[feat] = stamp;
  }
  return next;
}

export function getActiveNewFeaturesSet(
  unlockBadges?: Record<string, string>,
  nowMs: number = Date.now(),
): Set<UnlockFeatureId> {
  const set = new Set<UnlockFeatureId>();
  if (!unlockBadges) return set;
  for (const level of JOURNEY_LEVELS) {
    for (const feat of level.unlocks) {
      if (isFeatureNew(feat, unlockBadges, nowMs)) {
        set.add(feat);
      }
    }
  }
  return set;
}
