import { Component, type ErrorInfo, type ReactNode } from 'react';
import type { AppError } from '@/types/common';
import { normalizeError } from '@/utils/errors';
import { ErrorFallback } from './ErrorFallback';

export interface ErrorBoundaryFallbackProps {
  readonly error: AppError;
  readonly onReset: () => void;
}

export interface ErrorBoundaryProps {
  readonly children: ReactNode;
  readonly fallback?: (props: ErrorBoundaryFallbackProps) => ReactNode;
  readonly onError?: (error: AppError, info: ErrorInfo) => void;
  readonly onReset?: () => void;
}

export interface ErrorBoundaryState {
  readonly hasError: boolean;
  readonly error: AppError | null;
}

const INITIAL_STATE: ErrorBoundaryState = {
  hasError: false,
  error: null,
};

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = INITIAL_STATE;

  public static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      error: normalizeError(error),
    };
  }

  public override componentDidCatch(error: Error, info: ErrorInfo): void {
    const normalized = normalizeError(error);
    this.props.onError?.(normalized, info);
  }

  private readonly handleReset = (): void => {
    this.setState(INITIAL_STATE);
    this.props.onReset?.();
  };

  public override render(): ReactNode {
    if (this.state.hasError && this.state.error !== null) {
      if (this.props.fallback) {
        return this.props.fallback({ error: this.state.error, onReset: this.handleReset });
      }
      return <ErrorFallback error={this.state.error} onReset={this.handleReset} />;
    }

    return this.props.children;
  }
}
