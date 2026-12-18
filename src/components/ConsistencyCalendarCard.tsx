import { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
} from 'lucide-react';
import type { StudyActivityDay } from '../types/study';
import {
  computeWeeklyGoalProgress,
  countActiveDaysInMonth,
  getCurrentWeekActivityDays,
  getDayActivityCount,
  getDayActivityLabels,
  getDayIntensityLevel,
  isDayStudied,
} from '../utils/marksAndStreakLogic';
import {
  buildCalendarMonthGrid,
  formatExamDayDate,
  getTodayDateString,
} from '../utils/studyLogic';

interface ConsistencyCalendarCardProps {
  studyLog: Record<string, StudyActivityDay>;
  weeklyStudyGoalDays: number;
  onChangeWeeklyGoal: (goalDays: number) => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const HEAT_LEVEL_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-[var(--heat-0-bg)] border-[var(--heat-0-border)] text-[var(--heat-0-text)]',
  1: 'bg-[var(--heat-1-bg)] border-[var(--heat-1-border)] text-[var(--heat-1-text)]',
  2: 'bg-[var(--heat-2-bg)] border-[var(--heat-2-border)] text-[var(--heat-2-text)]',
  3: 'bg-[var(--heat-3-bg)] border-[var(--heat-3-border)] text-[var(--heat-3-text)]',
  4: 'bg-[var(--heat-4-bg)] border-[var(--heat-4-border)] text-[var(--heat-4-text)]',
};

export function ConsistencyCalendarCard({
  studyLog,
  weeklyStudyGoalDays,
  onChangeWeeklyGoal,
}: ConsistencyCalendarCardProps) {
  const todayStr = getTodayDateString();
  const [todayYear, todayMonth] = todayStr.split('-').map(Number);

  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth, setViewMonth] = useState(todayMonth - 1);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  const cells = useMemo(() => {
    const grid = buildCalendarMonthGrid(viewYear, viewMonth);
    if (grid.length === 42 && grid.slice(35).every((c) => !c.inCurrentMonth)) {
      return grid.slice(0, 35);
    }
    return grid;
  }, [viewYear, viewMonth]);

  const activeDaysInMonth = useMemo(
    () => countActiveDaysInMonth(studyLog, viewYear, viewMonth),
    [studyLog, viewYear, viewMonth]
  );

  const weeklyProgress = useMemo(
    () => computeWeeklyGoalProgress(studyLog, weeklyStudyGoalDays, todayStr),
    [studyLog, weeklyStudyGoalDays, todayStr]
  );

  const currentWeekDays = useMemo(
    () => getCurrentWeekActivityDays(studyLog, todayStr),
    [studyLog, todayStr]
  );

  const inspectedDate = hoveredDate ?? selectedDate;
  const inspectedEntry = studyLog[inspectedDate];
  const inspectedStudied = isDayStudied(inspectedEntry);
  const inspectedCount = getDayActivityCount(inspectedEntry);
  const inspectedLabel = formatExamDayDate(inspectedDate);

  const goPrevMonth = () => {
    setHoveredDate(null);
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    setHoveredDate(null);
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToToday = () => {
    setHoveredDate(null);
    setViewYear(todayYear);
    setViewMonth(todayMonth - 1);
    setSelectedDate(todayStr);
  };

  const isViewingCurrentMonth = viewYear === todayYear && viewMonth === todayMonth - 1;
  const weeklyGoalMet = weeklyProgress.activeDaysThisWeek >= weeklyProgress.goalDays;

  return (
    <section
      aria-label="Monthly Consistency Calendar"
      className="flex h-full flex-col justify-between rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-6"
    >
      <div>
        {/* Card Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text-main)]">
              Monthly Consistency Calendar
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              <span className="font-mono font-semibold text-[var(--primary-text)]">
                {activeDaysInMonth}
              </span>{' '}
              active {activeDaysInMonth === 1 ? 'day' : 'days'} in {MONTH_NAMES[viewMonth]}{' '}
              {viewYear}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {!isViewingCurrentMonth && (
              <button
                type="button"
                onClick={goToToday}
                className="shrink-0 rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-[var(--primary-text)] transition-colors hover:bg-[var(--primary-soft)]"
              >
                Today
              </button>
            )}
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Previous calendar month"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--primary-soft)] hover:text-[var(--primary-text)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Next calendar month"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--primary-soft)] hover:text-[var(--primary-text)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="mt-4 grid grid-cols-7 gap-1.5 text-center">
          {WEEKDAYS.map((day) => (
            <span
              key={day}
              className="py-1 text-[11px] font-semibold text-[var(--text-muted)]"
            >
              {day}
            </span>
          ))}
        </div>

        {/* Violet Heatmap Month Grid */}
        <div
          className="mt-1 grid grid-cols-7 gap-1.5"
          role="grid"
          aria-label={`Study activity for ${MONTH_NAMES[viewMonth]} ${viewYear}`}
          onMouseLeave={() => setHoveredDate(null)}
        >
          {cells.map((cell, idx) => {
            const entry = studyLog[cell.dateString];
            const level = getDayIntensityLevel(entry);
            const count = getDayActivityCount(entry);
            const isToday = cell.dateString === todayStr;
            const isFuture = cell.dateString > todayStr;
            const isSelected = cell.dateString === selectedDate && !isFuture;
            const isHovered = cell.dateString === hoveredDate && !isFuture;
            const { dayName, formattedDate } = formatExamDayDate(cell.dateString);
            const colIdx = idx % 7;

            const tooltipPosition =
              colIdx <= 1
                ? 'left-0'
                : colIdx >= 5
                  ? 'right-0'
                  : 'left-1/2 -translate-x-1/2';

            const activityLabels = isHovered ? getDayActivityLabels(entry) : [];
            const previewLabels = activityLabels.slice(0, 3);
            const extraCount = Math.max(0, activityLabels.length - previewLabels.length);

            return (
              <div key={cell.dateString} className="relative">
                <button
                  type="button"
                  disabled={isFuture}
                  data-date={cell.dateString}
                  data-intensity={isFuture ? 0 : level}
                  onMouseEnter={() => {
                    if (!isFuture) setHoveredDate(cell.dateString);
                  }}
                  onFocus={() => {
                    if (!isFuture) setHoveredDate(cell.dateString);
                  }}
                  onBlur={() => setHoveredDate((curr) => (curr === cell.dateString ? null : curr))}
                  onClick={() => {
                    if (isFuture) return;
                    setSelectedDate(cell.dateString);
                    setHoveredDate(null);
                    if (!cell.inCurrentMonth) {
                      const [cy, cm] = cell.dateString.split('-').map(Number);
                      setViewYear(cy);
                      setViewMonth(cm - 1);
                    }
                  }}
                  aria-label={`${dayName}, ${formattedDate}: ${
                    isFuture
                      ? 'Upcoming date'
                      : count === 0
                        ? 'No study activity logged'
                        : `${count} study ${count === 1 ? 'activity' : 'activities'} logged`
                  }`}
                  aria-pressed={isSelected}
                  className={`font-mono flex h-9 w-full items-center justify-center rounded-lg border text-xs font-semibold transition-colors ${
                    isFuture
                      ? 'cursor-default border-[var(--border-light)] bg-[var(--bg-canvas)] text-[var(--text-muted)] opacity-35'
                      : HEAT_LEVEL_CLASSES[level]
                  } ${!cell.inCurrentMonth && !isFuture ? 'opacity-40' : ''} ${
                    isSelected
                      ? 'ring-2 ring-[var(--primary)] ring-offset-1 ring-offset-[var(--bg-surface)]'
                      : isToday
                        ? 'ring-1 ring-[var(--primary)]'
                        : ''
                  }`}
                >
                  {cell.dayNumber}
                </button>

                {isHovered && (
                  <div
                    role="tooltip"
                    className={`pointer-events-none absolute bottom-full z-20 mb-2 w-56 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[11px] shadow-lg ${tooltipPosition}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-[var(--text-main)]">{formattedDate}</p>
                      <span
                        className={`font-mono shrink-0 text-[10px] font-semibold ${
                          count > 0 ? 'text-[var(--primary-text)]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {count === 0 ? 'Rest' : `${count} logged`}
                      </span>
                    </div>
                    {previewLabels.length === 0 ? (
                      <p className="mt-1 text-[var(--text-muted)]">No activity logged</p>
                    ) : (
                      <ul className="mt-1.5 space-y-0.5 text-[var(--text-secondary)]">
                        {previewLabels.map((lbl, i) => (
                          <li key={`${cell.dateString}-tip-${i}`} className="truncate">
                            · {lbl}
                          </li>
                        ))}
                        {extraCount > 0 && (
                          <li className="font-medium text-[var(--primary-text)]">
                            +{extraCount} more
                          </li>
                        )}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Intensity Legend */}
        <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-[var(--text-muted)]">
          <span>Less</span>
          {([0, 1, 2, 3, 4] as const).map((lvl) => (
            <span
              key={lvl}
              className={`h-3 w-3 rounded-[4px] border ${HEAT_LEVEL_CLASSES[lvl]}`}
              aria-hidden="true"
            />
          ))}
          <span>More</span>
        </div>
      </div>

      {/* Weekly Consistency 7-Day Strip + Adjustable Goal (hairline divider, no nested card) */}
      <div
        className="mt-4 border-t border-[var(--border-light)] pt-4"
        data-testid="weekly-consistency-strip"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h3 className="text-xs font-semibold text-[var(--text-main)]">
              Weekly Consistency
            </h3>
            <span
              className={`font-mono text-xs font-semibold ${
                weeklyGoalMet ? 'text-[var(--primary-text)]' : 'text-[var(--text-secondary)]'
              }`}
              data-testid="weekly-goal-counter"
            >
              {weeklyProgress.activeDaysThisWeek} / {weeklyProgress.goalDays} days
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <label
              htmlFor="weekly-study-goal-select"
              className="text-[11px] font-medium text-[var(--text-muted)]"
            >
              Goal
            </label>
            <select
              id="weekly-study-goal-select"
              value={weeklyProgress.goalDays}
              onChange={(e) => onChangeWeeklyGoal(Number(e.target.value))}
              className="font-mono rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] font-semibold text-[var(--text-main)]"
            >
              {[1, 2, 3, 4, 5, 6, 7].map((days) => (
                <option key={days} value={days}>
                  {days} {days === 1 ? 'day' : 'days'}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-2.5 grid grid-cols-7 gap-1.5" aria-label="Current week study days">
          {currentWeekDays.map((wd) => (
            <button
              key={wd.date}
              type="button"
              disabled={wd.isFuture}
              onClick={() => {
                if (wd.isFuture) return;
                setSelectedDate(wd.date);
                const [wy, wm] = wd.date.split('-').map(Number);
                setViewYear(wy);
                setViewMonth(wm - 1);
              }}
              data-week-day={wd.date}
              data-studied={wd.studied ? 'true' : 'false'}
              aria-label={`${wd.shortLabel} (${wd.date}): ${
                wd.isFuture ? 'Upcoming' : wd.studied ? 'Studied' : 'Not yet studied'
              }`}
              className={`flex flex-col items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-semibold transition-colors ${
                wd.isFuture
                  ? 'cursor-default border-[var(--border-light)] bg-[var(--bg-canvas)] text-[var(--text-muted)] opacity-45'
                  : wd.studied
                    ? 'border-[var(--primary-action)] bg-[var(--primary-action)] text-[var(--primary-contrast)]'
                    : wd.isToday
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-text)]'
                      : 'border-[var(--border-light)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:bg-[var(--primary-soft)]'
              }`}
            >
              <span>{wd.shortLabel}</span>
              <span className="flex h-3.5 w-3.5 items-center justify-center" aria-hidden="true">
                {wd.studied ? (
                  <Check className="h-3 w-3 stroke-[2.75]" />
                ) : (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      wd.isToday ? 'bg-[var(--primary)]' : 'bg-[var(--border-strong)]'
                    }`}
                  />
                )}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Inline Day Activity Readout (no nested card box) */}
      <div className="mt-4 border-t border-[var(--border-light)] pt-4">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-xs font-semibold text-[var(--text-main)]">
            {inspectedLabel.dayName}, {inspectedLabel.formattedDate}
            {inspectedDate === todayStr ? ' (Today)' : ''}
          </p>
          <span
            className={`shrink-0 text-[11px] font-semibold ${
              inspectedStudied ? 'text-[var(--primary-text)]' : 'text-[var(--text-muted)]'
            }`}
          >
            {inspectedStudied ? `Studied · ${inspectedCount}` : 'Rest day'}
          </span>
        </div>

        {!inspectedStudied || !inspectedEntry ? (
          <p className="mt-1.5 text-xs text-[var(--text-muted)]">
            {inspectedDate === todayStr
              ? 'Complete a task, finish a syllabus topic, log a score, or use Check-In Today above.'
              : 'No study activities were recorded on this date.'}
          </p>
        ) : (
          <ul className="mt-2.5 space-y-1.5 text-xs text-[var(--text-secondary)]">
            {inspectedEntry.manualCheckIn && (
              <li className="flex items-start gap-2">
                <Flame
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]"
                  aria-hidden="true"
                />
                <span>Manual daily study check-in</span>
              </li>
            )}
            {inspectedEntry.completedTasks.map((taskLabel) => (
              <li key={`task-${taskLabel}`} className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--primary)]"
                  aria-hidden="true"
                />
                <span className="min-w-0 truncate">Task: {taskLabel}</span>
              </li>
            ))}
            {inspectedEntry.completedTopics.map((topicLabel) => (
              <li key={`topic-${topicLabel}`} className="flex items-start gap-2">
                <BookOpen
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--primary-text)]"
                  aria-hidden="true"
                />
                <span className="min-w-0 truncate">Topic: {topicLabel}</span>
              </li>
            ))}
            {inspectedEntry.loggedScores.map((scoreLabel, sIdx) => (
              <li key={`score-${sIdx}-${scoreLabel}`} className="flex items-start gap-2">
                <Award
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]"
                  aria-hidden="true"
                />
                <span className="min-w-0 truncate">Score: {scoreLabel}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
