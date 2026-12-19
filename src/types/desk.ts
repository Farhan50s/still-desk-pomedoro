export type TimerMode = 'focus' | 'shortBreak' | 'longBreak' | 'flowtime';

export type AppView = 'focus' | 'tasks' | 'tags' | 'insights' | 'notes';

export type DeskTheme = 'light' | 'paper' | 'dark';

export type TagColorId = 'sage' | 'sky' | 'plum' | 'amber' | 'rose' | 'slate';

export type ChimeTone = 'bowl' | 'bell' | 'marimba' | 'chime';

export type AmbientChannelId =
  | 'rain'
  | 'fireplace'
  | 'cafe'
  | 'wind'
  | 'brown'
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
}

export const AMBIENT_CHANNELS: Array<{
  id: AmbientChannelId;
  label: string;
  hint: string;
}> = [
  { id: 'rain', label: 'Soft Rain', hint: 'Filtered rainfall' },
  { id: 'fireplace', label: 'Hearth', hint: 'Warm crackle' },
  { id: 'cafe', label: 'Quiet Room', hint: 'Distant murmur' },
  { id: 'wind', label: 'Pine Wind', hint: 'Gentle breeze' },
  { id: 'brown', label: 'Brown Noise', hint: 'Deep masking' },
  { id: 'binaural', label: '40 Hz Hum', hint: 'Headphones focus' },
];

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
    src: '/src/assets/images/zen_morning_desk_1797659677763.jpg',
  },
  {
    id: 'rainy',
    label: 'Rainy Window',
    src: '/src/assets/images/zen_rainy_window_1797659678370.jpg',
  },
  {
    id: 'library',
    label: 'Quiet Library',
    src: '/src/assets/images/zen_quiet_library_1797659680766.jpg',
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
  ambientVolumes: {
    rain: 0,
    fireplace: 0,
    cafe: 0,
    wind: 0,
    brown: 0,
    binaural: 0,
  },
  notificationsEnabled: false,
  wakeLockEnabled: false,
  darkMode: false,
  theme: 'light',
  zenBackdrop: 'morning',
  unlockAllFeatures: false,
};
