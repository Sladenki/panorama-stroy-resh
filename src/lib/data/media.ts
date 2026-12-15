const DB_NAME = "panorama-stroy-media-v1";
const STORE = "files";

function canUseIdb() {
  return typeof indexedDB !== "undefined";
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB недоступен"));
  });
}

function asFile(key: string, value: unknown): File | null {
  if (value instanceof File) return value;
  if (value instanceof Blob) {
    const name = key.split("/").filter(Boolean).at(-1) || "file";
    return new File([value], name, { type: value.type || "application/octet-stream" });
  }
  return null;
}

export async function storeMedia(src: string, file: File) {
  if (!canUseIdb()) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(file, src);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Не удалось запомнить файл"));
  });
}

export async function loadAllMedia(): Promise<[string, File][]> {
  if (!canUseIdb()) return [];
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).openCursor();
    const entries: [string, File][] = [];
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve(entries);
        return;
      }
      const file = asFile(String(cursor.key), cursor.value);
      if (file) entries.push([String(cursor.key), file]);
      cursor.continue();
    };
    request.onerror = () => reject(request.error ?? new Error("Не удалось прочитать файлы"));
  });
}

export async function deleteMedia(srcList: string[]) {
  if (!canUseIdb() || srcList.length === 0) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    srcList.forEach((src) => store.delete(src));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Не удалось удалить файлы"));
  });
}

export async function clearMedia() {
  if (!canUseIdb()) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Не удалось очистить файлы"));
  });
}
