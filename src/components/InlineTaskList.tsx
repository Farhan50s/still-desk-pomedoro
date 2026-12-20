import { useState } from 'react';
import { Check, Plus, Trash2, ArrowUpRight, Flag } from 'lucide-react';
import { TASK_CATEGORIES, type Task, type TaskCategory } from '../types/desk';
import { NewFeatureTag } from './NewFeatureTag';
import { DemoUnlockBadge } from './DemoUnlockBadge';

interface InlineTaskListProps {
  tasks: Task[];
  activeTaskId: string | null;
  isNew?: boolean;
  demoMode?: boolean;
  onSelectActive: (id: string) => void;
  onToggleComplete: (id: string) => void;
  onAddTask: (title: string, estimated: number, category: TaskCategory) => void;
  onIncrementPomodoro: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onClearCompleted: () => void;
  onOpenFullTasks: () => void;
}

export function InlineTaskList({
  tasks,
  activeTaskId,
  isNew = false,
  demoMode = false,
  onSelectActive,
  onToggleComplete,
  onAddTask,
  onIncrementPomodoro,
  onDeleteTask,
  onClearCompleted,
  onOpenFullTasks,
}: InlineTaskListProps) {
  const [title, setTitle] = useState('');
  const [estimate, setEstimate] = useState(2);
  const [category, setCategory] = useState<TaskCategory>('Study');
  const [showOptions, setShowOptions] = useState(false);

  const incompleteCount = tasks.filter((t) => !t.completed).length;
  const completedCount = tasks.filter((t) => t.completed).length;
  const remainingPomodoros = tasks
    .filter((t) => !t.completed)
    .reduce((sum, t) => sum + Math.max(0, t.estimatedPomodoros - t.completedPomodoros), 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    onAddTask(trimmed, estimate, category);
    setTitle('');
    setEstimate(2);
    setShowOptions(false);
  };

  return (
    <section
      aria-label="Inline task checklist"
      className="flex flex-col rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="inline-flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
            <span>Today&apos;s Tasks</span>
            <DemoUnlockBadge feature="tasks" show={demoMode} compact />
            {isNew && !demoMode && <NewFeatureTag compact />}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)] tabular-nums">
            {incompleteCount} open
            <span className="mx-1.5" aria-hidden="true">·</span>
            {remainingPomodoros} pomodoros left
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenFullTasks}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Manage all</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Inline add task form */}
      <form onSubmit={handleSubmit} className="mt-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <label htmlFor="inline-task-input" className="sr-only">
            Add a focus task
          </label>
          <input
            id="inline-task-input"
            type="text"
            value={title}
            onFocus={() => setShowOptions(true)}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add a task to focus on..."
            className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--accent-focus)] focus:bg-[var(--surface)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!title.trim()}
            aria-label="Add task"
            className="inline-flex h-[42px] items-center gap-1.5 rounded-xl bg-[var(--accent-focus)] px-4 text-xs font-semibold text-white transition-all hover:bg-[var(--accent-focus-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 dark:text-[#0f1714]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>

        {(showOptions || title.trim().length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3 py-2">
            <div className="flex items-center gap-2">
              <label
                htmlFor="inline-task-category"
                className="text-[11px] font-medium text-[var(--text-secondary)]"
              >
                Group
              </label>
              <select
                id="inline-task-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as TaskCategory)}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
              >
                {TASK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Pomodoros
              </span>
              <div className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                <button
                  type="button"
                  onClick={() => setEstimate((n) => Math.max(1, n - 1))}
                  aria-label="Decrease estimated pomodoros"
                  className="px-2 py-0.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  −
                </button>
                <span className="min-w-[24px] text-center text-xs font-medium text-[var(--text-primary)] tabular-nums">
                  {estimate}
                </span>
                <button
                  type="button"
                  onClick={() => setEstimate((n) => Math.min(16, n + 1))}
                  aria-label="Increase estimated pomodoros"
                  className="px-2 py-0.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        )}
      </form>

      {/* Task checklist rows */}
      <ul className="mt-4 divide-y divide-[var(--border)]" data-testid="inline-task-list">
        {tasks.length === 0 ? (
          <li className="py-8 text-center text-xs text-[var(--text-muted)]">
            Your desk is clear. Add a gentle intention above to begin.
          </li>
        ) : (
          tasks.slice(0, 7).map((task) => {
            const isActive = task.id === activeTaskId;
            return (
              <li
                key={task.id}
                className={`group flex items-center gap-3 py-3 transition-colors ${
                  isActive ? 'bg-[var(--accent-focus-soft)]/55 -mx-3 px-3 rounded-xl border-transparent' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => onToggleComplete(task.id)}
                  aria-label={
                    task.completed
                      ? `Mark "${task.title}" incomplete`
                      : `Mark "${task.title}" complete`
                  }
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                    task.completed
                      ? 'border-[var(--accent-focus)] bg-[var(--accent-focus)] text-white dark:text-[#0f1714]'
                      : 'border-[var(--border-strong)] hover:border-[var(--accent-focus)]'
                  }`}
                >
                  {task.completed && <Check className="h-3.5 w-3.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => onSelectActive(task.id)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-1.5">
                    {task.priority && !task.completed && (
                      <Flag
                        className="h-3 w-3 shrink-0 text-[var(--accent-focus)]"
                        aria-label="Priority task"
                      />
                    )}
                    <span
                      className={`truncate text-sm ${
                        task.completed
                          ? 'text-[var(--text-muted)] line-through'
                          : isActive
                            ? 'font-semibold text-[var(--text-primary)]'
                            : 'font-medium text-[var(--text-primary)]'
                      }`}
                    >
                      {task.title}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                    <span>{task.category}</span>
                    {isActive && !task.completed && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[var(--accent-focus)]">
                          Active
                        </span>
                      </>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="text-xs font-medium text-[var(--text-secondary)] tabular-nums"
                    title="Completed / estimated pomodoros"
                  >
                    {task.completedPomodoros}/{task.estimatedPomodoros}
                  </span>
                  <button
                    type="button"
                    onClick={() => onIncrementPomodoro(task.id)}
                    aria-label={`Log one pomodoro for "${task.title}"`}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                    title="Log +1 completed pomodoro"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label={`Delete "${task.title}"`}
                    className="flex sm:hidden sm:group-hover:flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            );
          })
        )}
      </ul>

      {/* Footer actions */}
      {(completedCount > 0 || tasks.length > 7) && (
        <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs">
          {tasks.length > 7 ? (
            <button
              type="button"
              onClick={onOpenFullTasks}
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              View all {tasks.length} tasks
            </button>
          ) : (
            <span />
          )}
          {completedCount > 0 && (
            <button
              type="button"
              onClick={onClearCompleted}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Clear {completedCount} done
            </button>
          )}
        </div>
      )}
    </section>
  );
}
