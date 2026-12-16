import type { AppConfig } from '@/types/common';

const DEFAULT_APP_NAME = 'STUDY LABS';

function readTrimmedString(value: string | undefined, fallback: string): string {
  if (typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

export function getAppConfig(): AppConfig {
  return {
    appName: readTrimmedString(import.meta.env.VITE_APP_NAME, DEFAULT_APP_NAME),
    apiBaseUrl: readTrimmedString(import.meta.env.VITE_API_BASE_URL, ''),
    baseUrl: import.meta.env.BASE_URL ?? '/',
  };
}
