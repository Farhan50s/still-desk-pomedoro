export type UnlockItemType =
  | 'feature'
  | 'sound'
  | 'audioControl'
  | 'preset'
  | 'chime'
  | 'backdrop'
  | 'theme';

export interface UnlockRegistryItem {
  id: string;
  type: UnlockItemType;
  unlockLevel: number;
  label: string;
  description: string;
}

export const MAX_UNLOCK_LEVEL = 12;

/**
 * Single centralized unlock registry driving all retroactive Quiet Journey unlocks (Lv. 1 -> Lv. 12).
 * Unlock state is always derived dynamically via `currentLevel >= item.unlockLevel` (never persisted as static booleans),
 * so adding any new item at an earlier level automatically grants it to users already past that level.
 */
export const UNLOCK_REGISTRY: UnlockRegistryItem[] = [
  // ── Level 1: Calm Essentials (always open from zero condition) ───────────────
  {
    id: 'timer',
    type: 'feature',
    unlockLevel: 1,
    label: 'Calm Pomodoro Timer',
    description: 'Unhurried focus sessions with soft short and long breaks.',
  },
  {
    id: 'scratchpad',
    type: 'feature',
    unlockLevel: 1,
    label: 'Brain Dump',
    description: 'Park stray thoughts without breaking your current focus.',
  },
  {
    id: 'soundscape',
    type: 'feature',
    unlockLevel: 1,
    label: 'Starter Soundscape',
    description: 'Blend 4 relaxing starter ambient sounds live in your browser.',
  },
  {
    id: 'signIn',
    type: 'feature',
    unlockLevel: 1,
    label: 'Sign In & Cloud Sync',
    description: 'Sync your desk privately across devices anytime.',
  },
  {
    id: 'guestMode',
    type: 'feature',
    unlockLevel: 1,
    label: 'Guest Mode',
    description: 'Start fresh locally in your browser with zero setup.',
  },
  {
    id: 'offlineSync',
    type: 'feature',
    unlockLevel: 1,
    label: 'Offline Sync',
    description: 'Keep working offline with automatic sync on reconnect.',
  },
  {
    id: 'sound:rain',
    type: 'sound',
    unlockLevel: 1,
    label: 'Soft Rain',
    description: 'Gentle stereo rainfall with soft water droplets.',
  },
  {
    id: 'sound:brown',
    type: 'sound',
    unlockLevel: 1,
    label: 'Deep Brown Noise',
    description: 'Low, cozy masking noise for steady concentration.',
  },
  {
    id: 'sound:wind',
    type: 'sound',
    unlockLevel: 1,
    label: 'Pine Wind',
    description: 'Slow breathing breeze drifting through quiet pines.',
  },
  {
    id: 'sound:fireplace',
    type: 'sound',
    unlockLevel: 1,
    label: 'Hearth Fire',
    description: 'Warm ember glow with gentle occasional crackles.',
  },
  {
    id: 'chime:bowl',
    type: 'chime',
    unlockLevel: 1,
    label: 'Singing Bowl',
    description: 'Warm harmonic resonance when a session completes.',
  },
  {
    id: 'backdrop:minimal',
    type: 'backdrop',
    unlockLevel: 1,
    label: 'Pure Calm',
    description: 'Clean, distraction-free surface matching your active theme.',
  },
  {
    id: 'theme:light',
    type: 'theme',
    unlockLevel: 1,
    label: 'Light Mist',
    description: 'Soft daylight sage palette.',
  },

  // ── Level 2: First Step ──────────────────────────────────────────────────────
  {
    id: 'tasks',
    type: 'feature',
    unlockLevel: 2,
    label: 'Tasks',
    description: 'Add clear focus tasks and track pomodoros spent on each.',
  },
  {
    id: 'sound:pink',
    type: 'sound',
    unlockLevel: 2,
    label: 'Warm Pink Noise',
    description: 'Balanced velvet hush smoothed for long sessions.',
  },
  {
    id: 'chime:bell',
    type: 'chime',
    unlockLevel: 2,
    label: 'Soft Bell',
    description: 'Pure lingering bell tone for gentle transitions.',
  },

  // ── Level 3: Soft Atmosphere ─────────────────────────────────────────────────
  {
    id: 'soundDrawer',
    type: 'feature',
    unlockLevel: 3,
    label: 'Top-Bar Soundscape Drawer',
    description: 'Open your ambient mixer quickly from any view.',
  },
  {
    id: 'sound:cafe',
    type: 'sound',
    unlockLevel: 3,
    label: 'Coffee Shop',
    description: 'Warm distant room murmur for lively stillness.',
  },
  {
    id: 'preset:cozy-cabin',
    type: 'preset',
    unlockLevel: 3,
    label: 'Cozy Cabin',
    description: 'One-click hearth embers, pine wind, and deep brown noise.',
  },

  // ── Level 4: Quiet Sanctuary ─────────────────────────────────────────────────
  {
    id: 'zen',
    type: 'feature',
    unlockLevel: 4,
    label: 'Zen Mode',
    description: 'Immersive fullscreen focus with frosted sound controls.',
  },
  {
    id: 'backdrop:morning',
    type: 'backdrop',
    unlockLevel: 4,
    label: 'Morning Desk',
    description: 'Soft dawn light over a calm wooden desk.',
  },
  {
    id: 'audio:fade',
    type: 'audioControl',
    unlockLevel: 4,
    label: 'Fade Transition',
    description: 'Adjust how softly ambient layers fade in and out.',
  },

  // ── Level 5: Warm Pages ──────────────────────────────────────────────────────
  {
    id: 'miniTimer',
    type: 'feature',
    unlockLevel: 5,
    label: 'Floating Mini Timer',
    description: 'Pop out a quiet desktop timer while working elsewhere.',
  },
  {
    id: 'theme:paper',
    type: 'theme',
    unlockLevel: 5,
    label: 'Warm Paper',
    description: 'Quiet cream notebook palette for gentle reading.',
  },
  {
    id: 'sound:library',
    type: 'sound',
    unlockLevel: 5,
    label: 'Quiet Library',
    description: 'Still wooden room tone with delicate page turns.',
  },

  // ── Level 6: Your Own Pace ───────────────────────────────────────────────────
  {
    id: 'flowtime',
    type: 'feature',
    unlockLevel: 6,
    label: 'Flowtime',
    description: 'Focus freely with a gentle count-up timer and earned breaks.',
  },
  {
    id: 'sound:waves',
    type: 'sound',
    unlockLevel: 6,
    label: 'Ocean Waves',
    description: 'Slow rolling tide synchronized to a calm breathing rhythm.',
  },
  {
    id: 'preset:ocean-breath',
    type: 'preset',
    unlockLevel: 6,
    label: 'Ocean Breath',
    description: 'One-click rolling waves, warm pink noise, and ambient drone.',
  },

  // ── Level 7: Gentle Labels ───────────────────────────────────────────────────
  {
    id: 'tags',
    type: 'feature',
    unlockLevel: 7,
    label: 'Tags',
    description: 'Organize tasks and notes with soft color-coded labels.',
  },
  {
    id: 'sound:brook',
    type: 'sound',
    unlockLevel: 7,
    label: 'Forest Brook',
    description: 'Soft bubbling stream across subtle stereo space.',
  },
  {
    id: 'sound:vinyl',
    type: 'sound',
    unlockLevel: 7,
    label: 'Vinyl Crackle',
    description: 'Subtle analog warmth and delicate dust texture.',
  },
  {
    id: 'chime:marimba',
    type: 'chime',
    unlockLevel: 7,
    label: 'Wood Marimba',
    description: 'Gentle ascending wooden triad.',
  },

  // ── Level 8: Study Notebook ──────────────────────────────────────────────────
  {
    id: 'notes',
    type: 'feature',
    unlockLevel: 8,
    label: 'Notes & Task Links',
    description: 'Keep study reflections and link any task to its note.',
  },
  {
    id: 'backdrop:rainy',
    type: 'backdrop',
    unlockLevel: 8,
    label: 'Rainy Window',
    description: 'Soft overcast window light for deep reading.',
  },
  {
    id: 'audio:warmth',
    type: 'audioControl',
    unlockLevel: 8,
    label: 'Warmth & Softness',
    description: 'Shape the master low-pass warmth of every ambient sound.',
  },
  {
    id: 'preset:rainy-study',
    type: 'preset',
    unlockLevel: 8,
    label: 'Rainy Study',
    description: 'One-click soft rain, library hush, and warm vinyl.',
  },

  // ── Level 9: Quiet Patterns ──────────────────────────────────────────────────
  {
    id: 'insights',
    type: 'feature',
    unlockLevel: 9,
    label: 'Insights & Peak Hours',
    description: 'Explore streaks, trends, and your peak focus hours.',
  },
  {
    id: 'sound:thunder',
    type: 'sound',
    unlockLevel: 9,
    label: 'Distant Thunder',
    description: 'Rare, far-away rolling low rumble beneath the rain.',
  },
  {
    id: 'sound:crickets',
    type: 'sound',
    unlockLevel: 9,
    label: 'Night Crickets',
    description: 'Quiet meadow dusk ambience with gentle trills.',
  },
  {
    id: 'preset:quiet-cafe',
    type: 'preset',
    unlockLevel: 9,
    label: 'Quiet Café',
    description: 'One-click warm murmur, light rain, and soft hum.',
  },

  // ── Level 10: Quick Command ──────────────────────────────────────────────────
  {
    id: 'commandPalette',
    type: 'feature',
    unlockLevel: 10,
    label: 'Command Palette',
    description: 'Open quick keyboard/tap actions anywhere with Cmd/Ctrl+K.',
  },
  {
    id: 'sound:train',
    type: 'sound',
    unlockLevel: 10,
    label: 'Distant Train',
    description: 'Hypnotic low night-rail cadence through quiet countryside.',
  },
  {
    id: 'audio:drift',
    type: 'audioControl',
    unlockLevel: 10,
    label: 'Natural Drift',
    description: 'Add gentle organic swells so layers breathe naturally.',
  },
  {
    id: 'chime:chime',
    type: 'chime',
    unlockLevel: 10,
    label: 'Wind Chime',
    description: 'Airy high harmonic pair for light breaks.',
  },

  // ── Level 11: Evening Calm ───────────────────────────────────────────────────
  {
    id: 'breathing',
    type: 'feature',
    unlockLevel: 11,
    label: 'Guided Breathing',
    description: 'Slow animated inhale-exhale pacer for restful resets.',
  },
  {
    id: 'theme:dark',
    type: 'theme',
    unlockLevel: 11,
    label: 'Evening Pine',
    description: 'Low-glare twilight theme for late quiet sessions.',
  },
  {
    id: 'backdrop:library',
    type: 'backdrop',
    unlockLevel: 11,
    label: 'Quiet Library',
    description: 'Warm wooden shelves bathed in soft lamp light.',
  },
  {
    id: 'preset:deep-night',
    type: 'preset',
    unlockLevel: 11,
    label: 'Deep Night',
    description: 'One-click night train, crickets, and deep brown noise.',
  },

  // ── Level 12: Stilldesk Atelier ──────────────────────────────────────────────
  {
    id: 'mcp',
    type: 'feature',
    unlockLevel: 12,
    label: 'AI & MCP Access',
    description: 'Connect personal AI agents via your private Bearer token.',
  },
  {
    id: 'sound:drone',
    type: 'sound',
    unlockLevel: 12,
    label: 'Ambient Drone',
    description: 'Warm evolving harmonic pad for deep immersion.',
  },
  {
    id: 'sound:binaural',
    type: 'sound',
    unlockLevel: 12,
    label: '40 Hz Focus Hum',
    description: 'Soft stereo 40 Hz beat crafted for headphones.',
  },
];

const REGISTRY_BY_ID = new Map<string, UnlockRegistryItem>(
  UNLOCK_REGISTRY.map((item) => [item.id, item]),
);

export function getRegistryItem(id: string): UnlockRegistryItem | undefined {
  return REGISTRY_BY_ID.get(id);
}

export function getUnlockLevelForItem(id: string): number {
  return REGISTRY_BY_ID.get(id)?.unlockLevel ?? 1;
}

export function isRegistryItemUnlocked(
  id: string,
  currentLevel: number,
  unlockAllOverride = false,
): boolean {
  if (unlockAllOverride) return true;
  const item = REGISTRY_BY_ID.get(id);
  if (!item) return true;
  return currentLevel >= item.unlockLevel;
}

export function getUnlockedRegistryIds(
  currentLevel: number,
  unlockAllOverride = false,
): Set<string> {
  const unlocked = new Set<string>();
  for (const item of UNLOCK_REGISTRY) {
    if (unlockAllOverride || currentLevel >= item.unlockLevel) {
      unlocked.add(item.id);
    }
  }
  return unlocked;
}

export function getRegistryItemsForLevel(
  levelNumber: number,
  registry: UnlockRegistryItem[] = UNLOCK_REGISTRY,
): UnlockRegistryItem[] {
  return registry.filter((item) => item.unlockLevel === levelNumber);
}

export function getRegistryUnlockTooltip(id: string): string {
  const item = REGISTRY_BY_ID.get(id);
  if (!item || item.unlockLevel <= 1) return 'Available from the start';
  return `Unlocks at Lv. ${item.unlockLevel}`;
}
