const DB_NAME = "signtalk-training";
const STORE_NAME = "samples";
const LEGACY_KEY = "signtalk-training-samples";

let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  databasePromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return databasePromise;
}

async function readIndexedSamples<T>(): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result as T[]);
    request.onerror = () => reject(request.error);
  });
}

async function writeIndexedSamples<T extends { id?: string }>(samples: T[]): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    store.clear();
    for (const sample of samples) store.put(sample);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

/** Migrate old small drafts once; keep them if the migration cannot finish. */
export async function loadTrainingSamples<T extends { id?: string }>(): Promise<T[]> {
  const existing = await readIndexedSamples<T>();
  if (existing.length) return existing;
  const legacy = localStorage.getItem(LEGACY_KEY);
  if (!legacy) return [];
  const parsed = JSON.parse(legacy) as T[];
  if (!Array.isArray(parsed)) throw new Error("Invalid legacy training data");
  const migrated = parsed.map(sample => ({ ...sample, id: sample.id || crypto.randomUUID() }));
  await writeIndexedSamples(migrated);
  localStorage.removeItem(LEGACY_KEY);
  return migrated;
}

/** One atomic replacement so delete/withdraw operations cannot leave partial data. */
export async function saveTrainingSamples<T extends { id?: string }>(samples: T[]): Promise<void> {
  await writeIndexedSamples(samples);
}
