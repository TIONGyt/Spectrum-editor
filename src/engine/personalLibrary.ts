import type { PersonalAudioItem, PersonalPhotoItem } from '../types/visualizer';

const DB_NAME = 'pasv-personal-library-v1';
const DB_VERSION = 1;
const STORE_PHOTOS = 'photos';
const STORE_AUDIOS = 'audios';

interface StoredPhotoRecord {
  id: string;
  name: string;
  blob: Blob;
  type: string;
  width: number;
  height: number;
  size: number;
  addedAt: number;
  selected?: boolean;
  sortOrder?: number;
}

interface StoredAudioRecord {
  id: string;
  name: string;
  blob: Blob;
  type: string;
  duration: number;
  sampleRate: number;
  channels: number;
  size: number;
  waveformPeaks: number[];
  addedAt: number;
}

function openLibraryDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
          db.createObjectStore(STORE_PHOTOS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_AUDIOS)) {
          db.createObjectStore(STORE_AUDIOS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadPersonalPhotos(): Promise<PersonalPhotoItem[]> {
  const db = await openLibraryDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PHOTOS, 'readonly');
      const req = tx.objectStore(STORE_PHOTOS).getAll();
      req.onsuccess = () => {
        const records = (req.result as StoredPhotoRecord[]) || [];
        records.sort((a, b) => {
          const aOrder = typeof a.sortOrder === 'number' ? a.sortOrder : Number.MAX_SAFE_INTEGER;
          const bOrder = typeof b.sortOrder === 'number' ? b.sortOrder : Number.MAX_SAFE_INTEGER;
          return aOrder - bOrder || b.addedAt - a.addedAt;
        });
        const items: PersonalPhotoItem[] = records.map((rec) => {
          const file = new File([rec.blob], rec.name, {
            type: rec.type || rec.blob.type || 'image/jpeg',
            lastModified: rec.addedAt,
          });
          return {
            id: rec.id,
            name: rec.name,
            file,
            url: URL.createObjectURL(file),
            width: rec.width,
            height: rec.height,
            size: rec.size,
            addedAt: rec.addedAt,
            selected: rec.selected ?? true,
          };
        });
        resolve(items);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function savePersonalPhoto(item: PersonalPhotoItem): Promise<void> {
  const db = await openLibraryDb();
  if (!db) return;

  const record: StoredPhotoRecord = {
    id: item.id,
    name: item.name,
    blob: item.file,
    type: item.file.type,
    width: item.width,
    height: item.height,
    size: item.size,
    addedAt: item.addedAt,
    selected: item.selected,
    sortOrder: undefined,
  };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PHOTOS, 'readwrite');
      tx.objectStore(STORE_PHOTOS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Persist the user's explicit photo-library order without rewriting image blobs.
 * Older records without sortOrder retain the legacy newest-first ordering until moved.
 */
export async function savePersonalPhotoOrder(ids: string[]): Promise<void> {
  const db = await openLibraryDb();
  if (!db || ids.length === 0) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PHOTOS, 'readwrite');
      const store = tx.objectStore(STORE_PHOTOS);
      const orderById = new Map(ids.map((id, index) => [id, index]));
      const request = store.openCursor();

      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        const record = cursor.value as StoredPhotoRecord;
        const sortOrder = orderById.get(record.id);
        if (sortOrder !== undefined && record.sortOrder !== sortOrder) {
          cursor.update({ ...record, sortOrder });
        }
        cursor.continue();
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function removePersonalPhoto(id: string): Promise<void> {
  const db = await openLibraryDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PHOTOS, 'readwrite');
      tx.objectStore(STORE_PHOTOS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadPersonalAudios(): Promise<PersonalAudioItem[]> {
  const db = await openLibraryDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIOS, 'readonly');
      const req = tx.objectStore(STORE_AUDIOS).getAll();
      req.onsuccess = () => {
        const records = (req.result as StoredAudioRecord[]) || [];
        records.sort((a, b) => b.addedAt - a.addedAt);
        const items: PersonalAudioItem[] = records.map((rec) => {
          const file = new File([rec.blob], rec.name, {
            type: rec.type || rec.blob.type || 'audio/mpeg',
            lastModified: rec.addedAt,
          });
          return {
            id: rec.id,
            name: rec.name,
            file,
            url: URL.createObjectURL(file),
            duration: rec.duration,
            sampleRate: rec.sampleRate,
            channels: rec.channels,
            size: rec.size,
            waveformPeaks: rec.waveformPeaks,
            addedAt: rec.addedAt,
          };
        });
        resolve(items);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function savePersonalAudio(item: PersonalAudioItem): Promise<void> {
  const db = await openLibraryDb();
  if (!db) return;

  const record: StoredAudioRecord = {
    id: item.id,
    name: item.name,
    blob: item.file,
    type: item.file.type,
    duration: item.duration,
    sampleRate: item.sampleRate,
    channels: item.channels,
    size: item.size,
    waveformPeaks: item.waveformPeaks,
    addedAt: item.addedAt,
  };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIOS, 'readwrite');
      tx.objectStore(STORE_AUDIOS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function removePersonalAudio(id: string): Promise<void> {
  const db = await openLibraryDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIOS, 'readwrite');
      tx.objectStore(STORE_AUDIOS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
