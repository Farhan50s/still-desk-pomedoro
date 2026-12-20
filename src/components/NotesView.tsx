import { useEffect, useMemo, useState } from 'react';
import { Plus, Pin, Trash2, Search, Play, Unlink } from 'lucide-react';
import {
  TAG_COLORS,
  TASK_CATEGORIES,
  type DeskTag,
  type StudyNote,
  type Task,
  type TaskCategory,
} from '../types/desk';
import { countWords } from '../utils/stats';

interface NotesViewProps {
  notes: StudyNote[];
  tasks?: Task[];
  tags?: DeskTag[];
  tagsUnlocked?: boolean;
  initialSelectedNoteId?: string | null;
  isSynced?: boolean;
  onFocusTask?: (taskId: string) => void;
  onCreateNote: (template?: { title: string; content: string; category: TaskCategory | 'Journal' }) => string;
  onUpdateNote: (id: string, partial: Partial<StudyNote>) => void;
  onDeleteNote: (id: string) => void;
}

const TEMPLATES: Array<{
  label: string;
  title: string;
  category: TaskCategory | 'Journal';
  content: string;
}> = [
  {
    label: 'Daily Check-in',
    title: 'Morning intention',
    category: 'Journal',
    content:
      'Main priority today:\n- \n\nDistractions to leave aside:\n- \n\nOne thing that would make today feel complete:\n- ',
  },
  {
    label: 'Pomodoro Reflection',
    title: 'Study reflection',
    category: 'Study',
    content:
      'What clicked during this pomodoro:\n- \n\nOpen questions for next pomodoro:\n- \n\nEnergy level & pace notes:\n- ',
  },
];

export function NotesView({
  notes,
  tasks = [],
  tags = [],
  tagsUnlocked = false,
  initialSelectedNoteId = null,
  isSynced = false,
  onFocusTask,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
}: NotesViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedNoteId ?? notes[0]?.id ?? null,
  );
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (initialSelectedNoteId) {
      setSelectedId(initialSelectedNoteId);
    }
  }, [initialSelectedNoteId]);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...notes]
      .filter((n) => {
        if (!q) return true;
        return (
          n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [notes, search]);

  const activeNote =
    notes.find((n) => n.id === selectedId) ?? filteredNotes[0] ?? null;

  const linkedTask = useMemo(() => {
    if (!activeNote?.linkedTaskId) return null;
    return tasks.find((t) => t.id === activeNote.linkedTaskId) ?? null;
  }, [activeNote, tasks]);

  const toggleNoteTag = (note: StudyNote, tagId: string) => {
    const current = note.tagIds ?? [];
    const next = current.includes(tagId)
      ? current.filter((id) => id !== tagId)
      : [...current, tagId];
    onUpdateNote(note.id, { tagIds: next });
  };

  const wordCount = activeNote ? countWords(activeNote.content) : 0;
  const readMinutes = Math.max(1, Math.ceil(wordCount / 200));

  const handleNew = (template?: (typeof TEMPLATES)[number]) => {
    const id = onCreateNote(
      template
        ? {
            title: template.title,
            content: template.content,
            category: template.category,
          }
        : undefined,
    );
    if (id) {
      setSelectedId(id);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1
            className="text-3xl font-medium tracking-[-0.02em] text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Study Notes
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            A quiet notebook for pomodoro takeaways, outlines, and reflections.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {TEMPLATES.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() => handleNew(tpl)}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              + {tpl.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleNew()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-focus)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-focus-hover)] cursor-pointer dark:text-[#0f1714]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New note</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Sidebar list */}
        <aside className="lg:col-span-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes..."
              aria-label="Search notes"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-focus)] focus:outline-none"
            />
          </div>

          <ul className="mt-3 space-y-1 flex-1 max-h-[520px] overflow-y-auto">
            {filteredNotes.length === 0 ? (
              <li className="py-10 text-center text-xs text-[var(--text-muted)]">
                No notes yet. Create one to begin writing.
              </li>
            ) : (
              filteredNotes.map((note) => {
                const selected = activeNote?.id === note.id;
                return (
                  <li key={note.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(note.id)}
                      className={`w-full rounded-2xl px-3.5 py-3 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--accent-focus-soft)]'
                          : 'hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {note.title || 'Untitled note'}
                        </span>
                        {note.pinned && (
                          <Pin
                            className="h-3 w-3 shrink-0 text-[var(--accent-focus)]"
                            aria-label="Pinned"
                          />
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                        {note.content.trim() || 'Empty note...'}
                      </p>
                      <div className="mt-1.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                        {note.category}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {new Date(note.updatedAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </div>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </aside>

        {/* Auto-saving editor */}
        <section className="lg:col-span-8 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 flex flex-col min-h-[480px]">
          {!activeNote ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center py-16">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Select a note or start a fresh page
              </p>
              <button
                type="button"
                onClick={() => handleNew()}
                className="mt-4 rounded-xl bg-[var(--accent-focus)] px-4 py-2 text-xs font-semibold text-white cursor-pointer dark:text-[#0f1714]"
              >
                Create first note
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
                <select
                  aria-label="Note group"
                  value={activeNote.category}
                  onChange={(e) =>
                    onUpdateNote(activeNote.id, {
                      category: e.target.value as TaskCategory | 'Journal',
                    })
                  }
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                >
                  <option value="Journal">Journal</option>
                  {TASK_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateNote(activeNote.id, { pinned: !activeNote.pinned })
                    }
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                      activeNote.pinned
                        ? 'bg-[var(--accent-focus-soft)] text-[var(--accent-focus)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" />
                    <span>{activeNote.pinned ? 'Pinned' : 'Pin'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteNote(activeNote.id);
                      if (selectedId === activeNote.id) setSelectedId(null);
                    }}
                    aria-label="Delete note"
                    className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>

              {/* Linked task back-link chip + optional Tag selector */}
              {(linkedTask || (tagsUnlocked && tags.length > 0)) && (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {linkedTask && (
                    <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--accent-focus)]/35 bg-[var(--accent-focus-soft)]/60 pl-2.5 pr-1 py-1 text-xs">
                      <button
                        type="button"
                        onClick={() => onFocusTask?.(linkedTask.id)}
                        className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)] hover:text-[var(--accent-focus)] cursor-pointer max-w-[220px]"
                      >
                        <Play className="h-3 w-3 shrink-0 fill-current text-[var(--accent-focus)]" aria-hidden="true" />
                        <span className="truncate">{linkedTask.title}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateNote(activeNote.id, { linkedTaskId: null })
                        }
                        aria-label="Unlink task from note"
                        title="Unlink task"
                        className="flex h-6 w-6 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Unlink className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  {tagsUnlocked &&
                    tags.map((tag) => {
                      const active = (activeNote.tagIds ?? []).includes(tag.id);
                      const tone =
                        TAG_COLORS.find((c) => c.id === tag.color) ?? TAG_COLORS[0];
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleNoteTag(activeNote, tag.id)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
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
              )}

              <label htmlFor="note-title-input" className="sr-only">
                Note title
              </label>
              <input
                id="note-title-input"
                type="text"
                value={activeNote.title}
                onChange={(e) =>
                  onUpdateNote(activeNote.id, { title: e.target.value })
                }
                placeholder="Note title..."
                className="mt-5 w-full bg-transparent text-2xl font-medium tracking-[-0.02em] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                style={{ fontFamily: 'var(--font-display)' }}
              />

              <label htmlFor="note-body-input" className="sr-only">
                Note content
              </label>
              <textarea
                id="note-body-input"
                value={activeNote.content}
                onChange={(e) =>
                  onUpdateNote(activeNote.id, { content: e.target.value })
                }
                placeholder="Write freely. Everything saves gently on this device as you type..."
                className="mt-4 flex-1 w-full resize-none bg-transparent text-[15px] leading-[1.75] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-xs text-[var(--text-muted)] tabular-nums">
                <span>
                  {wordCount} {wordCount === 1 ? 'word' : 'words'}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  {readMinutes} min read
                </span>
                <span>
                  {isSynced ? 'Synced to account' : 'Saved locally'} ·{' '}
                  {new Date(activeNote.updatedAt).toLocaleTimeString('en-US', {
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
