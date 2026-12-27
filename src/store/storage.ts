// Key registry + a tiny storage backend interface (adapted from routex src/store/storage.ts).
// The only module that touches localStorage. Backends never throw: reads of a missing or
// unreadable key return null, failed writes (quota, privacy mode) return false.

/** Registered keys. */
export const STORAGE_KEYS = {
  game: 'twenty-one.game',
  settings: 'twenty-one.settings',
  /** Raw copy of an unreadable game save, kept for diagnosis. */
  corrupt: 'twenty-one.game.corrupt',
} as const;

export type StorageKeyName = keyof typeof STORAGE_KEYS;

export interface StorageBackend {
  get(key: string): string | null;
  /** Returns false when the write failed. */
  set(key: string, value: string): boolean;
  remove(key: string): void;
}

/** Map-backed backend (tests, and the fallback when localStorage is unavailable). */
export function memoryBackend(
  initial?: Record<string, string>,
): StorageBackend & { readonly data: Map<string, string> } {
  const data = new Map<string, string>(initial ? Object.entries(initial) : []);
  return {
    data,
    get: (k) => data.get(k) ?? null,
    set: (k, v) => {
      data.set(k, v);
      return true;
    },
    remove: (k) => void data.delete(k),
  };
}

interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Wraps any Web Storage–like object so that no call can throw. */
export function webStorageBackend(
  storage: WebStorageLike,
  onError?: (message: string) => void,
): StorageBackend {
  return {
    get(key) {
      try {
        return storage.getItem(key);
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        storage.setItem(key, value);
        return true;
      } catch (error) {
        onError?.(`storage write failed key=${key}${error instanceof Error ? ` (${error.name})` : ''}`);
        return false;
      }
    },
    remove(key) {
      try {
        storage.removeItem(key);
      } catch {
        // ignore
      }
    },
  };
}

/** localStorage when reachable, else an in-memory backend. */
export function localStorageBackend(onError?: (message: string) => void): StorageBackend {
  try {
    if (typeof localStorage !== 'undefined' && localStorage !== null)
      return webStorageBackend(localStorage, onError);
  } catch {
    // Access can throw (privacy mode): fall through to memory.
  }
  const fallback = memoryBackend();
  // Keep the game playable but tell the UI that data will not survive a restart.
  return {
    ...fallback,
    set(key, value) {
      fallback.set(key, value);
      return false;
    },
  };
}

/** Safe helpers by registered key name (also guard against a user-supplied backend that throws). */
export function readKey(backend: StorageBackend, name: StorageKeyName): string | null {
  try {
    return backend.get(STORAGE_KEYS[name]);
  } catch {
    return null;
  }
}

export function writeKey(backend: StorageBackend, name: StorageKeyName, value: string): boolean {
  try {
    return backend.set(STORAGE_KEYS[name], value);
  } catch {
    return false;
  }
}

export function removeKey(backend: StorageBackend, name: StorageKeyName): void {
  try {
    backend.remove(STORAGE_KEYS[name]);
  } catch {
    // ignore
  }
}
