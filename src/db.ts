/**
 * IndexedDB access for audio blobs. Metadata lives in localStorage (see config.ts).
 * Call initDB() once at startup before using any of the other functions.
 */

const DB_NAME = 'SoundboardDB';
const DB_VERSION = 1;
const STORE_NAME = 'audioStore';

let db: IDBDatabase | undefined;

const getDB = (): IDBDatabase => {
  if (db === undefined) {
    throw new Error('Database is not initialized');
  }
  return db;
};

export const initDB = (): Promise<void> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.addEventListener('upgradeneeded', () => {
      db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    });

    request.addEventListener('success', () => {
      db = request.result;
      resolve();
    });

    request.addEventListener('error', () => {
      console.error('IndexedDB error:', request.error);
      reject(request.error);
    });
  });

export const saveAudioToDB = (id: string, blob: Blob): Promise<void> =>
  new Promise((resolve, reject) => {
    const request = getDB()
      .transaction([STORE_NAME], 'readwrite')
      .objectStore(STORE_NAME)
      .put(blob, id);
    request.addEventListener('success', () => resolve());
    request.addEventListener('error', () => reject(request.error));
  });

export const getAudioFromDB = (id: string): Promise<Blob | undefined> =>
  new Promise((resolve, reject) => {
    const request = getDB()
      .transaction([STORE_NAME], 'readonly')
      .objectStore(STORE_NAME)
      .get(id);
    request.addEventListener('success', () => resolve(request.result as Blob | undefined));
    request.addEventListener('error', () => reject(request.error));
  });

export const deleteAudioFromDB = (id: string): Promise<void> =>
  new Promise((resolve, reject) => {
    const request = getDB()
      .transaction([STORE_NAME], 'readwrite')
      .objectStore(STORE_NAME)
      .delete(id);
    request.addEventListener('success', () => resolve());
    request.addEventListener('error', () => reject(request.error));
  });

export const clearAudioDB = (): Promise<void> =>
  new Promise((resolve, reject) => {
    const request = getDB()
      .transaction([STORE_NAME], 'readwrite')
      .objectStore(STORE_NAME)
      .clear();
    request.addEventListener('success', () => resolve());
    request.addEventListener('error', () => reject(request.error));
  });
