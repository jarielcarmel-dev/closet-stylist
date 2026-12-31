import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createApi } from '../docs/js/api-core.js';

const seed = readFileSync(new URL('../docs/seed.json', import.meta.url), 'utf8');
const fresh = () => {
  const map = new Map();
  return createApi({
    storage: { get: async (k) => structuredClone(map.get(k)), set: async (k, v) => { map.set(k, structuredClone(v)); } },
    loadSeed: async () => JSON.parse(seed),
  });
};

test('המלצה, בחירה וגיבוי', async () => {
  const api = fresh();
  const { looks } = await api('POST', 'recommend', { request: { text: 'מסיבה' } });
  const before = await api('GET', 'items');
  const worn = await api('POST', 'wear', { itemIds: looks[0].items });
  assert.equal(worn.length, looks[0].items.length);
  assert.equal(worn[0].wearCount, before.find((i) => i.id === worn[0].id).wearCount + 1);
  assert.ok(worn.every((i) => i.lastWornAt));

  const other = fresh();
  await other('POST', 'backup', await api('GET', 'backup'));
  assert.deepEqual(await other('GET', 'items'), await api('GET', 'items'));
});

test('קובץ עם תמונה מקישור חיצוני נדחה ולא משנה כלום', async () => {
  const api = fresh();
  const items = await api('GET', 'items');
  await assert.rejects(api('POST', 'backup', { items: [{ ...items[0], name: 'חדש' }, { ...items[1], imageUrl: 'https://x.example/a.png' }] }));
  assert.deepEqual(await api('GET', 'items'), items);
});

test('שמירות מקבילות לא דורסות זו את זו', async () => {
  const api = fresh();
  const [a, b] = await api('GET', 'items');
  await Promise.all([api('PUT', `items/${a.id}`, { status: 'archived' }), api('PUT', `items/${b.id}`, { status: 'archived' })]);
  const after = await api('GET', 'items');
  assert.ok([a.id, b.id].every((id) => after.find((i) => i.id === id).status === 'archived'));
});

test('קטגוריה אישית: יצירה, שיוך, גיבוי והסרה', async () => {
  const api = fresh();
  await api('POST', 'categories', { name: 'כובע', base: 'accessory' });
  const item = await api('POST', 'items', { name: 'כובע שחור', category: 'accessory', customCategory: 'כובע', primaryColor: 'black', fabricWeight: 'light', fitOnBody: 'regular', formality: 2 });
  const chat = await api('POST', 'chat', { message: 'בא לי כובע', request: {} });
  assert.deepEqual(chat.only, { accessory: [item.id] });
  const other = fresh();
  await other('POST', 'backup', await api('GET', 'backup'));
  assert.deepEqual(await other('GET', 'categories'), [{ name: 'כובע', base: 'accessory' }]);
  await api('DELETE', 'categories', { name: 'כובע' });
  assert.equal((await api('GET', 'items')).find((i) => i.id === item.id).customCategory, null);
});

test('פריט ישן בסטטוס כביסה נחשב זמין', async () => {
  const items = JSON.parse(seed).map((i) => ({ ...i, status: 'laundry' }));
  const api = createApi({ storage: { get: async (k) => (k === 'closet' ? items : undefined), set: async () => {} }, loadSeed: async () => [] });
  assert.ok((await api('GET', 'items')).every((i) => i.status === 'available'));
  assert.ok((await api('POST', 'recommend', { request: {} })).looks.length >= 3);
});

test('שינוי סוג של קטגוריה מעביר גם את הפריטים, והסוג מנוחש מהשם', async () => {
  const api = fresh();
  await api('POST', 'categories', { name: 'ג׳קט', base: 'accessory' });
  const item = await api('POST', 'items', { name: 'קורדרוי', category: 'accessory', customCategory: 'ג׳קט', primaryColor: 'olive', fabricWeight: 'medium', fitOnBody: 'oversized', formality: 2 });
  await api('POST', 'categories', { name: 'ג׳קט', base: 'outerwear' });
  assert.equal((await api('GET', 'items')).find((i) => i.id === item.id).category, 'outerwear');
  assert.deepEqual(await api('GET', 'categories'), [{ name: 'ג׳קט', base: 'outerwear' }]);
  const { guessType } = await import('../docs/js/constants.js');
  assert.deepEqual(['ג׳קט', 'מכנס קצר', 'מכנס טרנינג', 'חולצה ארוכה דקה', 'כובע', 'משהו'].map(guessType), ['outerwear', 'bottom_short', 'bottom', 'top_long', 'accessory', '']);
});
