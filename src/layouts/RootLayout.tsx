import { Moon, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, Container } from '@/components';
import { getAppConfig } from '@/lib/env';
import type { ThemeMode } from '@/types/common';

export interface RootLayoutProps {
  readonly children: ReactNode;
  readonly theme: ThemeMode;
  readonly onToggleTheme: () => void;
}

export function RootLayout({ children, theme, onToggleTheme }: RootLayoutProps) {
  const { appName, baseUrl } = getAppConfig();
  const isDark = theme === 'dark';
  const currentYear = new Date().getFullYear();

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur-xs">
        <Container className="flex h-16 items-center justify-between gap-8">
          <a
            href={baseUrl}
            className="font-display text-base font-semibold tracking-tight text-foreground whitespace-nowrap shrink-0 rounded-xs focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            {appName}
          </a>

          <Button
            variant="secondary"
            size="sm"
            onClick={onToggleTheme}
            aria-pressed={isDark}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {isDark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
            <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
          </Button>
        </Container>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-border py-6">
        <Container className="flex flex-col gap-1 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>
            &copy; {currentYear} {appName}
          </span>
          <span>Project foundation shell</span>
        </Container>
      </footer>
    </div>
  );
}
