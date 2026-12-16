import type { AppError } from '@/types/common';

const DEFAULT_ERROR_MESSAGE = 'An unexpected error occurred. Please try again.';

export function createAppError(message: string, code?: string, cause?: unknown): AppError {
  const trimmed = message.trim();
  return {
    message: trimmed.length > 0 ? trimmed : DEFAULT_ERROR_MESSAGE,
    ...(code !== undefined ? { code } : {}),
    ...(cause !== undefined ? { cause } : {}),
  };
}

function isAppErrorLike(value: unknown): value is { message: string; code?: unknown } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'message' in value &&
    typeof (value as { message: unknown }).message === 'string'
  );
}

/**
 * Converts any thrown value into a safe, consistently shaped AppError.
 */
export function normalizeError(error: unknown, fallbackMessage = DEFAULT_ERROR_MESSAGE): AppError {
  if (error instanceof Error) {
    const code = 'code' in error && typeof error.code === 'string' ? error.code : undefined;
    return createAppError(error.message || fallbackMessage, code, error);
  }

  if (typeof error === 'string') {
    return createAppError(error.trim().length > 0 ? error : fallbackMessage, undefined, error);
  }

  if (isAppErrorLike(error)) {
    const code = typeof error.code === 'string' ? error.code : undefined;
    return createAppError(error.message.trim().length > 0 ? error.message : fallbackMessage, code, error);
  }

  return createAppError(fallbackMessage, undefined, error);
}

export function getErrorMessage(error: unknown, fallbackMessage = DEFAULT_ERROR_MESSAGE): string {
  return normalizeError(error, fallbackMessage).message;
}
