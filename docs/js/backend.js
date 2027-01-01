import { createApi } from './api-core.js';
import { createCloud } from './cloud.js';
import { db } from './db.js';
import { shrink } from './images.js';

export const cloud = createCloud({ storage: db, shrink });
export const syncStatus = { error: null, at: null, listener: null };

export async function syncNow() {
  syncStatus.busy = true;
  syncStatus.listener?.();
  try {
    const result = await cloud.sync();
    Object.assign(syncStatus, { error: null, at: result.signedIn ? new Date() : null });
    // הגיעו נתונים מהענן: מציירים מחדש את המסך, אם לא באמצע טופס
    if (result.changed && !document.querySelector('dialog[open]')) dispatchEvent(new Event('hashchange'));
  } catch (error) {
    syncStatus.error = navigator.onLine ? error.message : 'אין רשת. יסונכרן כשתחזור';
  }
  syncStatus.busy = false;
  syncStatus.listener?.();
}

let timer;
const storage = {
  get: db.get,
  async set(key, value) {
    await db.set(key, value);
    if (!cloud.keys.includes(key)) return;
    await cloud.markDirty();
    clearTimeout(timer);
    timer = setTimeout(syncNow, 2000);
  },
};
export const api = createApi({ storage, seedStorage: db, loadSeed: async () => (await fetch('seed.json')).json() });
