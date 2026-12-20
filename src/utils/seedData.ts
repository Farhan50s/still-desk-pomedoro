import {
  DEFAULT_SETTINGS,
  type DeskData,
  type FocusSession,
  type StudyNote,
  type Task,
  type ScratchItem,
} from '../types/desk.ts';

function isoDaysAgo(daysAgo: number, hour: number, minute: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - daysAgo);
  dt.setHours(hour, minute, 0, 0);
  return dt.toISOString();
}

export function createSeedData(): DeskData {
  const tasks: Task[] = [
    {
      id: 'task-1',
      title: 'Draft literature review outline',
      category: 'Writing',
      estimatedPomodoros: 4,
      completedPomodoros: 2,
      completed: false,
      priority: true,
      note: 'Group sources by methodology before writing the synthesis paragraphs.',
      subtasks: [
        { id: 'sub-1', title: 'Collect three key citations', done: true },
        { id: 'sub-2', title: 'Outline section headings', done: true },
        { id: 'sub-3', title: 'Write thesis transition', done: false },
      ],
      createdAt: isoDaysAgo(3, 9, 0),
    },
    {
      id: 'task-2',
      title: 'Review linear algebra problem set',
      category: 'Study',
      estimatedPomodoros: 3,
      completedPomodoros: 1,
      completed: false,
      priority: false,
      note: 'Re-derive eigenvalue proofs without checking the solution key.',
      subtasks: [
        { id: 'sub-4', title: 'Work through questions 1 to 4', done: true },
        { id: 'sub-5', title: 'Check matrix determinant steps', done: false },
      ],
      createdAt: isoDaysAgo(2, 10, 30),
    },
    {
      id: 'task-3',
      title: 'Read Chapter 5: Attention systems',
      category: 'Reading',
      estimatedPomodoros: 2,
      completedPomodoros: 0,
      completed: false,
      priority: false,
      note: 'Highlight examples that connect to daily study pacing.',
      subtasks: [],
      createdAt: isoDaysAgo(1, 14, 0),
    },
    {
      id: 'task-4',
      title: 'Organize weekly reference folder',
      category: 'Admin',
      estimatedPomodoros: 1,
      completedPomodoros: 1,
      completed: true,
      priority: false,
      note: 'Sorted PDFs into topic subfolders and renamed lecture slides.',
      subtasks: [],
      createdAt: isoDaysAgo(1, 16, 15),
    },
  ];

  const sessions: FocusSession[] = [
    {
      id: 'sess-1',
      mode: 'focus',
      durationMinutes: 25,
      completedAt: isoDaysAgo(0, 9, 10),
      taskId: 'task-1',
      taskTitle: 'Draft literature review outline',
      category: 'Writing',
      reflection: 'Clear outline momentum once I closed extra browser tabs.',
    },
    {
      id: 'sess-2',
      mode: 'focus',
      durationMinutes: 25,
      completedAt: isoDaysAgo(0, 10, 5),
      taskId: 'task-2',
      taskTitle: 'Review linear algebra problem set',
      category: 'Study',
      reflection: 'Slowed down on determinants and it finally clicked.',
    },
    {
      id: 'sess-3',
      mode: 'focus',
      durationMinutes: 25,
      completedAt: isoDaysAgo(1, 9, 30),
      taskId: 'task-1',
      taskTitle: 'Draft literature review outline',
      category: 'Writing',
      reflection: '',
    },
    {
      id: 'sess-4',
      mode: 'focus',
      durationMinutes: 50,
      completedAt: isoDaysAgo(1, 11, 0),
      taskId: 'task-2',
      taskTitle: 'Review linear algebra problem set',
      category: 'Study',
      reflection: 'Deep block worked well before lunch.',
    },
    {
      id: 'sess-5',
      mode: 'focus',
      durationMinutes: 25,
      completedAt: isoDaysAgo(1, 15, 20),
      taskId: 'task-4',
      taskTitle: 'Organize weekly reference folder',
      category: 'Admin',
      reflection: '',
    },
    {
      id: 'sess-6',
      mode: 'focus',
      durationMinutes: 25,
      completedAt: isoDaysAgo(2, 10, 0),
      taskId: null,
      taskTitle: 'Synthesize seminar lecture notes',
      category: 'Reading',
      reflection: '',
    },
    {
      id: 'sess-7',
      mode: 'focus',
      durationMinutes: 50,
      completedAt: isoDaysAgo(2, 14, 15),
      taskId: null,
      taskTitle: 'Build data visualization draft',
      category: 'Deep Work',
      reflection: 'Keeping rain audio low helped soften distractions.',
    },
    {
      id: 'sess-8',
      mode: 'focus',
      durationMinutes: 25,
      completedAt: isoDaysAgo(3, 9, 45),
      taskId: null,
      taskTitle: 'Morning reading block',
      category: 'Reading',
      reflection: '',
    },
    {
      id: 'sess-9',
      mode: 'focus',
      durationMinutes: 25,
      completedAt: isoDaysAgo(3, 13, 10),
      taskId: null,
      taskTitle: 'Draft project methodology',
      category: 'Writing',
      reflection: '',
    },
    {
      id: 'sess-10',
      mode: 'focus',
      durationMinutes: 50,
      completedAt: isoDaysAgo(4, 10, 30),
      taskId: null,
      taskTitle: 'Refactor simulation script',
      category: 'Deep Work',
      reflection: '',
    },
    {
      id: 'sess-11',
      mode: 'focus',
      durationMinutes: 25,
      completedAt: isoDaysAgo(6, 11, 20),
      taskId: null,
      taskTitle: 'Weekly planning & syllabus check',
      category: 'Admin',
      reflection: '',
    },
    {
      id: 'sess-12',
      mode: 'focus',
      durationMinutes: 50,
      completedAt: isoDaysAgo(8, 15, 0),
      taskId: null,
      taskTitle: 'Case study annotation',
      category: 'Study',
      reflection: '',
    },
    {
      id: 'sess-13',
      mode: 'focus',
      durationMinutes: 25,
      completedAt: isoDaysAgo(10, 9, 40),
      taskId: null,
      taskTitle: 'Morning essay drafting',
      category: 'Writing',
      reflection: '',
    },
  ];

  const notes: StudyNote[] = [
    {
      id: 'note-1',
      title: 'Calm study cadence',
      content:
        'Start each morning with one clear task rather than a long backlog.\n\n- Keep the first block short (15–25 minutes) to lower friction.\n- Park stray thoughts in the Brain Dump instead of switching tabs.\n- During breaks, look out a window and let your breathing slow down.',
      category: 'Journal',
      pinned: true,
      createdAt: isoDaysAgo(3, 8, 30),
      updatedAt: isoDaysAgo(0, 9, 12),
    },
    {
      id: 'note-2',
      title: 'Linear algebra quick reminders',
      content:
        'Key relationships to keep in mind during practice sets:\n\n- Det(A) = 0 means A is singular and has a non-trivial null space.\n- Eigenvalues of a symmetric matrix are always real.\n- Always double check row-reduction signs before substituting back.',
      category: 'Study',
      pinned: false,
      createdAt: isoDaysAgo(2, 11, 15),
      updatedAt: isoDaysAgo(1, 16, 40),
    },
  ];

  const scratchpad: ScratchItem[] = [
    {
      id: 'scr-1',
      text: 'Email advisor about Friday office hours',
      createdAt: isoDaysAgo(0, 9, 20),
    },
    {
      id: 'scr-2',
      text: 'Double-check citation year on paper #4',
      createdAt: isoDaysAgo(0, 10, 8),
    },
  ];

  const tags = [
    { id: 'tag-thesis', name: 'Thesis', color: 'sage' as const, createdAt: isoDaysAgo(4, 9, 0) },
    { id: 'tag-exam', name: 'Exam Prep', color: 'sky' as const, createdAt: isoDaysAgo(3, 10, 0) },
    { id: 'tag-weekly', name: 'Weekly', color: 'amber' as const, createdAt: isoDaysAgo(2, 11, 0) },
  ];

  tasks[0].tagIds = ['tag-thesis'];
  tasks[1].tagIds = ['tag-exam'];
  tasks[3].tagIds = ['tag-weekly'];
  notes[1].linkedTaskId = 'task-2';
  notes[1].tagIds = ['tag-exam'];

  return {
    version: 1,
    settings: {
      ...DEFAULT_SETTINGS,
      ambientVolumes: { ...DEFAULT_SETTINGS.ambientVolumes },
      visibleAmbientChannels: [...(DEFAULT_SETTINGS.visibleAmbientChannels ?? [])],
      zenBackdrop: 'morning',
      unlockAllFeatures: true,
    },
    tasks,
    activeTaskId: 'task-1',
    sessions,
    notes,
    scratchpad,
    tags,
  };
}

export function createEmptyDeskData(preserveSettings = DEFAULT_SETTINGS): DeskData {
  return {
    version: 1,
    settings: {
      ...DEFAULT_SETTINGS,
      ...preserveSettings,
      ambientVolumes: {
        ...DEFAULT_SETTINGS.ambientVolumes,
        ...preserveSettings.ambientVolumes,
      },
      visibleAmbientChannels: [
        ...(preserveSettings.visibleAmbientChannels ?? DEFAULT_SETTINGS.visibleAmbientChannels ?? []),
      ],
    },
    tasks: [],
    activeTaskId: null,
    sessions: [],
    notes: [],
    scratchpad: [],
    tags: [],
    unlockBadges: {},
    totalXp: 0,
  };
}
