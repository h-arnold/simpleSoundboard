/**
IndexedDB access for audio blobs. Metadata lives in localStorage (see config.ts).
Call initDB() once at startup before using any of the other functions.
*/

const DB_NAME = 'SoundboardDB';
const DB_VERSION = 1;
const STORE_NAME = 'audioStore';

const state: { database: IDBDatabase | undefined } = { database: undefined };

const getDB = (): IDBDatabase => {
  if (state.database === undefined) {
    throw new Error('Database is not initialized');
  }
  return state.database;
};

export const initDB = (): Promise<void> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.addEventListener('upgradeneeded', () => {
      state.database = request.result;
      if (!state.database.objectStoreNames.contains(STORE_NAME)) {
        state.database.createObjectStore(STORE_NAME);
      }
    });

    request.addEventListener('success', () => {
      state.database = request.result;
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
    const request = getDB().transaction([STORE_NAME], 'readonly').objectStore(STORE_NAME).get(id);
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
    const request = getDB().transaction([STORE_NAME], 'readwrite').objectStore(STORE_NAME).clear();
    request.addEventListener('success', () => resolve());
    request.addEventListener('error', () => reject(request.error));
  });
