import assert from 'node:assert/strict';
import test from 'node:test';
import { createAppError, getErrorMessage, normalizeError } from './errors';

test('normalizeError extracts message and optional code from Error instances', () => {
  const source = Object.assign(new Error('Network timeout'), { code: 'ETIMEDOUT' });
  const result = normalizeError(source);

  assert.equal(result.message, 'Network timeout');
  assert.equal(result.code, 'ETIMEDOUT');
  assert.equal(result.cause, source);
});

test('normalizeError handles strings and blanks safely', () => {
  assert.equal(normalizeError('  Failed to load  ').message, 'Failed to load');
  assert.equal(normalizeError('   ', 'Fallback copy').message, 'Fallback copy');
});

test('normalizeError handles structured error-like objects and unknown values', () => {
  const structured = normalizeError({ message: 'Forbidden', code: '403' });
  assert.equal(structured.message, 'Forbidden');
  assert.equal(structured.code, '403');

  assert.equal(normalizeError(null, 'Safe fallback').message, 'Safe fallback');
  assert.equal(normalizeError(42, 'Safe fallback').message, 'Safe fallback');
});

test('createAppError and getErrorMessage enforce non-empty messages', () => {
  const created = createAppError('   ');
  assert.ok(created.message.length > 0);
  assert.equal(getErrorMessage(new Error('Disk full')), 'Disk full');
});
