// Keeps a selfie chosen while signed out, so it survives the sign-in redirect.
// The file stays in this browser's IndexedDB only and is removed when read back or after 30 minutes.

const DB_NAME = "newself";
const STORE = "pending-selfie";
const KEY = "selfie";
const MAX_AGE_MS = 30 * 60 * 1000;

type PendingRecord = { file: Blob; name: string; type: string; savedAt: number };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = run(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function savePendingSelfie(file: File) {
  try {
    const record: PendingRecord = { file, name: file.name, type: file.type, savedAt: Date.now() };
    await withStore("readwrite", (store) => store.put(record, KEY));
  } catch {
    // Storage unavailable (private mode or blocked): the user picks the photo again after sign-in.
  }
}

export async function takePendingSelfie(): Promise<File | undefined> {
  try {
    const record = await withStore<PendingRecord | undefined>("readonly", (store) => store.get(KEY));
    if (!record) return undefined;
    await withStore("readwrite", (store) => store.delete(KEY));
    if (Date.now() - record.savedAt > MAX_AGE_MS) return undefined;
    return new File([record.file], record.name, { type: record.type });
  } catch {
    return undefined;
  }
}
