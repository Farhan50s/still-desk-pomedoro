import { useMemo, useState } from 'react';
import { Plus, Trash2, Play, BookOpen, Tag as TagIcon, Check } from 'lucide-react';
import {
  TAG_COLORS,
  type DeskTag,
  type StudyNote,
  type TagColorId,
  type Task,
} from '../types/desk';

interface TagsViewProps {
  tags: DeskTag[];
  tasks: Task[];
  notes: StudyNote[];
  notesUnlocked: boolean;
  onAddTag: (name: string, color: TagColorId) => void;
  onUpdateTag: (id: string, partial: Partial<Pick<DeskTag, 'name' | 'color'>>) => void;
  onDeleteTag: (id: string) => void;
  onFocusTask: (taskId: string) => void;
  onOpenNote: (noteId: string) => void;
}

export function TagsView({
  tags,
  tasks,
  notes,
  notesUnlocked,
  onAddTag,
  onUpdateTag,
  onDeleteTag,
  onFocusTask,
  onOpenNote,
}: TagsViewProps) {
  const [name, setName] = useState('');
  const [color, setColor] = useState<TagColorId>('sage');
  const [selectedTagId, setSelectedTagId] = useState<string | null>(tags[0]?.id ?? null);
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const colorMap = useMemo(
    () => new Map(TAG_COLORS.map((c) => [c.id, c])),
    [],
  );

  const activeTag = tags.find((t) => t.id === selectedTagId) ?? tags[0] ?? null;

  const taggedTasks = useMemo(() => {
    if (!activeTag) return [];
    return tasks.filter((t) => (t.tagIds ?? []).includes(activeTag.id));
  }, [tasks, activeTag]);

  const taggedNotes = useMemo(() => {
    if (!activeTag) return [];
    return notes.filter((n) => (n.tagIds ?? []).includes(activeTag.id));
  }, [notes, activeTag]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onAddTag(trimmed, color);
    setName('');
  };

  const commitRename = (id: string) => {
    const trimmed = editDraft.trim();
    if (trimmed) onUpdateTag(id, { name: trimmed });
    setEditingTagId(null);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1
          className="text-3xl font-medium tracking-[-0.02em] text-[var(--text-primary)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Tags
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Group tasks and notes softly by course, project, or mood.
        </p>
      </div>

      {/* Single calm tag creation bar */}
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1 min-w-0">
          <label htmlFor="new-tag-input" className="sr-only">
            Tag name
          </label>
          <input
            id="new-tag-input"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Add a tag (e.g. Biology, Thesis, Reading)..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-focus)] focus:bg-[var(--surface)] focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
          <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Tag color">
            {TAG_COLORS.map((c) => {
              const selected = color === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={c.label}
                  onClick={() => setColor(c.id)}
                  className={`h-6 w-6 rounded-full transition-transform cursor-pointer ${
                    selected ? 'scale-110 ring-2 ring-offset-2 ring-[var(--accent-focus)] ring-offset-[var(--surface)]' : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.swatch }}
                />
              );
            })}
          </div>

          <button
            type="submit"
            disabled={!name.trim()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent-focus)] px-4 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer dark:text-[#0f1714]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>
      </form>

      {tags.length === 0 ? (
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-6 py-14 text-center">
          <TagIcon className="mx-auto h-6 w-6 text-[var(--text-muted)]" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">No tags yet</p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Create one above, then assign it inside any task&apos;s details drawer or note.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-12 items-start">
          {/* Tag list */}
          <div className="md:col-span-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-3 space-y-1">
            {tags.map((tag) => {
              const tone = colorMap.get(tag.color) ?? TAG_COLORS[0];
              const isSelected = activeTag?.id === tag.id;
              const taskCount = tasks.filter((t) => (t.tagIds ?? []).includes(tag.id)).length;
              const noteCount = notes.filter((n) => (n.tagIds ?? []).includes(tag.id)).length;
              const isEditing = editingTagId === tag.id;

              return (
                <div
                  key={tag.id}
                  className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2.5 transition-colors ${
                    isSelected
                      ? 'bg-[var(--accent-focus-soft)]/70'
                      : 'hover:bg-[var(--surface-subtle)]'
                  }`}
                >
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitRename(tag.id);
                      }}
                      className="flex flex-1 items-center gap-1.5"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        onBlur={() => commitRename(tag.id)}
                        aria-label="Rename tag"
                        className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                      />
                      <button
                        type="submit"
                        aria-label="Save tag name"
                        className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--accent-focus)] cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedTagId(tag.id)}
                      onDoubleClick={() => {
                        setEditingTagId(tag.id);
                        setEditDraft(tag.name);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: tone.swatch }}
                        aria-hidden="true"
                      />
                      <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {tag.name}
                      </span>
                      <span className="ml-auto text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                        {taskCount + noteCount}
                      </span>
                    </button>
                  )}

                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => onDeleteTag(tag.id)}
                      aria-label={`Delete tag "${tag.name}"`}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Selected tag items */}
          <div className="md:col-span-7 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-5">
            {activeTag && (
              <>
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{
                        backgroundColor: (colorMap.get(activeTag.color) ?? TAG_COLORS[0]).swatch,
                      }}
                      aria-hidden="true"
                    />
                    <h2 className="text-base font-semibold text-[var(--text-primary)]">
                      {activeTag.name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTagId(activeTag.id);
                      setEditDraft(activeTag.name);
                    }}
                    className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    Rename
                  </button>
                </div>

                {/* Tasks under this tag */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[var(--text-secondary)]">
                    Tasks ({taggedTasks.length})
                  </div>
                  {taggedTasks.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      No tasks tagged yet. Open any task&apos;s details drawer to add this tag.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)]">
                      {taggedTasks.map((task) => (
                        <li
                          key={task.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                        >
                          <span
                            className={`truncate text-sm ${
                              task.completed
                                ? 'text-[var(--text-muted)] line-through'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {task.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => onFocusTask(task.id)}
                            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-[var(--accent-focus-soft)] px-2.5 text-[11px] font-medium text-[var(--accent-focus)] hover:bg-[var(--accent-focus)] hover:text-white cursor-pointer dark:hover:text-[#0f1714]"
                          >
                            <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                            <span>Focus</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Notes under this tag */}
                {notesUnlocked && (
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-[var(--text-secondary)]">
                      Notes ({taggedNotes.length})
                    </div>
                    {taggedNotes.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">
                        No notes tagged yet.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)]">
                        {taggedNotes.map((note) => (
                          <li key={note.id}>
                            <button
                              type="button"
                              onClick={() => onOpenNote(note.id)}
                              className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
                            >
                              <BookOpen
                                className="h-3.5 w-3.5 shrink-0 text-[var(--accent-focus)]"
                                aria-hidden="true"
                              />
                              <span className="truncate text-sm text-[var(--text-primary)]">
                                {note.title || 'Untitled note'}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
