import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  buildCalendarMonthGrid,
  formatExamDayDate,
  getTodayDateString,
} from '../utils/studyLogic';

interface CalendarDatePickerPopoverProps {
  value: string; // YYYY-MM-DD
  onSelectDate: (dateString: string) => void;
  onClose: () => void;
  heading?: string;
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

function parseInitialYearMonth(value: string): { year: number; month: number } {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m] = value.split('-').map(Number);
    if (!Number.isNaN(y) && !Number.isNaN(m) && m >= 1 && m <= 12) {
      return { year: y, month: m - 1 };
    }
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
}

export function CalendarDatePickerPopover({
  value,
  onSelectDate,
  onClose,
  heading,
}: CalendarDatePickerPopoverProps) {
  const initial = parseInitialYearMonth(value);
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);
  const containerRef = useRef<HTMLDivElement>(null);

  const todayStr = getTodayDateString();
  const baseYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 11 }, (_, idx) => baseYear - 2 + idx);
  if (!yearOptions.includes(viewYear)) {
    yearOptions.push(viewYear);
    yearOptions.sort((a, b) => a - b);
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const cells = buildCalendarMonthGrid(viewYear, viewMonth);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    onSelectDate(getTodayDateString(now.getTime()));
    onClose();
  };

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label={heading || 'Interactive exam calendar date picker'}
      className="w-[304px] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-2xl"
    >
      {heading && (
        <p className="mb-2.5 truncate text-xs font-semibold text-[var(--text-primary)]">
          {heading}
        </p>
      )}

      {/* Month & Year Navigation */}
      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={goPrevMonth}
          aria-label="Previous month"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="flex min-w-0 flex-1 items-center justify-center gap-1.5">
          <select
            aria-label="Select month"
            value={viewMonth}
            onChange={(e) => setViewMonth(Number(e.target.value))}
            className="min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)]"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={idx}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Select year"
            value={viewYear}
            onChange={(e) => setViewYear(Number(e.target.value))}
            className="font-mono rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)]"
          >
            {yearOptions.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={goNextMonth}
          aria-label="Next month"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Weekday Labels */}
      <div className="mt-3 grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((day) => (
          <span
            key={day}
            className="py-1 text-[11px] font-semibold text-[var(--text-muted)]"
          >
            {day}
          </span>
        ))}
      </div>

      {/* Date Cells */}
      <div className="mt-1 grid grid-cols-7 gap-1" role="grid" aria-label="Calendar dates">
        {cells.map((cell) => {
          const isSelected = cell.dateString === value;
          const isToday = cell.dateString === todayStr;
          const { dayName, formattedDate } = formatExamDayDate(cell.dateString);
          return (
            <button
              key={cell.dateString}
              type="button"
              onClick={() => {
                onSelectDate(cell.dateString);
                onClose();
              }}
              aria-label={`Select ${dayName}, ${formattedDate}`}
              aria-pressed={isSelected}
              className={`font-mono flex h-8 w-full items-center justify-center rounded-lg text-xs transition-colors ${
                isSelected
                  ? 'bg-[var(--accent-primary)] font-bold text-[var(--accent-contrast)]'
                  : isToday
                    ? 'border border-[var(--primary)] font-semibold text-[var(--primary-text)] hover:bg-[var(--primary-soft)]'
                    : cell.inCurrentMonth
                      ? 'font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                      : 'text-[var(--text-muted)]/55 hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {cell.dayNumber}
            </button>
          );
        })}
      </div>

      {/* Footer Actions */}
      <div className="mt-3 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2.5">
        <button
          type="button"
          onClick={handleSelectToday}
          className="rounded-lg bg-[var(--primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--primary-text)] transition-colors hover:opacity-90"
        >
          Today
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        >
          Close
        </button>
      </div>
    </div>
  );
}
