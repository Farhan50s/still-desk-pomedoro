import type { AppView, DeskSettings, FocusSession } from '../types/desk.ts';
import {
  MAX_UNLOCK_LEVEL,
  UNLOCK_REGISTRY,
  getRegistryItem,
  getRegistryItemsForLevel,
  getUnlockedRegistryIds,
  getUnlockLevelForItem,
  isRegistryItemUnlocked,
  type UnlockRegistryItem,
} from './unlockRegistry.ts';

export {
  MAX_UNLOCK_LEVEL,
  UNLOCK_REGISTRY,
  getRegistryItem,
  getRegistryItemsForLevel,
  getUnlockedRegistryIds,
  getUnlockLevelForItem,
  isRegistryItemUnlocked,
  type UnlockItemType,
  type UnlockRegistryItem,
} from './unlockRegistry.ts';

export type UnlockFeatureId =
  | 'timer'
  | 'tasks'
  | 'soundscape'
  | 'soundDrawer'
  | 'zen'
  | 'scratchpad'
  | 'miniTimer'
  | 'flowtime'
  | 'tags'
  | 'notes'
  | 'insights'
  | 'commandPalette'
  | 'breathing'
  | 'mcp';

export interface JourneyLevelDef {
  level: number;
  title: string;
  requiredPomodoros: number;
  xpRequired: number;
  nextLevelXp: number;
  unlocks: UnlockFeatureId[];
  registryItems: UnlockRegistryItem[];
  unlockLabel: string;
  unlockSummary: string;
  targetView?: AppView;
  highlightTarget?: UnlockFeatureId;
  ctaLabel?: string;
  encouragement?: string;
}

export const XP_PER_POMODORO = 50;
export const XP_BASE_SPAN = 50;
export const XP_SPAN_STEP = 15;
export const NEW_BADGE_DURATION_MS = 24 * 60 * 60 * 1000;
export const MAX_CORE_LEVEL = MAX_UNLOCK_LEVEL;

/**
 * Deterministic, strictly increasing XP required to advance from `level` to `level + 1`.
 * Gentle linear step (+15 XP per level) ensures steady calm progress forever with zero level cap.
 */
export function getXpSpanForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return XP_BASE_SPAN + (safeLevel - 1) * XP_SPAN_STEP;
}

/**
 * Deterministic cumulative total XP required to reach `level` (Lv. 1 = 0 XP).
 */
export function getTotalXpForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  if (safeLevel === 1) return 0;
  const n = safeLevel - 1;
  return n * XP_BASE_SPAN + (XP_SPAN_STEP * n * (n - 1)) / 2;
}

export interface DerivedLevelStats {
  totalXp: number;
  currentLevel: number;
  currentLevelXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpRequiredForNext: number;
  xpToNext: number;
  progressPct: number;
}

/**
 * Pure formula-driven level derivation with no hard maximum level cap.
 * Works identically for Lv. 1, 12, 20, 50, or 500+.
 */
export function deriveLevelFromXp(rawTotalXp: number): DerivedLevelStats {
  const totalXp = Number.isFinite(rawTotalXp) ? Math.max(0, Math.floor(rawTotalXp)) : 0;

  let level = 1;
  let threshold = 0;
  while (true) {
    const span = getXpSpanForLevel(level);
    if (totalXp < threshold + span) {
      const xpIntoLevel = totalXp - threshold;
      return {
        totalXp,
        currentLevel: level,
        currentLevelXp: threshold,
        nextLevelXp: threshold + span,
        xpIntoLevel,
        xpRequiredForNext: span,
        xpToNext: span - xpIntoLevel,
        progressPct: Math.min(100, Math.round((xpIntoLevel / Math.max(1, span)) * 100)),
      };
    }
    threshold += span;
    level += 1;
  }
}

export function countCompletedFocusPomodoros(sessions: FocusSession[]): number {
  return sessions.filter((s) => s.mode === 'focus' || s.mode === 'flowtime').length;
}

export function computeTotalXp(sessions: FocusSession[], storedTotalXp?: number): number {
  const fromSessions = countCompletedFocusPomodoros(sessions) * XP_PER_POMODORO;
  const fromStored =
    typeof storedTotalXp === 'number' && Number.isFinite(storedTotalXp)
      ? Math.max(0, Math.floor(storedTotalXp))
      : 0;
  return Math.max(fromSessions, fromStored);
}

const CORE_LEVEL_META: Record<
  number,
  {
    title: string;
    unlockLabel: string;
    unlockSummary: string;
    targetView?: AppView;
    highlightTarget?: UnlockFeatureId;
    ctaLabel?: string;
    encouragement?: string;
  }
> = {
  1: {
    title: 'Quiet Start',
    unlockLabel: 'Calm Essentials',
    unlockSummary: 'Timer, Brain Dump, 4 starter sounds, Sign In, Guest Mode & Offline Sync are ready.',
    targetView: 'focus',
  },
  2: {
    title: 'First Step',
    unlockLabel: 'Tasks, Pink Noise & Soft Bell',
    unlockSummary: 'Organize clear focus tasks, soften noise with Pink Noise, and try Soft Bell.',
    targetView: 'tasks',
    highlightTarget: 'tasks',
    ctaLabel: 'Open Tasks',
    encouragement: 'You showed up for yourself today. That is where good things begin.',
  },
  3: {
    title: 'Soft Atmosphere',
    unlockLabel: 'Soundscape Drawer & Cozy Cabin',
    unlockSummary: 'Open your sound mixer from any view and blend Coffee Shop or Cozy Cabin.',
    targetView: 'focus',
    highlightTarget: 'soundscape',
    ctaLabel: 'Try Soundscape',
    encouragement: 'Quiet consistency adds up. You are making room for gentler focus.',
  },
  4: {
    title: 'Quiet Sanctuary',
    unlockLabel: 'Zen Mode & Morning Desk',
    unlockSummary: 'Step into fullscreen calm with Morning Desk photo and smooth fade transitions.',
    targetView: 'focus',
    highlightTarget: 'zen',
    ctaLabel: 'Enter Zen Mode',
    encouragement: 'Your quiet space is taking shape — calm, unhurried, and completely yours.',
  },
  5: {
    title: 'Warm Pages',
    unlockLabel: 'Warm Paper & Mini Timer',
    unlockSummary: 'Read gently in Warm Paper theme, hear Quiet Library, and pop out Mini Timer.',
    targetView: 'focus',
    highlightTarget: 'miniTimer',
    ctaLabel: 'Keep focusing',
    encouragement: 'Steady, unhurried work carries you far. Enjoy the warmth of your desk.',
  },
  6: {
    title: 'Your Own Pace',
    unlockLabel: 'Flowtime & Ocean Waves',
    unlockSummary: 'Focus freely with count-up Flowtime, rolling Ocean Waves, and Ocean Breath.',
    targetView: 'focus',
    highlightTarget: 'flowtime',
    ctaLabel: 'Try Flowtime',
    encouragement: 'Trust your own rhythm. Deep focus grows softly when you stop rushing.',
  },
  7: {
    title: 'Gentle Labels',
    unlockLabel: 'Tags, Brook, Vinyl & Marimba',
    unlockSummary: 'Group work with soft Tags and layer Forest Brook, Vinyl Crackle, or Wood Marimba.',
    targetView: 'tags',
    highlightTarget: 'tags',
    ctaLabel: 'Open Tags',
    encouragement: 'Clarity comes gently. Every small session makes your workspace feel lighter.',
  },
  8: {
    title: 'Study Notebook',
    unlockLabel: 'Notes, Rainy Window & Warmth',
    unlockSummary: 'Link reflections to tasks, try Rainy Window, and shape Warmth & Rainy Study.',
    targetView: 'notes',
    highlightTarget: 'notes',
    ctaLabel: 'Open Notes',
    encouragement: 'You are building something meaningful, one quiet round at a time.',
  },
  9: {
    title: 'Quiet Patterns',
    unlockLabel: 'Insights, Thunder & Crickets',
    unlockSummary: 'Spot your peak focus hours and layer Distant Thunder, Night Crickets, or Quiet Café.',
    targetView: 'insights',
    highlightTarget: 'insights',
    ctaLabel: 'View Insights',
    encouragement: 'Look how softly your consistency adds up across quiet days.',
  },
  10: {
    title: 'Quick Command',
    unlockLabel: 'Command Palette & Natural Drift',
    unlockSummary: 'Press Cmd/Ctrl+K anywhere, ride Distant Train, and add gentle Natural Drift.',
    targetView: 'focus',
    ctaLabel: 'Keep focusing',
    encouragement: 'Effortless flow is built from tiny, thoughtful rituals repeated kindly.',
  },
  11: {
    title: 'Evening Calm',
    unlockLabel: 'Evening Pine & Guided Breathing',
    unlockSummary: 'Unwind in Evening Pine dark mode with Guided Breathing, Quiet Library & Deep Night.',
    targetView: 'focus',
    highlightTarget: 'breathing',
    ctaLabel: 'Try Breathing',
    encouragement: 'Rest is part of the craft. Pause softly whenever you need a breath.',
  },
  12: {
    title: 'Stilldesk Atelier',
    unlockLabel: 'AI & MCP, Drone & 40 Hz Hum',
    unlockSummary: 'Every tool is open — including personal MCP access, Ambient Drone & 40 Hz Hum.',
    targetView: 'focus',
    highlightTarget: 'mcp',
    ctaLabel: 'Keep focusing',
    encouragement: 'You made a calm habit truly yours. Your quiet journey keeps growing from here.',
  },
};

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
  'Deep presence is built one peaceful session at a time.',
  'Your consistency speaks quietly and carries far.',
  'All tools are yours; this calm habit is even more so.',
];

export function isOngoingLevel(levelNumber: number): boolean {
  return levelNumber > MAX_CORE_LEVEL;
}

export function getOngoingLevelTitle(levelNumber: number): string {
  const index = Math.max(0, levelNumber - (MAX_CORE_LEVEL + 1)) % ONGOING_TITLES.length;
  return ONGOING_TITLES[index];
}

function buildLevelDef(levelNumber: number): JourneyLevelDef {
  const safeLevel = Math.max(1, Math.floor(levelNumber));
  const xpRequired = getTotalXpForLevel(safeLevel);
  const nextLevelXp = getTotalXpForLevel(safeLevel + 1);
  const requiredPomodoros = Math.ceil(xpRequired / XP_PER_POMODORO);
  const registryItems = getRegistryItemsForLevel(safeLevel);
  const featureUnlocks = registryItems
    .filter((item) => item.type === 'feature')
    .map((item) => item.id as UnlockFeatureId)
    .filter((id) => id !== ('signIn' as string) && id !== ('guestMode' as string) && id !== ('offlineSync' as string));

  if (safeLevel <= MAX_CORE_LEVEL) {
    const meta = CORE_LEVEL_META[safeLevel];
    return {
      level: safeLevel,
      title: meta.title,
      requiredPomodoros,
      xpRequired,
      nextLevelXp,
      unlocks: featureUnlocks,
      registryItems,
      unlockLabel: meta.unlockLabel,
      unlockSummary: meta.unlockSummary,
      targetView: meta.targetView,
      highlightTarget: meta.highlightTarget,
      ctaLabel: meta.ctaLabel,
      encouragement: meta.encouragement,
    };
  }

  const stepsPastCore = safeLevel - MAX_CORE_LEVEL;
  return {
    level: safeLevel,
    title: getOngoingLevelTitle(safeLevel),
    requiredPomodoros,
    xpRequired,
    nextLevelXp,
    unlocks: [],
    registryItems: [],
    unlockLabel: 'Milestone Reached',
    unlockSummary: 'Every core tool, sound, backdrop & theme is open. Your calm journey keeps growing.',
    targetView: 'focus',
    ctaLabel: 'Keep focusing',
    encouragement: ONGOING_ENCOURAGEMENTS[(stepsPastCore - 1) % ONGOING_ENCOURAGEMENTS.length],
  };
}

export const JOURNEY_LEVELS: JourneyLevelDef[] = Array.from(
  { length: MAX_CORE_LEVEL },
  (_, idx) => buildLevelDef(idx + 1),
);

export interface JourneyProgress {
  completedPomodoros: number;
  xp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpRequiredForNext: number;
  xpToNext: number;
  currentLevel: JourneyLevelDef;
  nextLevel: JourneyLevelDef;
  pomodorosToNext: number;
  progressPct: number; // 0 to 100 toward next level
  unlockedAll: boolean;
  isOngoing: boolean;
  unlockedFeatures: Set<UnlockFeatureId>;
  unlockedIds: Set<string>;
}

export function computeJourneyProgress(
  sessions: FocusSession[],
  unlockAllOverride = false,
  storedTotalXp?: number,
): JourneyProgress {
  const completedPomodoros = countCompletedFocusPomodoros(sessions);
  const totalXp = computeTotalXp(sessions, storedTotalXp);
  const stats = deriveLevelFromXp(totalXp);

  const currentLevel = buildLevelDef(stats.currentLevel);
  const nextLevel = buildLevelDef(stats.currentLevel + 1);
  const pomodorosToNext = Math.ceil(stats.xpToNext / XP_PER_POMODORO);
  const isOngoing = stats.currentLevel >= MAX_CORE_LEVEL;
  const unlockedAll = Boolean(unlockAllOverride) || stats.currentLevel >= MAX_CORE_LEVEL;

  const unlockedIds = getUnlockedRegistryIds(stats.currentLevel, unlockAllOverride);
  const unlockedFeatures = new Set<UnlockFeatureId>();
  for (const item of UNLOCK_REGISTRY) {
    if (item.type === 'feature' && unlockedIds.has(item.id)) {
      unlockedFeatures.add(item.id as UnlockFeatureId);
    }
  }

  return {
    completedPomodoros,
    xp: stats.totalXp,
    currentLevelXp: stats.currentLevelXp,
    nextLevelXp: stats.nextLevelXp,
    xpIntoLevel: stats.xpIntoLevel,
    xpRequiredForNext: stats.xpRequiredForNext,
    xpToNext: stats.xpToNext,
    currentLevel,
    nextLevel,
    pomodorosToNext,
    progressPct: stats.progressPct,
    unlockedAll,
    isOngoing,
    unlockedFeatures,
    unlockedIds,
  };
}

export function isFeatureUnlocked(
  progress: JourneyProgress,
  feature: UnlockFeatureId,
): boolean {
  return progress.unlockedIds.has(feature);
}

export function isItemUnlocked(
  progress: JourneyProgress,
  registryId: string,
): boolean {
  if (progress.unlockedAll) return true;
  return isRegistryItemUnlocked(registryId, progress.currentLevel.level, false);
}

export function getLevelDef(levelNumber: number): JourneyLevelDef | null {
  if (!Number.isFinite(levelNumber) || levelNumber < 1) return null;
  return buildLevelDef(levelNumber);
}

export function getFeatureUnlockLevel(
  feature: UnlockFeatureId | string,
): JourneyLevelDef | null {
  const item = getRegistryItem(feature);
  if (!item) return null;
  return buildLevelDef(item.unlockLevel);
}

export function getFeatureUnlockTooltip(feature: UnlockFeatureId | string): string {
  const item = getRegistryItem(feature);
  if (!item || item.unlockLevel <= 1) return 'Available from the start';
  const lvl = buildLevelDef(item.unlockLevel);
  return `Unlocks at Level ${lvl.level} (${lvl.title}) · ${lvl.xpRequired} XP`;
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

export function getUnlockAvailabilityText(level: JourneyLevelDef): string {
  if (level.level === 1) {
    return `${level.unlockLabel} are ready`;
  }
  if (isOngoingLevel(level.level)) {
    return 'All core tools remain open';
  }
  const label = level.unlockLabel.trim();
  const isPlural =
    level.unlocks.length > 1 ||
    label.includes('&') ||
    label.includes(',') ||
    label === 'Tasks' ||
    label === 'Insights' ||
    label === 'Notes';
  return `${label} ${isPlural ? 'are' : 'is'} now open`;
}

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
