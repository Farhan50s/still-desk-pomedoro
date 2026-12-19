import { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Check,
  Flag,
  ChevronDown,
  ChevronRight,
  Play,
  Trash2,
  ArrowUp,
  ArrowDown,
  X,
  SlidersHorizontal,
  BookOpen,
} from 'lucide-react';
import {
  TAG_COLORS,
  TASK_CATEGORIES,
  type DeskTag,
  type StudyNote,
  type Task,
  type TaskCategory,
} from '../types/desk';

interface TasksViewProps {
  tasks: Task[];
  activeTaskId: string | null;
  tags?: DeskTag[];
  notes?: StudyNote[];
  tagsUnlocked?: boolean;
  notesUnlocked?: boolean;
  onOpenOrCreateLinkedNote?: (task: Task) => void;
  onAddTask: (
    title: string,
    estimated: number,
    category: TaskCategory,
    note?: string,
    priority?: boolean,
  ) => void;
  onUpdateTask: (id: string, partial: Partial<Task>) => void;
  onDeleteTask: (id: string) => void;
  onToggleComplete: (id: string) => void;
  onIncrementPomodoro: (id: string) => void;
  onMoveTask: (id: string, direction: 'up' | 'down') => void;
  onFocusTask: (id: string) => void;
  onAddSubtask: (taskId: string, title: string) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onDeleteSubtask: (taskId: string, subtaskId: string) => void;
  onClearCompleted: () => void;
}

export function TasksView({
  tasks,
  activeTaskId,
  tags = [],
  notes = [],
  tagsUnlocked = false,
  notesUnlocked = false,
  onOpenOrCreateLinkedNote,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onToggleComplete,
  onIncrementPomodoro,
  onMoveTask,
  onFocusTask,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
  onClearCompleted,
}: TasksViewProps) {
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [showCreateDetails, setShowCreateDetails] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const [categoryFilter, setCategoryFilter] = useState<TaskCategory | 'All'>('All');
  const [search, setSearch] = useState('');

  // Quick-add input state (sensible defaults: 1 pomodoro, optional details hidden)
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<TaskCategory>('Study');
  const [newEstimate, setNewEstimate] = useState(1);

  // Subtask draft inside details drawer
  const [subtaskDraft, setSubtaskDraft] = useState('');

  // Close drawer cleanly on Escape
  useEffect(() => {
    if (!selectedTaskId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedTaskId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedTaskId]);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId],
  );

  const linkedNote = useMemo(() => {
    if (!selectedTask) return null;
    return notes.find((n) => n.linkedTaskId === selectedTask.id) ?? null;
  }, [notes, selectedTask]);

  const toggleTaskTag = (task: Task, tagId: string) => {
    const current = task.tagIds ?? [];
    const next = current.includes(tagId)
      ? current.filter((id) => id !== tagId)
      : [...current, tagId];
    onUpdateTask(task.id, { tagIds: next });
  };

  const hasActiveFilter = categoryFilter !== 'All' || search.trim().length > 0;
  const showFilterToolbar = showFilters || hasActiveFilter || tasks.length >= 5;

  const { activeTasks, completedTasks } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matches = tasks.filter((t) => {
      if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
      if (q && !t.title.toLowerCase().includes(q) && !t.note.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return {
      activeTasks: matches.filter((t) => !t.completed),
      completedTasks: matches.filter((t) => t.completed),
    };
  }, [tasks, categoryFilter, search]);

  const openCount = tasks.filter((t) => !t.completed).length;
  const totalCompletedCount = tasks.filter((t) => t.completed).length;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    onAddTask(trimmed, newEstimate, newCategory);
    setNewTitle('');
    setNewEstimate(1);
    setShowCreateDetails(false);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Calm heading row */}
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1
            className="text-3xl font-medium tracking-[-0.02em] text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Tasks
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)] tabular-nums">
            {openCount === 0
              ? 'All clear — add one thing to focus on.'
              : `${openCount} open · click any task for details`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilterToolbar}
          className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors cursor-pointer shrink-0 ${
            hasActiveFilter
              ? 'border-[var(--accent-focus)] bg-[var(--accent-focus-soft)] text-[var(--accent-focus)]'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Filter</span>
        </button>
      </div>

      {/* Single clean quick-add bar with optional "+ Details" toggle */}
      <form
        onSubmit={handleCreate}
        className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-3 sm:p-4"
      >
        <div className="flex items-center gap-2">
          <label htmlFor="quick-task-title" className="sr-only">
            Add a task to focus on
          </label>
          <input
            id="quick-task-title"
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Add a task to focus on..."
            className="min-w-0 flex-1 rounded-2xl border border-transparent bg-[var(--surface-subtle)] px-4 py-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--accent-focus)] focus:bg-[var(--surface)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShowCreateDetails((v) => !v)}
            aria-expanded={showCreateDetails}
            className="hidden sm:inline-flex h-11 items-center gap-1 rounded-2xl px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Details</span>
          </button>
          <button
            type="submit"
            disabled={!newTitle.trim()}
            aria-label="Add task"
            className="inline-flex h-11 items-center justify-center rounded-2xl bg-[var(--accent-focus)] px-4 sm:px-5 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-focus-hover)] disabled:opacity-40 cursor-pointer shrink-0 dark:text-[#0f1714]"
          >
            Add
          </button>
        </div>

        {/* Mobile-friendly + Details link */}
        <div className="mt-1.5 flex sm:hidden justify-end px-1">
          <button
            type="button"
            onClick={() => setShowCreateDetails((v) => !v)}
            aria-expanded={showCreateDetails}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            <span>{showCreateDetails ? 'Hide details' : 'Details'}</span>
          </button>
        </div>

        {showCreateDetails && (
          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--border)] pt-3 px-1">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span>Group</span>
              <select
                aria-label="Task group"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as TaskCategory)}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
              >
                {TASK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <div className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span>Pomodoros</span>
              <div className="inline-flex items-center rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
                <button
                  type="button"
                  onClick={() => setNewEstimate((n) => Math.max(1, n - 1))}
                  aria-label="Decrease estimated pomodoros"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface)] cursor-pointer"
                >
                  −
                </button>
                <span className="min-w-[26px] text-center text-xs font-medium text-[var(--text-primary)] tabular-nums">
                  {newEstimate}
                </span>
                <button
                  type="button"
                  onClick={() => setNewEstimate((n) => Math.min(24, n + 1))}
                  aria-label="Increase estimated pomodoros"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface)] cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        )}
      </form>

      {/* Collapsible Filter bar (tucked away when < 5 tasks unless toggled) */}
      {showFilterToolbar && (
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks..."
              aria-label="Search tasks"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-focus)] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by group"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as TaskCategory | 'All')}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)]"
            >
              <option value="All">All groups</option>
              {TASK_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('All');
                  setSearch('');
                }}
                className="rounded-xl px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      )}

      {/* Clean, scannable active task list — strictly 3 visible elements per row */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)]">
        {activeTasks.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {hasActiveFilter ? 'No matching tasks' : 'Nothing on your list yet'}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {hasActiveFilter
                ? 'Try clearing your search or group filter.'
                : 'Type a single next step above and press Enter.'}
            </p>
          </div>
        ) : (
          activeTasks.map((task) => {
            const isActive = task.id === activeTaskId;
            return (
              <div
                key={task.id}
                className={`group flex items-center gap-3 px-4 py-3.5 sm:px-6 transition-colors ${
                  isActive ? 'bg-[var(--accent-focus-soft)]/45' : 'hover:bg-[var(--surface-subtle)]/45'
                }`}
              >
                {/* 1. Checkbox */}
                <button
                  type="button"
                  onClick={() => onToggleComplete(task.id)}
                  aria-label={`Mark "${task.title}" complete`}
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[var(--border-strong)] transition-colors hover:border-[var(--accent-focus)] cursor-pointer"
                />

                {/* 2. Title (with subtle progress like "1/3" ONLY if > 0) */}
                <button
                  type="button"
                  onClick={() => setSelectedTaskId(task.id)}
                  className="min-w-0 flex-1 flex items-center gap-2 text-left py-1 cursor-pointer"
                >
                  <span
                    className={`truncate text-sm ${
                      isActive
                        ? 'font-semibold text-[var(--text-primary)]'
                        : 'font-medium text-[var(--text-primary)]'
                    }`}
                  >
                    {task.title}
                  </span>
                  {task.completedPomodoros > 0 && (
                    <span
                      className="shrink-0 text-xs text-[var(--text-muted)] tabular-nums"
                      title={`${task.completedPomodoros} of ${task.estimatedPomodoros} pomodoros`}
                    >
                      {task.completedPomodoros}/{task.estimatedPomodoros}
                    </span>
                  )}
                </button>

                {/* 3. Single Focus button */}
                <button
                  type="button"
                  onClick={() => onFocusTask(task.id)}
                  aria-label={`Focus on "${task.title}"`}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-[var(--accent-focus)] text-white dark:text-[#0f1714]'
                      : 'bg-[var(--accent-focus-soft)] text-[var(--accent-focus)] hover:bg-[var(--accent-focus)] hover:text-white dark:hover:text-[#0f1714]'
                  }`}
                >
                  <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                  <span>Focus</span>
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Collapsed Completed tasks toggle */}
      {totalCompletedCount > 0 && (
        <div className="pt-1">
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={() => setShowCompleted((v) => !v)}
              aria-expanded={showCompleted}
              className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {showCompleted ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="tabular-nums">Completed ({totalCompletedCount})</span>
            </button>

            {showCompleted && (
              <button
                type="button"
                onClick={onClearCompleted}
                className="rounded-xl px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] hover:text-rose-600 cursor-pointer"
              >
                Clear all
              </button>
            )}
          </div>

          {showCompleted && (
            <div className="mt-2 rounded-3xl border border-[var(--border)] bg-[var(--surface)]/70 divide-y divide-[var(--border)]">
              {completedTasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center gap-3 px-4 py-3 sm:px-6"
                >
                  <button
                    type="button"
                    onClick={() => onToggleComplete(task.id)}
                    aria-label={`Mark "${task.title}" incomplete`}
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[var(--accent-focus)] bg-[var(--accent-focus)] text-white dark:text-[#0f1714] cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTaskId(task.id)}
                    className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer"
                  >
                    <span className="truncate text-sm text-[var(--text-muted)] line-through">
                      {task.title}
                    </span>
                    {task.completedPomodoros > 0 && (
                      <span className="shrink-0 text-xs text-[var(--text-muted)] tabular-nums">
                        {task.completedPomodoros}/{task.estimatedPomodoros}
                      </span>
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Slide-over Task Details Drawer (opens ONLY when a task is clicked) */}
      {selectedTask && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Task details"
          className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-black/35 backdrop-blur-xs"
          onClick={() => setSelectedTaskId(null)}
        >
          <div
            className="animate-sheet-up flex w-full sm:w-[400px] max-h-[86vh] sm:max-h-none flex-col overflow-hidden rounded-t-3xl sm:rounded-none sm:rounded-l-3xl border-t sm:border-t-0 sm:border-l border-[var(--border)] bg-[var(--surface)] shadow-2xl pb-safe sm:pb-0"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
              <span
                className="text-lg font-medium text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Task details
              </span>
              <button
                type="button"
                onClick={() => setSelectedTaskId(null)}
                aria-label="Close task details"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div>
                <label
                  htmlFor="drawer-task-title"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Title
                </label>
                <input
                  id="drawer-task-title"
                  type="text"
                  value={selectedTask.title}
                  onChange={(e) =>
                    onUpdateTask(selectedTask.id, { title: e.target.value })
                  }
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm font-medium text-[var(--text-primary)] focus:border-[var(--accent-focus)] focus:bg-[var(--surface)] focus:outline-none"
                />
              </div>

              {/* Pomodoro progress + quick +1 log */}
              <div className="rounded-2xl bg-[var(--surface-subtle)]/70 p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-[var(--text-secondary)]">
                    Pomodoros logged
                  </div>
                  <div className="mt-0.5 text-lg font-medium text-[var(--text-primary)] tabular-nums">
                    {selectedTask.completedPomodoros} / {selectedTask.estimatedPomodoros}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onIncrementPomodoro(selectedTask.id)}
                  className="inline-flex h-9 items-center gap-1 rounded-xl bg-[var(--surface)] border border-[var(--border)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Log 1</span>
                </button>
              </div>

              {/* Group, Estimate, Priority */}
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Group
                  </span>
                  <select
                    value={selectedTask.category}
                    onChange={(e) =>
                      onUpdateTask(selectedTask.id, {
                        category: e.target.value as TaskCategory,
                      })
                    }
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
                  >
                    {TASK_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Est. pomodoros
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={selectedTask.estimatedPomodoros}
                    onChange={(e) =>
                      onUpdateTask(selectedTask.id, {
                        estimatedPomodoros: Math.max(
                          1,
                          Math.min(24, Number(e.target.value) || 1),
                        ),
                      })
                    }
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] tabular-nums"
                  />
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTask(selectedTask.id, { priority: !selectedTask.priority })
                  }
                  aria-pressed={selectedTask.priority}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors cursor-pointer ${
                    selectedTask.priority
                      ? 'border-[var(--accent-focus)] bg-[var(--accent-focus-soft)] text-[var(--accent-focus)]'
                      : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{selectedTask.priority ? 'Priority task' : 'Mark priority'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onMoveTask(selectedTask.id, 'up')}
                  aria-label="Move task up"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onMoveTask(selectedTask.id, 'down')}
                  aria-label="Move task down"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Tags (shown only when Tags is unlocked and user has tags) */}
              {tagsUnlocked && tags.length > 0 && (
                <div>
                  <div className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
                    Tags
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {tags.map((tag) => {
                      const active = (selectedTask.tagIds ?? []).includes(tag.id);
                      const tone = TAG_COLORS.find((c) => c.id === tag.color) ?? TAG_COLORS[0];
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleTaskTag(selectedTask, tag.id)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--accent-focus)] bg-[var(--accent-focus-soft)] text-[var(--text-primary)]'
                              : 'border-[var(--border)] bg-[var(--surface-subtle)]/60 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: tone.swatch }}
                            aria-hidden="true"
                          />
                          <span>{tag.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Linked Study Note (shown only when Notes is unlocked) */}
              {notesUnlocked && onOpenOrCreateLinkedNote && (
                <div>
                  <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">
                    Linked note
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenOrCreateLinkedNote(selectedTask);
                      setSelectedTaskId(null);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/70 px-3.5 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-focus)] hover:bg-[var(--accent-focus-soft)]/50 transition-colors cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--accent-focus)]" aria-hidden="true" />
                    <span className="truncate">
                      {linkedNote
                        ? `Open linked note: ${linkedNote.title || 'Untitled note'}`
                        : 'Create linked note'}
                    </span>
                  </button>
                </div>
              )}

              {/* Notes */}
              <div>
                <label
                  htmlFor="drawer-task-note"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Notes
                </label>
                <textarea
                  id="drawer-task-note"
                  rows={3}
                  value={selectedTask.note}
                  placeholder="Context, links, or definition of done..."
                  onChange={(e) =>
                    onUpdateTask(selectedTask.id, { note: e.target.value })
                  }
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-focus)] focus:bg-[var(--surface)] focus:outline-none"
                />
              </div>

              {/* Subtasks */}
              <div>
                <div className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
                  Subtasks
                </div>
                {selectedTask.subtasks.length > 0 && (
                  <ul className="mb-2.5 space-y-2">
                    {selectedTask.subtasks.map((sub) => (
                      <li key={sub.id} className="flex items-center gap-2.5 text-xs">
                        <button
                          type="button"
                          onClick={() => onToggleSubtask(selectedTask.id, sub.id)}
                          aria-label={
                            sub.done
                              ? `Mark subtask "${sub.title}" incomplete`
                              : `Mark subtask "${sub.title}" complete`
                          }
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border cursor-pointer ${
                            sub.done
                              ? 'border-[var(--accent-focus)] bg-[var(--accent-focus)] text-white dark:text-[#0f1714]'
                              : 'border-[var(--border-strong)]'
                          }`}
                        >
                          {sub.done && <Check className="h-3 w-3" />}
                        </button>
                        <span
                          className={`flex-1 ${
                            sub.done
                              ? 'text-[var(--text-muted)] line-through'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {sub.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteSubtask(selectedTask.id, sub.id)}
                          aria-label={`Remove subtask "${sub.title}"`}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={subtaskDraft}
                    onChange={(e) => setSubtaskDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && subtaskDraft.trim()) {
                        e.preventDefault();
                        onAddSubtask(selectedTask.id, subtaskDraft.trim());
                        setSubtaskDraft('');
                      }
                    }}
                    placeholder="Add a smaller step..."
                    className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-focus)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!subtaskDraft.trim()) return;
                      onAddSubtask(selectedTask.id, subtaskDraft.trim());
                      setSubtaskDraft('');
                    }}
                    className="rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="flex items-center justify-between border-t border-[var(--border)] px-6 py-4">
              <button
                type="button"
                onClick={() => {
                  onDeleteTask(selectedTask.id);
                  setSelectedTaskId(null);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-rose-600 hover:bg-rose-500/10 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete task</span>
              </button>

              {!selectedTask.completed && (
                <button
                  type="button"
                  onClick={() => {
                    onFocusTask(selectedTask.id);
                    setSelectedTaskId(null);
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent-focus)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-focus-hover)] cursor-pointer dark:text-[#0f1714]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>Focus now</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
