import assert from 'node:assert/strict';
import test from 'node:test';
import { cn } from './cn';

test('cn joins non-empty class names and omits falsy entries', () => {
  assert.equal(cn('px-4', false, null, undefined, '', '   ', 'py-2', 'text-sm'), 'px-4 py-2 text-sm');
  assert.equal(cn(undefined, false), '');
});
