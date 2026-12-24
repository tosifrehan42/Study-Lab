const DB_NAME = 'study-labs-reference-files';
const DB_VERSION = 1;
const STORE_NAME = 'files';

export interface StoredReferenceFile {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  examCount: number;
  savedAt: string;
  blob: Blob;
}

export type ReferenceFileSummary = Omit<StoredReferenceFile, 'blob'>;

function openReferenceDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveReferenceFile(file: File, examCount: number): Promise<boolean> {
  const db = await openReferenceDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: StoredReferenceFile = {
        id: `ref-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        examCount,
        savedAt: new Date().toISOString(),
        blob: file,
      };
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function listReferenceFiles(): Promise<ReferenceFileSummary[]> {
  const db = await openReferenceDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const all = (req.result as StoredReferenceFile[]) ?? [];
        const summaries = all
          .map(({ blob: _blob, ...meta }) => meta)
          .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
        db.close();
        resolve(summaries);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function clearReferenceFiles(): Promise<boolean> {
  const db = await openReferenceDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}
