import { useState } from 'react';
import { Plus, ArrowRight, X } from 'lucide-react';
import type { ScratchItem } from '../types/desk';
import { NewFeatureTag } from './NewFeatureTag';
import { DemoUnlockBadge } from './DemoUnlockBadge';

interface QuickScratchpadProps {
  items: ScratchItem[];
  isNew?: boolean;
  demoMode?: boolean;
  onAdd: (text: string) => void;
  onPromoteToTask: (id: string) => void;
  onDelete: (id: string) => void;
}

export function QuickScratchpad({
  items,
  isNew = false,
  demoMode = false,
  onAdd,
  onPromoteToTask,
  onDelete,
}: QuickScratchpadProps) {
  const [text, setText] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setText('');
  };

  return (
    <section
      aria-label="Thought parking lot"
      className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="inline-flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
            <span>Brain Dump</span>
            <DemoUnlockBadge feature="scratchpad" show={demoMode} compact />
            {isNew && !demoMode && <NewFeatureTag compact />}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Park stray thoughts without breaking focus
          </p>
        </div>
        <span className="text-xs text-[var(--text-muted)] tabular-nums">
          {items.length}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 flex items-center gap-2">
        <label htmlFor="scratchpad-input" className="sr-only">
          Jot down a thought
        </label>
        <input
          id="scratchpad-input"
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Jot down a quick note..."
          className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-focus)] focus:bg-[var(--surface)] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          aria-label="Save quick note"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)] disabled:opacity-40 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
        </button>
      </form>

      <ul className="mt-3 space-y-1.5" data-testid="scratchpad-list">
        {items.length === 0 ? (
          <li className="py-3 text-center text-xs text-[var(--text-muted)]">
            Nothing parked right now.
          </li>
        ) : (
          items.map((item) => (
            <li
              key={item.id}
              className="group flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)]/75 px-3 py-2 text-xs text-[var(--text-primary)]"
            >
              <span className="min-w-0 flex-1 break-words">{item.text}</span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onPromoteToTask(item.id)}
                  aria-label={`Convert "${item.text}" to task`}
                  title="Move to task checklist"
                  className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium text-[var(--accent-focus)] hover:bg-[var(--accent-focus-soft)] transition-colors cursor-pointer"
                >
                  <span>Task</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  aria-label={`Remove "${item.text}"`}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </li>
          ))
        )}
      </ul>
    </section>
  );
}
