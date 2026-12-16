import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ErrorBoundary } from './ErrorBoundary';
import { ErrorFallback } from './ErrorFallback';

test('ErrorBoundary.getDerivedStateFromError normalizes thrown errors', () => {
  const nextState = ErrorBoundary.getDerivedStateFromError(new Error('Render failed'));
  assert.equal(nextState.hasError, true);
  assert.equal(nextState.error?.message, 'Render failed');
});

test('ErrorFallback renders accessible alert and recovery buttons', () => {
  const html = renderToStaticMarkup(
    createElement(ErrorFallback, {
      error: { message: 'Unable to render module.' },
      onReset: () => undefined,
    }),
  );

  assert.match(html, /role="alert"/);
  assert.match(html, /Something went wrong/);
  assert.match(html, /Unable to render module\./);
  assert.match(html, /Try again/);
  assert.match(html, /Reload page/);
});
