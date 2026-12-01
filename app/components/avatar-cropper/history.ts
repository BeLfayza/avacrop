import { OUTPUT_SIZE } from "./cropMath";

export const MAX_HISTORY_ENTRIES = 12;

const DB_NAME = "avacrop";
const DB_VERSION = 1;
const STORE_NAME = "crop-history";

export type StoredCrop = {
  blob: Blob;
  createdAt: number;
  fileName: string;
  id: string;
  resolution: number;
  size: number;
};

export type CropHistoryItem = StoredCrop & {
  url: string;
};

let memoryOnly = false;
let fallbackEntries: StoredCrop[] | null = null;

function memoryEntries() {
  fallbackEntries ??= [];
  return fallbackEntries;
}

function sortNewest(entries: StoredCrop[]) {
  return [...entries].sort((a, b) => b.createdAt - a.createdAt);
}

function createId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("History storage is unavailable"));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await openDatabase();

  try {
    const transaction = db.transaction(STORE_NAME, mode);
    return await new Promise<T>((resolve, reject) => {
      const request = run(transaction.objectStore(STORE_NAME));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error("History request failed"));
    });
  } finally {
    db.close();
  }
}

async function readAllFromDb() {
  return withStore<StoredCrop[]>("readonly", (store) => store.getAll());
}

async function readAllEntries() {
  if (memoryOnly) return [...memoryEntries()];

  try {
    return await readAllFromDb();
  } catch {
    memoryOnly = true;
    return [...memoryEntries()];
  }
}

export async function readCropHistory(): Promise<StoredCrop[]> {
  const entries = sortNewest(await readAllEntries()).slice(
    0,
    MAX_HISTORY_ENTRIES,
  );

  return entries.map((item) => ({
    ...item,
    resolution: item.resolution ?? OUTPUT_SIZE,
  }));
}

export async function saveCropHistory(
  blob: Blob,
  fileName: string,
  resolution: number,
): Promise<StoredCrop> {
  const entry: StoredCrop = {
    blob,
    createdAt: Date.now(),
    fileName,
    id: createId(),
    resolution,
    size: blob.size,
  };

  const existing = await readAllEntries();
  const kept = sortNewest([...existing, entry]).slice(0, MAX_HISTORY_ENTRIES);
  const keptIds = new Set(kept.map((item) => item.id));
  const dropped = existing.filter((item) => !keptIds.has(item.id));

  if (memoryOnly) {
    fallbackEntries = kept;
    return entry;
  }

  try {
    await withStore("readwrite", (store) => store.put(entry));
    for (const item of dropped) {
      await withStore("readwrite", (store) => store.delete(item.id));
    }
  } catch {
    memoryOnly = true;
    fallbackEntries = kept;
  }

  return entry;
}

export async function deleteCropHistory(id: string) {
  if (memoryOnly) {
    fallbackEntries = memoryEntries().filter((item) => item.id !== id);
    return;
  }

  try {
    await withStore("readwrite", (store) => store.delete(id));
  } catch {
    memoryOnly = true;
    fallbackEntries = (fallbackEntries ?? []).filter((item) => item.id !== id);
  }
}

export async function clearCropHistory() {
  if (!memoryOnly) {
    try {
      await withStore("readwrite", (store) => store.clear());
    } catch {
      memoryOnly = true;
    }
  }

  fallbackEntries = [];
}
