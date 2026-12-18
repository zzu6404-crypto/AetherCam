// Tiny local studio: IndexedDB for the character library and the gallery.
// Everything stays on the device. No account, no server, no network calls.
const DB_NAME = 'aethercam';
const DB_VERSION = 1;

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('characters')) db.createObjectStore('characters', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('gallery')) db.createObjectStore('gallery', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('scenes')) db.createObjectStore('scenes', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(store, mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    const out = fn(s);
    t.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('aborted'));
  });
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export async function listItems(store) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, 'readonly');
    const req = t.objectStore(store).getAll();
    req.onsuccess = () => resolve((req.result || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)));
    req.onerror = () => reject(req.error);
  });
}

export async function putItem(store, item) {
  await tx(store, 'readwrite', (s) => s.put(item));
  return item;
}

export async function deleteItem(store, id) {
  await tx(store, 'readwrite', (s) => s.delete(id));
}

export async function getItem(store, id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store, 'readonly').objectStore(store).get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// ---- character library ----
export async function saveCharacter(blob, name, height) {
  const item = { id: uid(), createdAt: Date.now(), name: name || 'My character', height: height || 1.7, image: blob };
  await putItem('characters', item);
  return item;
}
export const listCharacters = () => listItems('characters');
export const deleteCharacter = (id) => deleteItem('characters', id);

// ---- gallery ----
export async function saveTake(blob, meta) {
  const item = { id: uid(), createdAt: Date.now(), ...meta, blob };
  await putItem('gallery', item);
  return item;
}
export const listTakes = () => listItems('gallery');
export const deleteTake = (id) => deleteItem('gallery', id);

// ---- spaces (saved prompts / scenes) ----
export const listSpaces = () => listItems('scenes');
export const saveSpace = (item) => putItem('scenes', { id: uid(), createdAt: Date.now(), ...item });
export const deleteSpace = (id) => deleteItem('scenes', id);

// ---- photo helpers ----
export async function blobToImage(blob) {
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.decoding = 'async';
  await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('bad image')); img.src = url; });
  img._url = url;
  return img;
}

export async function fileToSquarePng(file, size = 512) {
  const img = await blobToImage(file);
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#0000';
  g.clearRect(0, 0, size, size);
  const s = Math.min(img.width, img.height);
  const sx = (img.width - s) / 2, sy = (img.height - s) / 2;
  g.drawImage(img, sx, sy, s, s, 0, 0, size, size);
  URL.revokeObjectURL(img._url);
  return new Promise((res) => c.toBlob((b) => res(b), 'image/png'));
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
