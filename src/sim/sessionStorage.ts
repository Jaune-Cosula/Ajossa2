import { sanitizeSavedSession, SavedSession } from './saveFiles';

const DB_NAME = 'ajossa_session_db';
const DB_VERSION = 1;
const STORE_NAME = 'sessions';
const ACTIVE_KEY = 'active';
const BACKUP_KEY = 'backup';
export const LEGACY_SESSION_STORAGE_KEY = 'ajossa_active_session_v1';

export interface SessionSaveResult {
  ok: boolean;
  backend: 'indexeddb' | 'localstorage';
  error?: string;
}

function openSessionDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open error'));
  });
}

function readFromStore(db: IDBDatabase, key: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB read error'));
  });
}

function writeWithBackup(db: IDBDatabase, session: SavedSession): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(ACTIVE_KEY);
    getReq.onsuccess = () => {
      const prev = getReq.result;
      if (prev && typeof prev === 'object') {
        store.put(prev, BACKUP_KEY);
      }
      store.put(session, ACTIVE_KEY);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write error'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted'));
  });
}

export async function saveActiveSession(session: SavedSession): Promise<SessionSaveResult> {
  try {
    const db = await openSessionDb();
    try {
      await writeWithBackup(db, session);
    } finally {
      db.close();
    }
    try {
      window.localStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
    } catch {
      // Ignore legacy cleanup error
    }
    return { ok: true, backend: 'indexeddb' };
  } catch (err) {
    // Fallback to localStorage only if IndexedDB failed/unavailable
    try {
      window.localStorage.setItem(LEGACY_SESSION_STORAGE_KEY, JSON.stringify(session));
      return { ok: true, backend: 'localstorage' };
    } catch (lsErr) {
      const msg =
        err instanceof Error
          ? err.message
          : lsErr instanceof Error
          ? lsErr.message
          : 'Storage write failed';
      return { ok: false, backend: 'localstorage', error: msg };
    }
  }
}

export async function loadActiveSession(): Promise<{
  session: SavedSession | null;
  fromBackup: boolean;
}> {
  const maxAgeMs = 12 * 3600 * 1000;
  const isFreshValid = (raw: unknown): SavedSession | null => {
    const clean = sanitizeSavedSession(raw);
    if (!clean) return null;
    if (Date.now() - clean.savedAtMs >= maxAgeMs) return null;
    return clean;
  };

  try {
    const db = await openSessionDb();
    try {
      const activeRaw = await readFromStore(db, ACTIVE_KEY);
      const active = isFreshValid(activeRaw);
      if (active) {
        return { session: active, fromBackup: false };
      }
      const backupRaw = await readFromStore(db, BACKUP_KEY);
      const backup = isFreshValid(backupRaw);
      if (backup) {
        return { session: backup, fromBackup: true };
      }
    } finally {
      db.close();
    }
  } catch {
    // Ignore IndexedDB read errors and try legacy localStorage below
  }

  try {
    const raw = window.localStorage.getItem(LEGACY_SESSION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const clean = isFreshValid(parsed);
      if (clean) {
        return { session: clean, fromBackup: false };
      }
      window.localStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
    }
  } catch {
    try {
      window.localStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
    } catch {
      // Ignore cleanup error
    }
  }

  return { session: null, fromBackup: false };
}
