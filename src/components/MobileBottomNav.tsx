import { Timer, CheckSquare, BarChart3, BookOpen } from 'lucide-react';
import type { AppView } from '../types/desk';

interface MobileBottomNavProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
}

const ITEMS: Array<{
  id: AppView;
  label: string;
  Icon: typeof Timer;
}> = [
  { id: 'focus', label: 'Focus', Icon: Timer },
  { id: 'tasks', label: 'Tasks', Icon: CheckSquare },
  { id: 'insights', label: 'Insights', Icon: BarChart3 },
  { id: 'notes', label: 'Notes', Icon: BookOpen },
];

export function MobileBottomNav({ activeView, onChangeView }: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed inset-x-0 bottom-0 z-30 md:hidden border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md pb-safe"
    >
      <div className="mx-auto grid max-w-md grid-cols-4 px-2 pb-1">
        {ITEMS.map(({ id, label, Icon }) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onChangeView(id)}
              className={`relative flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-2xl px-2 pt-2.5 pb-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'text-[var(--accent-focus)]'
                  : 'text-[var(--text-secondary)] active:bg-[var(--surface-subtle)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-0 h-[2px] w-8 rounded-full bg-[var(--accent-focus)] transition-all duration-200 ${
                  active ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-50'
                }`}
              />
              <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.2 : 1.75} aria-hidden="true" />
              <span className="leading-none">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
