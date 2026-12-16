import { useCallback, useEffect, useState } from 'react';
import { storageService } from '@/services/storage';
import type { ThemeMode } from '@/types/common';

export const THEME_STORAGE_KEY = 'study-labs:theme';

function readInitialTheme(): ThemeMode {
  const saved = storageService.getString(THEME_STORAGE_KEY);
  return saved === 'dark' ? 'dark' : 'light';
}

function applyThemeClass(theme: ThemeMode): void {
  if (typeof document === 'undefined') {
    return;
  }
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

export interface UseThemeResult {
  readonly theme: ThemeMode;
  readonly isDark: boolean;
  readonly setTheme: (next: ThemeMode) => void;
  readonly toggleTheme: () => void;
}

export function useTheme(): UseThemeResult {
  const [theme, setThemeState] = useState<ThemeMode>(readInitialTheme);

  useEffect(() => {
    applyThemeClass(theme);
    storageService.setString(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((current) => (current === 'dark' ? 'light' : 'dark'));
  }, []);

  return {
    theme,
    isDark: theme === 'dark',
    setTheme,
    toggleTheme,
  };
}
