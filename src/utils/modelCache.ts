const DB_NAME = 'ahmed-tools-ai-cache';
const DB_VERSION = 1;
const STORE_NAME = 'models';

export interface CachedModelRecord {
  key: string;
  buffer: ArrayBuffer;
  sizeBytes: number;
  cachedAt: number;
}

function openCacheDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, {keyPath: 'key'});
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB cache'));
  });
}

export async function getCachedModel(key: string): Promise<ArrayBuffer | null> {
  try {
    const db = await openCacheDb();
    return await new Promise<ArrayBuffer | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const record = req.result as CachedModelRecord | undefined;
        resolve(record ? record.buffer : null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function putCachedModel(key: string, buffer: ArrayBuffer): Promise<void> {
  try {
    const db = await openCacheDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: CachedModelRecord = {
        key,
        buffer,
        sizeBytes: buffer.byteLength,
        cachedAt: Date.now(),
      };
      const req = store.put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore quota errors gracefully so inference still proceeds in-memory
  }
}

export async function clearCachedModel(key: string): Promise<void> {
  try {
    const db = await openCacheDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore errors
  }
}

export async function getCachedModelInfo(key: string): Promise<{exists: boolean; sizeBytes: number; cachedAt?: number}> {
  try {
    const db = await openCacheDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        const record = req.result as CachedModelRecord | undefined;
        if (record) {
          resolve({exists: true, sizeBytes: record.sizeBytes, cachedAt: record.cachedAt});
        } else {
          resolve({exists: false, sizeBytes: 0});
        }
      };
      req.onerror = () => resolve({exists: false, sizeBytes: 0});
    });
  } catch {
    return {exists: false, sizeBytes: 0};
  }
}

export async function fetchModelWithCache(
  url: string,
  cacheKey: string,
  onProgress?: (loaded: number, total: number, fromCache: boolean) => void,
): Promise<{buffer: ArrayBuffer; fromCache: boolean}> {
  const cached = await getCachedModel(cacheKey);
  if (cached && cached.byteLength > 0) {
    onProgress?.(cached.byteLength, cached.byteLength, true);
    return {buffer: cached, fromCache: true};
  }

  const response = await fetch(url, {mode: 'cors'});
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: تعذر تحميل النموذج من الخادم`);
  }

  const contentLength = response.headers.get('Content-Length');
  const totalBytes = contentLength ? parseInt(contentLength, 10) : 0;

  let buffer: ArrayBuffer;
  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;

    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        onProgress?.(loaded, totalBytes || loaded, false);
      }
    }

    const combined = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    buffer = combined.buffer;
  } else {
    buffer = await response.arrayBuffer();
    onProgress?.(buffer.byteLength, buffer.byteLength, false);
  }

  // Clone buffer before storing in IndexedDB so original stays transferable
  await putCachedModel(cacheKey, buffer.slice(0));

  return {buffer, fromCache: false};
}
