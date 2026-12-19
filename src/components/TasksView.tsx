import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Check,
  Flag,
  ChevronDown,
  ChevronUp,
  Play,
  Trash2,
  ArrowUp,
  ArrowDown,
  X,
} from 'lucide-react';
import { TASK_CATEGORIES, type Task, type TaskCategory } from '../types/desk';

interface TasksViewProps {
  tasks: Task[];
  activeTaskId: string | null;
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

type StatusFilter = 'all' | 'active' | 'done';

export function TasksView({
  tasks,
  activeTaskId,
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
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<TaskCategory | 'All'>('All');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(tasks[0]?.id ?? null);

  // Add task form
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<TaskCategory>('Study');
  const [newEstimate, setNewEstimate] = useState(2);
  const [newPriority, setNewPriority] = useState(false);

  // Subtask draft per task
  const [subtaskDraft, setSubtaskDraft] = useState<Record<string, string>>({});

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (statusFilter === 'active' && t.completed) return false;
      if (statusFilter === 'done' && !t.completed) return false;
      if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
      if (q && !t.title.toLowerCase().includes(q) && !t.note.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [tasks, statusFilter, categoryFilter, search]);

  const completedCount = tasks.filter((t) => t.completed).length;
  const totalLogged = tasks.reduce((s, t) => s + t.completedPomodoros, 0);
  const totalEst = tasks.reduce((s, t) => s + t.estimatedPomodoros, 0);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    onAddTask(trimmed, newEstimate, newCategory, '', newPriority);
    setNewTitle('');
    setNewEstimate(2);
    setNewPriority(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1
            className="text-3xl font-medium tracking-[-0.02em] text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Task Desk
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)] tabular-nums">
            {tasks.length - completedCount} open
            <span className="mx-2" aria-hidden="true">·</span>
            {completedCount} completed
            <span className="mx-2" aria-hidden="true">·</span>
            {totalLogged} / {totalEst} pomodoros logged
          </p>
        </div>

        {completedCount > 0 && (
          <button
            type="button"
            onClick={onClearCompleted}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            Clear completed ({completedCount})
          </button>
        )}
      </div>

      {/* Add new task card */}
      <form
        onSubmit={handleCreate}
        className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label htmlFor="full-task-title" className="sr-only">
            New task title
          </label>
          <input
            id="full-task-title"
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Write a clear, calm next step..."
            className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-focus)] focus:bg-[var(--surface)] focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Task category"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as TaskCategory)}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2.5 text-xs font-medium text-[var(--text-primary)]"
            >
              {TASK_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-1 py-1">
              <button
                type="button"
                onClick={() => setNewEstimate((n) => Math.max(1, n - 1))}
                aria-label="Decrease estimated blocks"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface)] cursor-pointer"
              >
                −
              </button>
              <span className="min-w-[36px] text-center text-xs font-medium text-[var(--text-primary)] tabular-nums">
                {newEstimate} est
              </span>
              <button
                type="button"
                onClick={() => setNewEstimate((n) => Math.min(16, n + 1))}
                aria-label="Increase estimated blocks"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface)] cursor-pointer"
              >
                +
              </button>
            </div>

            <button
              type="button"
              onClick={() => setNewPriority((p) => !p)}
              aria-pressed={newPriority}
              aria-label="Toggle priority"
              className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                newPriority
                  ? 'border-[var(--accent-focus)] bg-[var(--accent-focus-soft)] text-[var(--accent-focus)]'
                  : 'border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              <Flag className="h-4 w-4" />
            </button>

            <button
              type="submit"
              disabled={!newTitle.trim()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent-focus)] px-5 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-focus-hover)] disabled:opacity-40 cursor-pointer dark:text-[#0f1714]"
            >
              <Plus className="h-4 w-4" />
              <span>Add Task</span>
            </button>
          </div>
        </div>
      </form>

      {/* Filters toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-xl bg-[var(--surface-subtle)] p-1">
            {(['all', 'active', 'done'] as StatusFilter[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setStatusFilter(f)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                  statusFilter === f
                    ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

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
        </div>

        <div className="relative w-full sm:w-64">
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
      </div>

      {/* Task rows */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)]">
        {filteredTasks.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              No matching tasks
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {tasks.length === 0
                ? 'Add your first study task above to track pomodoros.'
                : 'Try adjusting your search or filter.'}
            </p>
          </div>
        ) : (
          filteredTasks.map((task, idx) => {
            const expanded = expandedId === task.id;
            const isActive = task.id === activeTaskId;
            const subDone = task.subtasks.filter((s) => s.done).length;
            const draft = subtaskDraft[task.id] ?? '';

            return (
              <article key={task.id} className="px-5 py-4 sm:px-6">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleComplete(task.id)}
                    aria-label={
                      task.completed
                        ? `Mark "${task.title}" incomplete`
                        : `Mark "${task.title}" complete`
                    }
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                      task.completed
                        ? 'border-[var(--accent-focus)] bg-[var(--accent-focus)] text-white dark:text-[#0f1714]'
                        : 'border-[var(--border-strong)] hover:border-[var(--accent-focus)]'
                    }`}
                  >
                    {task.completed && <Check className="h-3.5 w-3.5" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span
                        className={`text-sm font-medium ${
                          task.completed
                            ? 'text-[var(--text-muted)] line-through'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {task.title}
                      </span>
                      {isActive && !task.completed && (
                        <span className="text-[11px] font-medium text-[var(--accent-focus)]">
                          · Active focus
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)] tabular-nums">
                      <span>{task.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {task.completedPomodoros} / {task.estimatedPomodoros} pomodoros
                      </span>
                      {task.subtasks.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {subDone}/{task.subtasks.length} subtasks
                          </span>
                        </>
                      )}
                      {task.priority && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[var(--accent-focus)] font-medium">
                            Priority
                          </span>
                        </>
                      )}
                    </div>

                    {/* Visual pomodoro dot strip */}
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {Array.from({
                        length: Math.max(task.estimatedPomodoros, task.completedPomodoros),
                      }).map((_, i) => (
                        <span
                          key={i}
                          className="h-1.5 w-5 rounded-full transition-colors"
                          style={{
                            backgroundColor:
                              i < task.completedPomodoros
                                ? 'var(--accent-focus)'
                                : 'var(--border)',
                          }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Row controls */}
                  <div className="flex items-center gap-1 shrink-0">
                    {!task.completed && (
                      <button
                        type="button"
                        onClick={() => onFocusTask(task.id)}
                        aria-label={`Focus on "${task.title}"`}
                        title="Start focusing on this task"
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--accent-focus-soft)] px-2.5 text-xs font-medium text-[var(--accent-focus)] hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        <span className="hidden sm:inline">Focus</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onIncrementPomodoro(task.id)}
                      aria-label={`Log one pomodoro for "${task.title}"`}
                      title="Log +1 pomodoro"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : task.id)}
                      aria-expanded={expanded}
                      aria-label={expanded ? `Collapse "${task.title}"` : `Edit "${task.title}"`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      {expanded ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expanded editor + subtasks */}
                {expanded && (
                  <div className="mt-4 ml-8 space-y-4 border-t border-[var(--border)] pt-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label
                          htmlFor={`edit-title-${task.id}`}
                          className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
                        >
                          Task title
                        </label>
                        <input
                          id={`edit-title-${task.id}`}
                          type="text"
                          value={task.title}
                          onChange={(e) =>
                            onUpdateTask(task.id, { title: e.target.value })
                          }
                          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-focus)] focus:bg-[var(--surface)] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`edit-est-${task.id}`}
                          className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
                        >
                          Estimated blocks
                        </label>
                        <input
                          id={`edit-est-${task.id}`}
                          type="number"
                          min={1}
                          max={24}
                          value={task.estimatedPomodoros}
                          onChange={(e) =>
                            onUpdateTask(task.id, {
                              estimatedPomodoros: Math.max(
                                1,
                                Math.min(24, Number(e.target.value) || 1),
                              ),
                            })
                          }
                          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] tabular-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-note-${task.id}`}
                        className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
                      >
                        Notes
                      </label>
                      <textarea
                        id={`edit-note-${task.id}`}
                        rows={2}
                        value={task.note}
                        placeholder="Add context or definition of done..."
                        onChange={(e) =>
                          onUpdateTask(task.id, { note: e.target.value })
                        }
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-focus)] focus:bg-[var(--surface)] focus:outline-none"
                      />
                    </div>

                    {/* Subtasks checklist */}
                    <div>
                      <div className="mb-2 text-[11px] font-medium text-[var(--text-secondary)]">
                        Subtasks
                      </div>
                      <ul className="space-y-1.5">
                        {task.subtasks.map((sub) => (
                          <li
                            key={sub.id}
                            className="flex items-center gap-2 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => onToggleSubtask(task.id, sub.id)}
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
                              onClick={() => onDeleteSubtask(task.id, sub.id)}
                              aria-label={`Remove subtask "${sub.title}"`}
                              className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          type="text"
                          value={draft}
                          onChange={(e) =>
                            setSubtaskDraft((prev) => ({
                              ...prev,
                              [task.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && draft.trim()) {
                              e.preventDefault();
                              onAddSubtask(task.id, draft.trim());
                              setSubtaskDraft((prev) => ({ ...prev, [task.id]: '' }));
                            }
                          }}
                          placeholder="Add a smaller step..."
                          className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-focus)] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!draft.trim()) return;
                            onAddSubtask(task.id, draft.trim());
                            setSubtaskDraft((prev) => ({ ...prev, [task.id]: '' }));
                          }}
                          className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    </div>

                    {/* Utility footer */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Group for "${task.title}"`}
                          value={task.category}
                          onChange={(e) =>
                            onUpdateTask(task.id, {
                              category: e.target.value as TaskCategory,
                            })
                          }
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                        >
                          {TASK_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateTask(task.id, { priority: !task.priority })
                          }
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
                            task.priority
                              ? 'bg-[var(--accent-focus-soft)] text-[var(--accent-focus)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
                          }`}
                        >
                          <Flag className="h-3 w-3" />
                          <span>Priority</span>
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onMoveTask(task.id, 'up')}
                          aria-label="Move task up"
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === filteredTasks.length - 1}
                          onClick={() => onMoveTask(task.id, 'down')}
                          aria-label="Move task down"
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
