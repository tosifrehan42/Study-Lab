import type { NavSection } from '../types/study';
import { MAIN_NAV_ITEMS } from './Sidebar';

interface MobileBottomNavProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
}

export function MobileBottomNav({
  activeSection,
  onSelectSection,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-[var(--border-light)] bg-[var(--surface-header)] px-1 backdrop-blur-md lg:hidden"
    >
      {MAIN_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeSection === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectSection(item.id)}
            aria-current={isActive ? 'page' : undefined}
            aria-label={item.label}
            className={`flex min-h-[44px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[10px] px-1 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
              isActive
                ? 'font-semibold text-[var(--primary-text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            <span
              className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                isActive ? 'bg-[var(--primary-soft)]' : ''
              }`}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            </span>
            <span className="truncate">{item.shortLabel}</span>
          </button>
        );
      })}
    </nav>
  );
}
