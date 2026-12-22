/** Persistence helpers: localStorage progress + IndexedDB content library. */

// ---------- localStorage (checklists + reading progress) ----------
const CHECK_KEY = "aifm-checklists-v1";
const READ_KEY = "aifm-read-v1";

export type CheckState = Record<string, boolean[]>;

export function loadChecks(): CheckState {
  try {
    return JSON.parse(localStorage.getItem(CHECK_KEY) || "{}");
  } catch {
    return {};
  }
}

export function saveChecks(state: CheckState) {
  localStorage.setItem(CHECK_KEY, JSON.stringify(state));
}

export function loadRead(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(READ_KEY) || "{}");
  } catch {
    return {};
  }
}

export function saveRead(state: Record<string, boolean>) {
  localStorage.setItem(READ_KEY, JSON.stringify(state));
}

// ---------- IndexedDB (uploaded library items) ----------
export interface LibraryItem {
  id: string;
  name: string;
  category: "book" | "doc" | "comic" | "video" | "story";
  mime: string;
  size: number;
  addedAt: number;
  blob?: Blob;
  url?: string; // seeded (bundled) items use repo-relative URLs
  seeded?: boolean;
  description?: string;
}

const DB_NAME = "aifm-library";
const STORE = "uploads";

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        t.oncomplete = () => db.close();
      }),
  );
}

export async function idbPut(item: LibraryItem) {
  return tx("readwrite", (s) => s.put(item));
}

export async function idbAll(): Promise<LibraryItem[]> {
  const items = await tx<LibraryItem[]>("readonly", (s) => s.getAll());
  return (items || []).sort((a, b) => b.addedAt - a.addedAt);
}

export async function idbDelete(id: string) {
  return tx("readwrite", (s) => s.delete(id));
}

export async function idbClear() {
  return tx("readwrite", (s) => s.clear());
}

export function id(id = "") {
  return `u-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${id}`;
}
