import assert from 'node:assert/strict';
import test from 'node:test';
import { createStorageService, type StorageLike } from './storage';

function createMemoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

test('storage service reads, writes, parses JSON, and removes values', () => {
  const memory = createMemoryStorage();
  const service = createStorageService(() => memory);

  assert.equal(service.setString('theme', 'dark'), true);
  assert.equal(service.getString('theme'), 'dark');

  assert.equal(service.setJson('prefs', { compact: true }), true);
  assert.deepEqual(service.getJson<{ compact: boolean }>('prefs'), { compact: true });

  assert.equal(service.remove('theme'), true);
  assert.equal(service.getString('theme'), null);
});

test('storage service safely ignores malformed JSON and throwing backends', () => {
  const memory = createMemoryStorage();
  memory.setItem('broken', '{not-json');
  const service = createStorageService(() => memory);
  assert.equal(service.getJson('broken'), null);

  const failing = createStorageService(() => {
    throw new Error('Storage disabled');
  });
  assert.equal(failing.getString('any'), null);
  assert.equal(failing.setString('any', 'value'), false);
  assert.equal(failing.remove('any'), false);
});
