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
  await Promise.all([api('PUT', `items/${a.id}`, { status: 'laundry' }), api('PUT', `items/${b.id}`, { status: 'laundry' })]);
  const after = await api('GET', 'items');
  assert.ok([a.id, b.id].every((id) => after.find((i) => i.id === id).status === 'laundry'));
});
