export type TimerMode = 'focus' | 'shortBreak' | 'longBreak' | 'flowtime';

export type AppView = 'focus' | 'tasks' | 'tags' | 'insights' | 'notes';

export type DeskTheme = 'light' | 'paper' | 'dark';

export type TagColorId = 'sage' | 'sky' | 'plum' | 'amber' | 'rose' | 'slate';

export type ChimeTone = 'bowl' | 'bell' | 'marimba' | 'chime';

export type AmbientCategoryId = 'nature' | 'cozy' | 'focus';

export type AmbientChannelId =
  | 'rain'
  | 'thunder'
  | 'waves'
  | 'brook'
  | 'wind'
  | 'crickets'
  | 'fireplace'
  | 'library'
  | 'cafe'
  | 'vinyl'
  | 'train'
  | 'pink'
  | 'brown'
  | 'drone'
  | 'binaural';

export type BackdropId = 'minimal' | 'morning' | 'rainy' | 'library';

export type TaskCategory = 'Study' | 'Deep Work' | 'Reading' | 'Writing' | 'Admin';

export const TASK_CATEGORIES: TaskCategory[] = [
  'Study',
  'Deep Work',
  'Reading',
  'Writing',
  'Admin',
];

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface DeskTag {
  id: string;
  name: string;
  color: TagColorId;
  createdAt: string;
}

export const TAG_COLORS: Array<{
  id: TagColorId;
  label: string;
  swatch: string;
  soft: string;
  text: string;
}> = [
  { id: 'sage', label: 'Sage', swatch: '#346656', soft: '#e6efeb', text: '#244a3e' },
  { id: 'sky', label: 'Mist Blue', swatch: '#3e6480', soft: '#e7eff5', text: '#2c4a61' },
  { id: 'plum', label: 'Heather', swatch: '#635378', soft: '#eeebf2', text: '#4a3d5b' },
  { id: 'amber', label: 'Warm Clay', swatch: '#a36b3c', soft: '#f4ece3', text: '#754b27' },
  { id: 'rose', label: 'Soft Rose', swatch: '#9c5660', soft: '#f5e9eb', text: '#733b43' },
  { id: 'slate', label: 'Stone', swatch: '#5e6b66', soft: '#edf0ee', text: '#414c48' },
];

export interface Task {
  id: string;
  title: string;
  category: TaskCategory;
  estimatedPomodoros: number;
  completedPomodoros: number;
  completed: boolean;
  priority: boolean;
  note: string;
  subtasks: Subtask[];
  tagIds?: string[];
  createdAt: string;
}

export interface FocusSession {
  id: string;
  mode: TimerMode;
  durationMinutes: number;
  completedAt: string; // ISO string
  taskId: string | null;
  taskTitle: string;
  category: TaskCategory | 'General';
  reflection: string;
}

export interface StudyNote {
  id: string;
  title: string;
  content: string;
  category: TaskCategory | 'Journal';
  pinned: boolean;
  linkedTaskId?: string | null;
  tagIds?: string[];
  updatedAt: string;
  createdAt: string;
}

export interface ScratchItem {
  id: string;
  text: string;
  createdAt: string;
}

export interface TimerPreset {
  id: string;
  label: string;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
}

export const TIMER_PRESETS: TimerPreset[] = [
  {
    id: 'classic',
    label: 'Classic',
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    longBreakInterval: 4,
  },
  {
    id: 'deep',
    label: 'Deep Block',
    focusMinutes: 50,
    shortBreakMinutes: 10,
    longBreakMinutes: 20,
    longBreakInterval: 2,
  },
  {
    id: 'sprint',
    label: 'Gentle Sprint',
    focusMinutes: 15,
    shortBreakMinutes: 3,
    longBreakMinutes: 10,
    longBreakInterval: 4,
  },
];

export interface DeskSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  dailyGoalPomodoros: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  chimeEnabled: boolean;
  celebrationSoundEnabled?: boolean;
  chimeTone: ChimeTone;
  chimeVolume: number; // 0 to 1
  halfwayCue: boolean;
  tickEnabled: boolean;
  ambientMuted: boolean;
  ambientVolumes: Record<AmbientChannelId, number>; // 0 to 1
  visibleAmbientChannels?: AmbientChannelId[]; // 6 channels shown as sliders
  ambientWarmth?: number; // 0 (brighter) to 1 (softest/warmest low-pass)
  ambientDrift?: number; // 0 (steady) to 1 (organic gentle swells)
  ambientFadeMs?: number; // smooth fade-in / fade-out duration in ms
  notificationsEnabled: boolean;
  wakeLockEnabled: boolean;
  darkMode: boolean;
  theme?: DeskTheme;
  zenBackdrop: BackdropId;
  unlockAllFeatures?: boolean;
}

export interface DeskData {
  version: number;
  settings: DeskSettings;
  tasks: Task[];
  activeTaskId: string | null;
  sessions: FocusSession[];
  notes: StudyNote[];
  scratchpad: ScratchItem[];
  tags?: DeskTag[];
  /** ISO timestamps for newly unlocked features (shown with a soft "New" badge for 24 hours). */
  unlockBadges?: Record<string, string>;
  /** Total cumulative Quiet Journey XP (level & unlocks are derived dynamically from this). */
  totalXp?: number;
}

export const AMBIENT_CATEGORIES: Array<{
  id: AmbientCategoryId;
  label: string;
}> = [
  { id: 'nature', label: 'Nature' },
  { id: 'cozy', label: 'Cozy' },
  { id: 'focus', label: 'Focus' },
];

export const AMBIENT_CHANNELS: Array<{
  id: AmbientChannelId;
  label: string;
  hint: string;
  category: AmbientCategoryId;
}> = [
  // Nature
  { id: 'rain', label: 'Soft Rain', hint: 'Gentle droplets', category: 'nature' },
  { id: 'thunder', label: 'Distant Thunder', hint: 'Far low rumble', category: 'nature' },
  { id: 'waves', label: 'Ocean Waves', hint: 'Rolling tide', category: 'nature' },
  { id: 'brook', label: 'Forest Brook', hint: 'Soft bubbling stream', category: 'nature' },
  { id: 'wind', label: 'Pine Wind', hint: 'Breathing canopy', category: 'nature' },
  { id: 'crickets', label: 'Night Crickets', hint: 'Quiet meadow dusk', category: 'nature' },
  // Cozy
  { id: 'fireplace', label: 'Hearth Fire', hint: 'Warm ember crackle', category: 'cozy' },
  { id: 'library', label: 'Quiet Library', hint: 'Still room & pages', category: 'cozy' },
  { id: 'cafe', label: 'Coffee Shop', hint: 'Warm distant murmur', category: 'cozy' },
  { id: 'vinyl', label: 'Vinyl Crackle', hint: 'Soft analog dust', category: 'cozy' },
  { id: 'train', label: 'Distant Train', hint: 'Rhythmic night rail', category: 'cozy' },
  // Focus
  { id: 'pink', label: 'Warm Pink Noise', hint: 'Balanced velvet hush', category: 'focus' },
  { id: 'brown', label: 'Deep Brown Noise', hint: 'Low cozy masking', category: 'focus' },
  { id: 'drone', label: 'Ambient Drone', hint: 'Warm harmonic pad', category: 'focus' },
  { id: 'binaural', label: '40 Hz Hum', hint: 'Headphones focus', category: 'focus' },
];

export const VISIBLE_AMBIENT_COUNT = 6;

export const DEFAULT_VISIBLE_AMBIENT_CHANNELS: AmbientChannelId[] = [
  'rain',
  'fireplace',
  'wind',
  'brown',
  'cafe',
  'binaural',
];

export interface SoundscapePreset {
  id: string;
  label: string;
  hint: string;
  volumes: Partial<Record<AmbientChannelId, number>>;
  warmth?: number;
  drift?: number;
}

export const SOUNDSCAPE_PRESETS: SoundscapePreset[] = [
  {
    id: 'rainy-study',
    label: 'Rainy Study',
    hint: 'Soft rain, library hush, warm vinyl',
    volumes: { rain: 0.56, library: 0.34, vinyl: 0.22, thunder: 0.24 },
    warmth: 0.62,
    drift: 0.4,
  },
  {
    id: 'cozy-cabin',
    label: 'Cozy Cabin',
    hint: 'Hearth embers, pine wind, deep brown',
    volumes: { fireplace: 0.62, wind: 0.36, brown: 0.22 },
    warmth: 0.72,
    drift: 0.45,
  },
  {
    id: 'ocean-breath',
    label: 'Ocean Breath',
    hint: 'Rolling waves, warm pink, ambient drone',
    volumes: { waves: 0.62, pink: 0.24, drone: 0.26 },
    warmth: 0.58,
    drift: 0.6,
  },
  {
    id: 'deep-night',
    label: 'Deep Night',
    hint: 'Night train, crickets, deep brown',
    volumes: { train: 0.48, crickets: 0.26, brown: 0.32, rain: 0.22 },
    warmth: 0.76,
    drift: 0.38,
  },
  {
    id: 'quiet-cafe',
    label: 'Quiet Café',
    hint: 'Warm murmur, light rain, soft hum',
    volumes: { cafe: 0.48, rain: 0.34, vinyl: 0.18, drone: 0.18 },
    warmth: 0.55,
    drift: 0.32,
  },
];

const VALID_AMBIENT_IDS = new Set<AmbientChannelId>(AMBIENT_CHANNELS.map((c) => c.id));

export function createZeroAmbientVolumes(): Record<AmbientChannelId, number> {
  return {
    rain: 0,
    thunder: 0,
    waves: 0,
    brook: 0,
    wind: 0,
    crickets: 0,
    fireplace: 0,
    library: 0,
    cafe: 0,
    vinyl: 0,
    train: 0,
    pink: 0,
    brown: 0,
    drone: 0,
    binaural: 0,
  };
}

export function normalizeAmbientVolumes(
  raw?: Partial<Record<string, unknown>> | null,
): Record<AmbientChannelId, number> {
  const out = createZeroAmbientVolumes();
  if (!raw || typeof raw !== 'object') return out;
  for (const ch of AMBIENT_CHANNELS) {
    const val = raw[ch.id];
    if (typeof val === 'number' && Number.isFinite(val)) {
      out[ch.id] = Math.max(0, Math.min(1, val));
    }
  }
  return out;
}

export function normalizeVisibleAmbientChannels(
  raw?: unknown,
): AmbientChannelId[] {
  const picked: AmbientChannelId[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (
        typeof item === 'string' &&
        VALID_AMBIENT_IDS.has(item as AmbientChannelId) &&
        !picked.includes(item as AmbientChannelId)
      ) {
        picked.push(item as AmbientChannelId);
      }
      if (picked.length === VISIBLE_AMBIENT_COUNT) return picked;
    }
  }
  for (const id of DEFAULT_VISIBLE_AMBIENT_CHANNELS) {
    if (!picked.includes(id)) picked.push(id);
    if (picked.length === VISIBLE_AMBIENT_COUNT) return picked;
  }
  for (const ch of AMBIENT_CHANNELS) {
    if (!picked.includes(ch.id)) picked.push(ch.id);
    if (picked.length === VISIBLE_AMBIENT_COUNT) return picked;
  }
  return picked;
}

export function computePresetVisibleChannels(
  presetVolumes: Partial<Record<AmbientChannelId, number>>,
  currentVisible: AmbientChannelId[],
): AmbientChannelId[] {
  const activePresetIds = (Object.entries(presetVolumes) as Array<[AmbientChannelId, number]>)
    .filter(([id, vol]) => typeof vol === 'number' && vol > 0.01 && VALID_AMBIENT_IDS.has(id))
    .map(([id]) => id);
  const merged: AmbientChannelId[] = [];
  for (const id of activePresetIds) {
    if (!merged.includes(id)) merged.push(id);
    if (merged.length === VISIBLE_AMBIENT_COUNT) return merged;
  }
  for (const id of normalizeVisibleAmbientChannels(currentVisible)) {
    if (!merged.includes(id)) merged.push(id);
    if (merged.length === VISIBLE_AMBIENT_COUNT) return merged;
  }
  return normalizeVisibleAmbientChannels(merged);
}

export const CHIME_OPTIONS: Array<{
  id: ChimeTone;
  label: string;
  hint: string;
}> = [
  { id: 'bowl', label: 'Singing Bowl', hint: 'Warm harmonic resonance' },
  { id: 'bell', label: 'Soft Bell', hint: 'Pure lingering tone' },
  { id: 'marimba', label: 'Wood Marimba', hint: 'Gentle ascending triad' },
  { id: 'chime', label: 'Wind Chime', hint: 'Airy bright pair' },
];

export const ZEN_BACKDROPS: Array<{
  id: BackdropId;
  label: string;
  src: string | null;
}> = [
  { id: 'minimal', label: 'Pure Calm', src: null },
  {
    id: 'morning',
    label: 'Morning Desk',
    src: '/images/zen_morning_desk.jpg',
  },
  {
    id: 'rainy',
    label: 'Rainy Window',
    src: '/images/zen_rainy_window.jpg',
  },
  {
    id: 'library',
    label: 'Quiet Library',
    src: '/images/zen_quiet_library.jpg',
  },
];

export const DEFAULT_SETTINGS: DeskSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakInterval: 4,
  dailyGoalPomodoros: 8,
  autoStartBreaks: false,
  autoStartFocus: false,
  chimeEnabled: true,
  celebrationSoundEnabled: true,
  chimeTone: 'bowl',
  chimeVolume: 0.65,
  halfwayCue: false,
  tickEnabled: false,
  ambientMuted: false,
  ambientVolumes: createZeroAmbientVolumes(),
  visibleAmbientChannels: [...DEFAULT_VISIBLE_AMBIENT_CHANNELS],
  ambientWarmth: 0.55,
  ambientDrift: 0.35,
  ambientFadeMs: 900,
  notificationsEnabled: false,
  wakeLockEnabled: false,
  darkMode: false,
  theme: 'light',
  zenBackdrop: 'minimal',
  unlockAllFeatures: false,
};
