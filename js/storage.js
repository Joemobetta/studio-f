/* Studio F: local storage only. Saved songs go to IndexedDB, with a localStorage fallback.
   The current working song is autosaved to localStorage so nothing is lost on close. */

const DB_NAME = 'studio-f';
const STORE = 'songs';
const DB_VERSION = 1;
const LS_SONGS = 'studio-f:songs';
const LS_SESSION = 'studio-f:session';

/* ---------- IndexedDB ---------- */

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    let request;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (error) {
      reject(error);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'name' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open IndexedDB'));
    request.onblocked = () => reject(new Error('IndexedDB is blocked'));
  });
}

function idbRequest(mode, action) {
  let openConnection = null;
  return openDb().then((db) => {
    openConnection = db;
    return new Promise((resolve, reject) => {
      let tx;
      try {
        tx = db.transaction(STORE, mode);
      } catch (error) {
        reject(error);
        return;
      }
      const store = tx.objectStore(STORE);
      let request;
      try {
        request = action(store);
      } catch (error) {
        reject(error);
        return;
      }
      tx.oncomplete = () => resolve(request ? request.result : undefined);
      tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    });
  }).finally(() => {
    // Close the connection so a later version upgrade is never blocked.
    if (openConnection) openConnection.close();
  });
}

/* ---------- localStorage fallback ---------- */

function readLocalSongs() {
  try {
    const raw = localStorage.getItem(LS_SONGS);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (error) {
    return [];
  }
}

function writeLocalSongs(list) {
  try {
    localStorage.setItem(LS_SONGS, JSON.stringify(list));
  } catch (error) {
    // Storage full or blocked: the caller still reports success from the in-memory view.
  }
}

/* ---------- Saved songs API ---------- */

export async function saveSong(record) {
  // record: { name, savedAt, song }
  try {
    await idbRequest('readwrite', (store) => store.put(record));
  } catch (error) {
    const list = readLocalSongs().filter((item) => item.name !== record.name);
    list.push(record);
    writeLocalSongs(list);
  }
  return record;
}

export async function listSongs() {
  let list = null;
  try {
    const result = await idbRequest('readonly', (store) => store.getAll());
    if (Array.isArray(result)) list = result;
  } catch (error) {
    list = null;
  }
  if (!list) list = readLocalSongs();
  // Merge the fallback list in case IndexedDB was blocked once and localStorage was used.
  if (Array.isArray(list) && list.length === 0) {
    const fallback = readLocalSongs();
    if (fallback.length) list = fallback;
  }
  return list
    .filter((item) => item && typeof item.name === 'string' && item.song)
    .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
}

export async function deleteSong(name) {
  try {
    await idbRequest('readwrite', (store) => store.delete(name));
  } catch (error) {
    // Ignore and still clean the fallback.
  }
  writeLocalSongs(readLocalSongs().filter((item) => item.name !== name));
}

/* ---------- Session autosave ---------- */

export function saveSession(session) {
  try {
    localStorage.setItem(LS_SESSION, JSON.stringify(session));
  } catch (error) {
    // Storage full or blocked: skip autosave.
  }
}

export function loadSession() {
  try {
    const raw = localStorage.getItem(LS_SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (error) {
    return null;
  }
}
