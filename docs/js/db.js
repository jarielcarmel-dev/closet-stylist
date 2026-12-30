// אחסון ב-IndexedDB של הדפדפן: מפתח וערך
let opened;
const open = () => (opened ??= new Promise((resolve, reject) => {
  const request = indexedDB.open('closet-stylist', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('data');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(new Error('לא ניתן לשמור בדפדפן הזה (אולי מצב פרטי)'));
}));
const run = async (mode, action) => {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('data', mode);
    const request = action(tx.objectStore('data'));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(new Error('השמירה נכשלה. ייתכן שאין מספיק מקום'));
  });
};
export const db = {
  get: (key) => run('readonly', (s) => s.get(key)),
  set: (key, value) => run('readwrite', (s) => s.put(value, key)),
};
