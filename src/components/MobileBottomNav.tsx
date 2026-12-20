import { Timer, CheckSquare, Tag, BarChart3, BookOpen } from 'lucide-react';
import type { AppView } from '../types/desk';
import {
  getFeatureUnlockLevel,
  getFeatureUnlockTooltip,
  type UnlockFeatureId,
} from '../utils/journey';

interface MobileBottomNavProps {
  activeView: AppView;
  unlockedViews: AppView[];
  newFeatures?: Set<UnlockFeatureId>;
  demoMode?: boolean;
  onChangeView: (view: AppView) => void;
}

const ALL_ITEMS: Array<{
  id: AppView;
  label: string;
  Icon: typeof Timer;
}> = [
  { id: 'focus', label: 'Focus', Icon: Timer },
  { id: 'tasks', label: 'Tasks', Icon: CheckSquare },
  { id: 'tags', label: 'Tags', Icon: Tag },
  { id: 'insights', label: 'Insights', Icon: BarChart3 },
  { id: 'notes', label: 'Notes', Icon: BookOpen },
];

export function MobileBottomNav({
  activeView,
  unlockedViews,
  newFeatures,
  demoMode = false,
  onChangeView,
}: MobileBottomNavProps) {
  const items = ALL_ITEMS.filter((item) => unlockedViews.includes(item.id));

  // Level 1 calm start: hide bottom nav bar completely when only Focus is unlocked
  if (items.length <= 1) {
    return null;
  }

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed inset-x-0 bottom-0 z-30 md:hidden border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md pb-safe"
    >
      <div
        className="mx-auto grid max-w-md px-1 pb-1"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map(({ id, label, Icon }) => {
          const active = activeView === id;
          const isNew = id !== 'focus' && Boolean(newFeatures?.has(id));
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onChangeView(id)}
              className={`relative flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-2xl px-1 pt-2.5 pb-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'text-[var(--accent-focus)]'
                  : 'text-[var(--text-secondary)] active:bg-[var(--surface-subtle)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-0 h-[2px] w-7 rounded-full bg-[var(--accent-focus)] transition-all duration-200 ${
                  active ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-50'
                }`}
              />
              <span className="relative">
                <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.2 : 1.75} aria-hidden="true" />
                {isNew && !demoMode && (
                  <span
                    aria-label="New feature"
                    className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full border border-[var(--surface)] bg-[var(--accent-focus)]"
                  />
                )}
                {demoMode && id !== 'focus' && (() => {
                  const lvl = getFeatureUnlockLevel(id);
                  if (!lvl) return null;
                  return (
                    <span
                      title={getFeatureUnlockTooltip(id)}
                      className="absolute -top-1.5 -right-4 rounded-full border border-[var(--accent-focus)]/25 bg-[var(--accent-focus-soft)] px-1 text-[8px] font-bold leading-[1.3] text-[var(--accent-focus)] tabular-nums"
                    >
                      {lvl.level}
                    </span>
                  );
                })()}
              </span>
              <span className="leading-none truncate max-w-full">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
