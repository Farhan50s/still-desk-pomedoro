import { useMemo, useState } from 'react';
import { Plus, Trash2, Download } from 'lucide-react';
import {
  TASK_CATEGORIES,
  type FocusSession,
  type TaskCategory,
} from '../types/desk';
import {
  computeCategoryBreakdown,
  computeDailySeries,
  computeHeatmapDays,
  computeHourlyDistribution,
  computeStreaks,
  computeTodayStats,
  formatMinutesAsHours,
  getFocusSessions,
} from '../utils/stats';

interface InsightsViewProps {
  sessions: FocusSession[];
  focusMinutesSetting: number;
  dailyGoalPomodoros: number;
  onLogManualSession: (entry: {
    taskTitle: string;
    durationMinutes: number;
    category: TaskCategory | 'General';
    reflection: string;
  }) => void;
  onDeleteSession: (id: string) => void;
  onExportCsv: () => void;
}

const HEATMAP_LEVELS = [
  'var(--surface-subtle)',
  'color-mix(in srgb, var(--accent-focus) 24%, var(--surface))',
  'color-mix(in srgb, var(--accent-focus) 48%, var(--surface))',
  'color-mix(in srgb, var(--accent-focus) 74%, var(--surface))',
  'var(--accent-focus)',
];

export function InsightsView({
  sessions,
  focusMinutesSetting,
  dailyGoalPomodoros,
  onLogManualSession,
  onDeleteSession,
  onExportCsv,
}: InsightsViewProps) {
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualDuration, setManualDuration] = useState(focusMinutesSetting);
  const [manualCategory, setManualCategory] = useState<TaskCategory | 'General'>('Study');
  const [manualReflection, setManualReflection] = useState('');

  const focusSessions = useMemo(() => getFocusSessions(sessions), [sessions]);
  const streaks = useMemo(() => computeStreaks(sessions), [sessions]);
  const today = useMemo(() => computeTodayStats(sessions), [sessions]);
  const dailyGoalMinutes = Math.max(25, dailyGoalPomodoros * focusMinutesSetting);
  const series = useMemo(() => computeDailySeries(sessions, 7), [sessions]);
  const heatmap = useMemo(
    () => computeHeatmapDays(sessions, 28, dailyGoalMinutes),
    [sessions, dailyGoalMinutes],
  );
  const hourly = useMemo(() => computeHourlyDistribution(sessions), [sessions]);
  const categories = useMemo(() => computeCategoryBreakdown(sessions), [sessions]);

  const weekMinutes = series.reduce((sum, p) => sum + p.minutes, 0);
  const totalMinutes = focusSessions.reduce((sum, s) => sum + s.durationMinutes, 0);
  const goalProgress = Math.min(100, Math.round((today.todaySessions / Math.max(1, dailyGoalPomodoros)) * 100));
  const chartMax = Math.max(dailyGoalMinutes, ...series.map((p) => p.minutes), 60);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim()) return;
    onLogManualSession({
      taskTitle: manualTitle.trim(),
      durationMinutes: Math.max(1, Math.min(240, manualDuration)),
      category: manualCategory,
      reflection: manualReflection.trim(),
    });
    setManualTitle('');
    setManualReflection('');
    setShowManualForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1
            className="text-3xl font-medium tracking-[-0.02em] text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Focus Insights
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            A calm view of your consistency, streaks, and completed pomodoros.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setShowManualForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-focus)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-focus-hover)] cursor-pointer dark:text-[#0f1714]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Log pomodoro</span>
          </button>
        </div>
      </div>

      {/* Optional manual log form */}
      {showManualForm && (
        <form
          onSubmit={handleManualSubmit}
          className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3"
        >
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            Add a past pomodoro
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              type="text"
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              placeholder="What did you focus on?"
              aria-label="Pomodoro title"
              className="sm:col-span-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-focus)] focus:outline-none"
            />
            <select
              aria-label="Pomodoro group"
              value={manualCategory}
              onChange={(e) =>
                setManualCategory(e.target.value as TaskCategory | 'General')
              }
              className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)]"
            >
              <option value="General">General</option>
              {TASK_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={240}
              value={manualDuration}
              onChange={(e) => setManualDuration(Number(e.target.value) || 25)}
              aria-label="Duration in minutes"
              className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] tabular-nums"
            />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              type="text"
              value={manualReflection}
              onChange={(e) => setManualReflection(e.target.value)}
              placeholder="Optional one-line takeaway..."
              aria-label="Pomodoro reflection"
              className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-focus)] focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowManualForm(false)}
                className="rounded-xl px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!manualTitle.trim()}
                className="rounded-xl bg-[var(--accent-focus)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer dark:text-[#0f1714]"
              >
                Save pomodoro
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="text-xs text-[var(--text-secondary)]">Current streak</div>
          <div className="mt-2 text-3xl font-medium text-[var(--text-primary)] tabular-nums" style={{ fontFamily: 'var(--font-display)' }}>
            {streaks.currentStreak} {streaks.currentStreak === 1 ? 'day' : 'days'}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
            Best: {streaks.longestStreak} days
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="text-xs text-[var(--text-secondary)]">Today&apos;s focus</div>
          <div className="mt-2 text-3xl font-medium text-[var(--text-primary)] tabular-nums" style={{ fontFamily: 'var(--font-display)' }}>
            {formatMinutesAsHours(today.todayMinutes)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
            {today.todaySessions} / {dailyGoalPomodoros} pomodoros ({goalProgress}%)
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="text-xs text-[var(--text-secondary)]">Last 7 days</div>
          <div className="mt-2 text-3xl font-medium text-[var(--text-primary)] tabular-nums" style={{ fontFamily: 'var(--font-display)' }}>
            {formatMinutesAsHours(weekMinutes)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
            {series.reduce((s, d) => s + d.count, 0)} pomodoros
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="text-xs text-[var(--text-secondary)]">All-time logged</div>
          <div className="mt-2 text-3xl font-medium text-[var(--text-primary)] tabular-nums" style={{ fontFamily: 'var(--font-display)' }}>
            {formatMinutesAsHours(totalMinutes)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
            {streaks.activeDays} active {streaks.activeDays === 1 ? 'day' : 'days'}
          </div>
        </div>
      </div>

      {/* Daily goal progress bar */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[var(--text-primary)]">
            Daily pomodoro goal
          </span>
          <span className="text-[var(--text-secondary)] tabular-nums">
            {today.todaySessions} of {dailyGoalPomodoros} pomodoros · {goalProgress}%
          </span>
        </div>
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
          <div
            className="h-full rounded-full bg-[var(--accent-focus)] transition-all duration-500"
            style={{ width: `${goalProgress}%` }}
          />
        </div>
      </section>

      {/* 7-day chart + 28-day heatmap */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <section className="lg:col-span-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Past 7 days
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Focus minutes compared with your {dailyGoalMinutes}m daily goal
              </p>
            </div>
          </div>

          <div className="mt-6">
            {/* Bar area track (baseline aligns exactly with dashed goal line) */}
            <div className="relative flex h-40 items-end justify-between gap-3 pt-4">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[var(--border-strong)]"
                style={{
                  bottom: `${Math.min(100, (dailyGoalMinutes / chartMax) * 100)}%`,
                }}
              >
                <span className="absolute -top-4 right-0 text-[10px] text-[var(--text-muted)] tabular-nums">
                  Goal {dailyGoalMinutes}m
                </span>
              </div>

              {series.map((point) => {
                const heightPct =
                  point.minutes === 0
                    ? 3
                    : Math.max(8, Math.round((point.minutes / chartMax) * 100));
                const isHovered = hoveredDay === point.dateKey;
                return (
                  <div
                    key={point.dateKey}
                    className="relative flex flex-1 flex-col items-center justify-end h-full"
                    onMouseEnter={() => setHoveredDay(point.dateKey)}
                    onMouseLeave={() => setHoveredDay(null)}
                  >
                    {isHovered && (
                      <div className="absolute -top-6 z-10 whitespace-nowrap rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] shadow-sm tabular-nums">
                        {point.minutes}m · {point.count} {point.count === 1 ? 'pomodoro' : 'pomodoros'}
                      </div>
                    )}
                    {!isHovered && point.minutes > 0 && (
                      <span className="mb-1.5 text-[10px] text-[var(--text-muted)] tabular-nums">
                        {point.minutes}m
                      </span>
                    )}
                    <div
                      className="w-full max-w-[44px] rounded-t-xl transition-all duration-300"
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor:
                          point.minutes === 0
                            ? 'var(--surface-subtle)'
                            : point.isToday
                              ? 'var(--accent-focus)'
                              : 'color-mix(in srgb, var(--accent-focus) 58%, var(--surface))',
                      }}
                    />
                  </div>
                );
              })}
            </div>

            {/* Weekday labels row */}
            <div className="mt-2.5 flex items-center justify-between gap-3">
              {series.map((point) => (
                <span
                  key={point.dateKey}
                  className={`flex-1 text-center text-[11px] ${
                    point.isToday
                      ? 'font-semibold text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {point.label}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* 28-day consistency grid */}
        <section className="lg:col-span-2 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            4-week consistency
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Daily pomodoros over 28 days
          </p>

          <div className="mt-6 grid grid-cols-7 gap-2">
            {heatmap.map((cell) => (
              <div
                key={cell.dateKey}
                title={`${cell.displayDate}: ${cell.minutes}m (${cell.count} ${cell.count === 1 ? 'pomodoro' : 'pomodoros'})`}
                className={`aspect-square rounded-lg transition-transform hover:scale-110 ${
                  cell.isToday ? 'ring-2 ring-[var(--accent-focus)] ring-offset-2 ring-offset-[var(--surface)]' : ''
                }`}
                style={{ backgroundColor: HEATMAP_LEVELS[cell.level] }}
              />
            ))}
          </div>

          <div className="mt-5 flex items-center justify-end gap-1.5 text-[11px] text-[var(--text-muted)]">
            <span>Less</span>
            {HEATMAP_LEVELS.map((color, idx) => (
              <span
                key={idx}
                className="h-3 w-3 rounded-[4px]"
                style={{ backgroundColor: color }}
              />
            ))}
            <span>More</span>
          </div>
        </section>
      </div>

      {/* Peak focus hours (24-hour rhythm) */}
      <section
        aria-label="Peak focus hours"
        data-testid="peak-focus-hours-card"
        className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Peak focus hours
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              When your completed focus sessions land across the day
            </p>
          </div>
          {hourly.peakWindowLabel && (
            <div className="text-xs font-medium text-[var(--accent-focus)] tabular-nums">
              Sweet spot: {hourly.peakWindowLabel}
            </div>
          )}
        </div>

        {hourly.totalMinutes === 0 ? (
          <p className="mt-6 text-xs text-[var(--text-muted)]">
            Complete a few focus sessions to uncover your quietest, most productive hours.
          </p>
        ) : (
          <div className="mt-6">
            <div
              className="flex h-28 items-end gap-1 sm:gap-1.5 pt-5"
              role="img"
              aria-label={`Hourly focus chart. Strongest window is ${hourly.peakWindowLabel}.`}
            >
              {hourly.buckets.map((bucket) => {
                const heightPct =
                  bucket.minutes === 0
                    ? 4
                    : Math.max(12, Math.round(bucket.intensity * 100));
                const isHovered = hoveredHour === bucket.hour;
                return (
                  <div
                    key={bucket.hour}
                    className="relative flex flex-1 flex-col items-center justify-end h-full"
                    onMouseEnter={() => setHoveredHour(bucket.hour)}
                    onMouseLeave={() => setHoveredHour(null)}
                  >
                    {isHovered && (
                      <div className="absolute -top-6 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] shadow-sm tabular-nums pointer-events-none">
                        {bucket.fullLabel} · {bucket.minutes}m ({bucket.sessions})
                      </div>
                    )}
                    <div
                      className="w-full rounded-t-md transition-all duration-300"
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor:
                          bucket.minutes === 0
                            ? 'var(--surface-subtle)'
                            : bucket.isPeak
                              ? 'var(--accent-focus)'
                              : `color-mix(in srgb, var(--accent-focus) ${Math.round(
                                  28 + bucket.intensity * 48,
                                )}%, var(--surface))`,
                      }}
                    />
                  </div>
                );
              })}
            </div>

            <div className="mt-2 flex items-center justify-between text-[10px] text-[var(--text-muted)] tabular-nums">
              {hourly.buckets.map((bucket) => (
                <span key={bucket.hour} className="flex-1 text-center">
                  {bucket.hour % 3 === 0 ? bucket.shortLabel : ''}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Category breakdown + Session history */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <section className="lg:col-span-2 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Time by group
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Where your calm attention went
          </p>

          {categories.length === 0 ? (
            <p className="mt-6 text-xs text-[var(--text-muted)]">
              Complete a pomodoro to see group distribution.
            </p>
          ) : (
            <div className="mt-5 space-y-4">
              {categories.map((item) => (
                <div key={item.category}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--text-primary)]">
                      {item.category}
                    </span>
                    <span className="text-[var(--text-secondary)] tabular-nums">
                      {formatMinutesAsHours(item.minutes)} · {Math.round(item.share * 100)}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent-focus)]"
                      style={{ width: `${Math.max(4, Math.round(item.share * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Recent pomodoros
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Your latest completed pomodoros
          </p>

          <ul className="mt-4 divide-y divide-[var(--border)]">
            {focusSessions.length === 0 ? (
              <li className="py-8 text-center text-xs text-[var(--text-muted)]">
                No completed pomodoros yet.
              </li>
            ) : (
              focusSessions.slice(0, 10).map((session) => {
                const dt = new Date(session.completedAt);
                const dateLabel = dt.toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                });
                const timeLabel = dt.toLocaleTimeString('en-US', {
                  hour: 'numeric',
                  minute: '2-digit',
                });
                return (
                  <li
                    key={session.id}
                    className="group flex items-start justify-between gap-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {session.taskTitle || 'Unlinked pomodoro'}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)] tabular-nums">
                        <span>{session.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{dateLabel} at {timeLabel}</span>
                      </div>
                      {session.reflection && (
                        <p className="mt-1.5 text-xs text-[var(--text-secondary)] italic">
                          &ldquo;{session.reflection}&rdquo;
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-medium text-[var(--text-primary)] tabular-nums">
                        {session.durationMinutes}m
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteSession(session.id)}
                        aria-label={`Delete pomodoro "${session.taskTitle}"`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] opacity-60 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-[var(--surface-subtle)] hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
