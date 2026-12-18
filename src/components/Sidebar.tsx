import {
  BarChart3,
  BookOpen,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Download,
  GraduationCap,
  LayoutDashboard,
  Moon,
  Sun,
  Upload,
} from 'lucide-react';
import type { NavSection, ThemeMode } from '../types/study';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onExportJson: () => void;
  onTriggerImport: () => void;
}

export const MAIN_NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
  { id: 'planner', label: 'Study Planner', shortLabel: 'Planner', icon: BookOpen },
  { id: 'datesheet', label: 'Exam Datesheet', shortLabel: 'Datesheet', icon: CalendarClock },
  { id: 'marks', label: 'Marks & Analytics', shortLabel: 'Marks', icon: BarChart3 },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  theme,
  onToggleTheme,
  onExportJson,
  onTriggerImport,
}: SidebarProps) {
  const isDark = theme === 'dark';

  return (
    <aside
      aria-label="Workspace sidebar"
      className={`sticky top-0 hidden h-screen shrink-0 flex-col justify-between border-r border-[var(--border-light)] bg-[var(--bg-sidebar)] text-[var(--text-main)] transition-[width,background-color] duration-200 lg:flex ${
        collapsed ? 'w-[76px]' : 'w-[248px]'
      }`}
    >
      <div>
        {/* Brand Header */}
        <div
          className={`flex h-16 items-center border-b border-[var(--border-light)] ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => onSelectSection('dashboard')}
            className="flex min-w-0 items-center gap-2.5 rounded-xl text-left"
            title={collapsed ? 'STUDY LABS — Dashboard' : undefined}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--primary-action)] text-[var(--primary-contrast)] shadow-xs">
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
            </div>
            {!collapsed && (
              <span className="font-display truncate text-base font-bold tracking-tight whitespace-nowrap text-[var(--text-main)]">
                STUDY LABS
              </span>
            )}
          </button>

          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-main)]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* 4-Tab Minimal Navigation */}
        <nav aria-label="Main navigation" className="space-y-1.5 p-3">
          {collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="mb-2 flex w-full items-center justify-center rounded-[10px] py-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-main)]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {MAIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                title={collapsed ? item.label : undefined}
                aria-label={collapsed ? item.label : undefined}
                aria-current={isActive ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-xl py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                  collapsed ? 'justify-center px-2' : 'px-3.5'
                } ${
                  isActive
                    ? 'bg-[var(--primary-action)] font-semibold text-[var(--primary-contrast)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-main)]'
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Sidebar Footer: Dark Mode Toggle & JSON Backup */}
      <div className="border-t border-[var(--border-light)] p-3">
        {collapsed ? (
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleTheme}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-pressed={isDark}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--primary-soft)] hover:text-[var(--primary-text)]"
            >
              {isDark ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <div className="my-0.5 w-6 border-t border-[var(--border-light)]" />
            <button
              type="button"
              onClick={onExportJson}
              title="Export JSON backup"
              aria-label="Export JSON backup"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-main)]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onTriggerImport}
              title="Import JSON backup"
              aria-label="Import JSON backup"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-main)]"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Dark / Light Mode Toggle */}
            <button
              type="button"
              onClick={onToggleTheme}
              role="switch"
              aria-checked={isDark}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--border-light)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-main)] transition-colors hover:border-[var(--primary-border)] hover:bg-[var(--primary-soft)]"
            >
              <span className="flex items-center gap-2 whitespace-nowrap">
                {isDark ? (
                  <Sun className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                ) : (
                  <Moon className="h-3.5 w-3.5 shrink-0 text-[var(--primary-text)]" aria-hidden="true" />
                )}
                <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
              </span>
              <span
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                  isDark ? 'bg-[var(--primary-action)]' : 'bg-[var(--border-strong)]'
                }`}
                aria-hidden="true"
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-[var(--bg-surface)] shadow-xs transition-transform ${
                    isDark ? 'translate-x-[18px]' : 'translate-x-[3px]'
                  }`}
                />
              </span>
            </button>

            {/* Backup Data Controls */}
            <div className="space-y-1.5">
              <p className="px-1 text-xs font-medium text-[var(--text-muted)]">
                Backup Data
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onExportJson}
                  className="flex items-center justify-center gap-1.5 rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs font-medium whitespace-nowrap text-[var(--text-secondary)] transition-colors hover:border-[var(--primary-border)] hover:bg-[var(--primary-soft)] hover:text-[var(--primary-text)]"
                >
                  <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Export</span>
                </button>
                <button
                  type="button"
                  onClick={onTriggerImport}
                  className="flex items-center justify-center gap-1.5 rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs font-medium whitespace-nowrap text-[var(--text-secondary)] transition-colors hover:border-[var(--primary-border)] hover:bg-[var(--primary-soft)] hover:text-[var(--primary-text)]"
                >
                  <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Import</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
