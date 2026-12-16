export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface StorageService {
  getString(key: string): string | null;
  setString(key: string, value: string): boolean;
  getJson<T>(key: string): T | null;
  setJson<T>(key: string, value: T): boolean;
  remove(key: string): boolean;
}

function getBrowserLocalStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Wraps a Web Storage implementation so quota or privacy errors fail safely without throwing.
 */
export function createStorageService(resolveStorage: () => StorageLike | null): StorageService {
  return {
    getString(key) {
      try {
        return resolveStorage()?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    setString(key, value) {
      try {
        const backend = resolveStorage();
        if (!backend) {
          return false;
        }
        backend.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    },
    getJson<T>(key: string): T | null {
      const raw = this.getString(key);
      if (raw === null) {
        return null;
      }
      try {
        return JSON.parse(raw) as T;
      } catch {
        return null;
      }
    },
    setJson<T>(key: string, value: T): boolean {
      try {
        return this.setString(key, JSON.stringify(value));
      } catch {
        return false;
      }
    },
    remove(key) {
      try {
        const backend = resolveStorage();
        if (!backend) {
          return false;
        }
        backend.removeItem(key);
        return true;
      } catch {
        return false;
      }
    },
  };
}

export const storageService = createStorageService(getBrowserLocalStorage);
