import { AlertCircle, RotateCcw } from 'lucide-react';
import type { AppError } from '@/types/common';
import { Button } from './Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './Card';
import { Container } from './Container';

export interface ErrorFallbackProps {
  readonly error: AppError;
  readonly onReset?: () => void;
}

export function ErrorFallback({ error, onReset }: ErrorFallbackProps) {
  const handleReload = () => {
    window.location.reload();
  };

  return (
    <div className="flex min-h-dvh items-center bg-background py-16 text-foreground">
      <Container size="md">
        <Card role="alert" aria-live="assertive" className="mx-auto max-w-lg">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-danger">
              <AlertCircle size={18} aria-hidden="true" className="shrink-0" />
              <span>Application error</span>
            </div>
            <CardTitle className="mt-2 text-xl">Something went wrong</CardTitle>
            <CardDescription>{error.message}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            {onReset ? (
              <Button variant="primary" size="sm" onClick={onReset}>
                <RotateCcw size={15} aria-hidden="true" />
                <span>Try again</span>
              </Button>
            ) : null}
            <Button variant="secondary" size="sm" onClick={handleReload}>
              Reload page
            </Button>
          </CardContent>
        </Card>
      </Container>
    </div>
  );
}
