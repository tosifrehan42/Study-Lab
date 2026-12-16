import { useEffect, useState } from 'react';
import {
  Download,
  GraduationCap,
  Moon,
  MoreHorizontal,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import type { NavSection, ThemeMode } from '../types/study';

interface TopBarProps {
  activeSection: NavSection;
  theme: ThemeMode;
  hasSampleData: boolean;
  currentStreak: number;
  studiedToday: boolean;
  onClickStreak: () => void;
  onToggleTheme: () => void;
  onRequestClearSampleData: () => void;
  onLoadSampleData: () => void;
  onExportJson: () => void;
  onTriggerImport: () => void;
}

const SECTION_TITLES: Record<NavSection, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Daily overview of syllabus progress, exams, and study consistency',
  },
  planner: {
    title: 'Study Planner',
    subtitle: 'Manage prioritized study tasks and your full-year subject syllabus',
  },
  datesheet: {
    title: 'Exam Datesheet',
    subtitle: 'Timetable, linked syllabus readiness, countdowns, and bulk upload',
  },
  marks: {
    title: 'Marks & Analytics',
    subtitle: 'Mock tests, practice papers, exam scores, trends, and mistake log',
  },
};

export function TopBar({
  activeSection,
  theme,
  hasSampleData,
  currentStreak,
  studiedToday,
  onClickStreak,
  onToggleTheme,
  onRequestClearSampleData,
  onLoadSampleData,
  onExportJson,
  onTriggerImport,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const current = SECTION_TITLES[activeSection];

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-light)] bg-[var(--surface-header)] px-4 backdrop-blur-md sm:px-6 lg:h-16 lg:px-8">
      <div className="flex min-w-0 items-center gap-2.5">
        <div
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--primary-action)] text-[var(--primary-contrast)] lg:hidden"
          aria-hidden="true"
        >
          <GraduationCap className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <h1 className="font-display truncate text-base font-bold tracking-tight text-[var(--text-main)] sm:text-lg">
            {current.title}
          </h1>
          <p className="hidden truncate text-xs text-[var(--text-muted)] xl:block">
            {current.subtitle}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {/* Live Current Study Streak Badge */}
        <button
          type="button"
          onClick={onClickStreak}
          aria-label={`${currentStreak} ${currentStreak === 1 ? 'Day' : 'Days'} Streak`}
          title={
            studiedToday
              ? 'Studied today — view consistency calendar'
              : 'Streak active — check in or complete a study item today'
          }
          className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors sm:px-3 ${
            currentStreak > 0
              ? 'border-[var(--accent-gold-border)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold-text)] hover:brightness-95 dark:hover:brightness-110'
              : 'border-[var(--border-light)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--primary-soft)]'
          }`}
        >
          <span aria-hidden="true">🔥</span>
          <span className="font-mono hidden sm:inline">
            {currentStreak} {currentStreak === 1 ? 'Day' : 'Days'} Streak
          </span>
          <span className="font-mono sm:hidden">{currentStreak}d</span>
        </button>

        {/* Desktop Sample Data Control */}
        {hasSampleData ? (
          <button
            type="button"
            onClick={onRequestClearSampleData}
            className="hidden h-9 shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-surface)] px-3 text-xs font-medium whitespace-nowrap text-[var(--text-secondary)] transition-colors hover:border-[var(--danger-border)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-text)] lg:inline-flex"
          >
            <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Reset / Clear Sample Data</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onLoadSampleData}
            className="hidden h-9 shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-surface)] px-3 text-xs font-medium whitespace-nowrap text-[var(--text-secondary)] transition-colors hover:border-[var(--primary-border)] hover:bg-[var(--primary-soft)] hover:text-[var(--primary-text)] lg:inline-flex"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Load Sample Data</span>
          </button>
        )}

        {/* Mobile / Tablet Workspace Data Menu */}
        <div className="relative lg:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Workspace backup and data options"
            aria-expanded={mobileMenuOpen}
            aria-haspopup="menu"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--primary-soft)] hover:text-[var(--primary-text)]"
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>

          {mobileMenuOpen && (
            <>
              <button
                type="button"
                aria-label="Close workspace options menu"
                onClick={() => setMobileMenuOpen(false)}
                className="fixed inset-0 z-20 cursor-default"
              />
              <div
                role="menu"
                aria-label="Workspace data options"
                className="absolute right-0 z-30 mt-2 w-56 rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-1.5 shadow-xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onExportJson();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-xs font-medium text-[var(--text-main)] transition-colors hover:bg-[var(--primary-soft)]"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                  <span>Export JSON Backup</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onTriggerImport();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-xs font-medium text-[var(--text-main)] transition-colors hover:bg-[var(--primary-soft)]"
                >
                  <Upload className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                  <span>Import JSON Backup</span>
                </button>
                <div className="my-1 border-t border-[var(--border-light)]" />
                {hasSampleData ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onRequestClearSampleData();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-xs font-medium text-[var(--danger-text)] transition-colors hover:bg-[var(--danger-soft)]"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Reset / Clear Sample Data</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onLoadSampleData();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-xs font-medium text-[var(--text-main)] transition-colors hover:bg-[var(--primary-soft)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    <span>Load Sample Data</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Mobile / Tablet Light / Dark Mode Switch (Desktop toggle lives in Sidebar Footer) */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--primary-soft)] hover:text-[var(--primary-text)] lg:hidden"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4 text-[var(--primary-text)]" aria-hidden="true" />
          )}
        </button>
      </div>
    </header>
  );
}
