import { describe, expect, it } from 'vitest';
import {
  memoryBackend,
  readKey,
  removeKey,
  STORAGE_KEYS,
  webStorageBackend,
  writeKey,
  type StorageBackend,
} from '../../../src/store/storage';

describe('storage', () => {
  it('registers the twenty-one keys', () => {
    expect(STORAGE_KEYS).toEqual({
      game: 'twenty-one.game',
      settings: 'twenty-one.settings',
      corrupt: 'twenty-one.game.corrupt',
    });
  });

  it('memory backend round-trips', () => {
    const b = memoryBackend({ a: '1' });
    expect(b.get('a')).toBe('1');
    expect(b.set('b', '2')).toBe(true);
    expect(b.get('b')).toBe('2');
    b.remove('a');
    expect(b.get('a')).toBeNull();
    expect(writeKey(b, 'game', 'x')).toBe(true);
    expect(readKey(b, 'game')).toBe('x');
    expect(b.data.get('twenty-one.game')).toBe('x');
    removeKey(b, 'game');
    expect(readKey(b, 'game')).toBeNull();
  });

  it('web storage wrapper never throws', () => {
    const errors: string[] = [];
    const throwing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        const e = new Error('full');
        e.name = 'QuotaExceededError';
        throw e;
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    const b = webStorageBackend(throwing, (m) => errors.push(m));
    expect(b.get('k')).toBeNull();
    expect(b.set('k', 'v')).toBe(false);
    expect(() => b.remove('k')).not.toThrow();
    expect(errors[0]).toContain('QuotaExceededError');
  });

  it('key helpers survive a backend that throws', () => {
    const bad: StorageBackend = {
      get: () => {
        throw new Error('x');
      },
      set: () => {
        throw new Error('x');
      },
      remove: () => {
        throw new Error('x');
      },
    };
    expect(readKey(bad, 'game')).toBeNull();
    expect(writeKey(bad, 'game', 'v')).toBe(false);
    expect(() => removeKey(bad, 'game')).not.toThrow();
  });
});
