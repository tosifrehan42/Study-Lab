export type ThemeMode = 'light' | 'dark';

export interface AppError {
  readonly message: string;
  readonly code?: string;
  readonly cause?: unknown;
}

export interface AppConfig {
  readonly appName: string;
  readonly apiBaseUrl: string;
  readonly baseUrl: string;
}

export type AsyncStatus = 'idle' | 'loading' | 'success' | 'error';

export type Result<T, E = AppError> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };
