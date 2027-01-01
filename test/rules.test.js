import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createApi } from '../docs/js/api-core.js';

const seed = JSON.parse(readFileSync(new URL('../docs/seed.json', import.meta.url)));
const base = (id) => seed.find((i) => i.id === id);
const closet = [
  ...seed,
  { ...base('demo-boots-brown'), id: 'boots', name: 'מגפיים', primaryColor: 'black', formality: 3 },
  { ...base('demo-jeans-black'), id: 'jog', name: 'טרנינג שחור' },
  { ...base('demo-cargo-olive'), id: 'cargo', name: 'דגמח' },
];
const fresh = () => {
  const map = new Map();
  return createApi({ storage: { get: async (k) => structuredClone(map.get(k)), set: async (k, v) => { map.set(k, structuredClone(v)); } }, loadSeed: async () => structuredClone(closet) });
};
const byId = (id) => closet.find((i) => i.id === id);
const looks = async (api, text = 'חברים') => (await api('POST', 'recommend', { request: { text } })).looks;

test('"לא עם", "רק עם" ו"מעדיף" הופכים לחוקים, ואפשר לבטל', async () => {
  const api = fresh();
  const say = (message) => api('POST', 'chat', { message, request: {} });
  assert.match((await say('חולצה לבנה לא עם מכנסיים בז׳')).reply, /למדתי/);
  assert.match((await say('ג׳ינס רק עם סניקרס')).reply, /למדתי/);
  for (const text of ['חברים', 'עבודה', 'בחורף']) {
    for (const look of await looks(api, text)) {
      const top = byId(look.slots.top);
      const bottom = byId(look.slots.bottom);
      assert.ok(!(top.primaryColor === 'white' && bottom.primaryColor === 'beige'), look.id);
      if (bottom.name.includes('ג׳ינס')) assert.ok(byId(look.slots.shoes).name.includes('סניקרס'), look.id);
    }
  }
  const rules = await api('GET', 'rules');
  assert.equal(rules.length, 2);
  await api('DELETE', 'rules', { id: rules[0].id });
  assert.equal((await api('GET', 'rules')).length, 1);
});

test('משפט בניסוח חופשי, לפי שמות הפריטים', async () => {
  const api = fresh();
  assert.match((await api('POST', 'chat', { message: 'המגפיים השחורות בחיים לא יעבדו עם טרנינג', request: {} })).reply, /למדתי/);
  const shoes = await api('POST', 'alternatives', { request: {}, itemIds: ['demo-tee-white', 'jog', 'demo-sneaker-white'], slot: 'shoes' });
  assert.ok(!shoes.includes('boots'));
});

test('בקשה נשארת בקשה, והערה לא מובנת נשמרת', async () => {
  const api = fresh();
  const request = await api('POST', 'chat', { message: 'בא לי חולצה לבנה עם מכנס כתום', request: {} });
  assert.ok(request.only.bottom);
  const note = await api('POST', 'chat', { message: 'זה נראה לי קצת משעמם', request: {}, look: { top: 'demo-tee-white' } });
  assert.match(note.reply, /שמרתי/);
  assert.deepEqual((await api('GET', 'notes'))[0].look, ['טישרט לבנה בייסיק']);
  assert.equal((await api('GET', 'rules')).length, 0);
});

test('"בולט" מסמן פריט, ולא מוצעים שניים בולטים יחד', async () => {
  const api = fresh();
  await api('POST', 'items', { name: 'פסים', category: 'top_short', primaryColor: 'black', fabricWeight: 'light', fitOnBody: 'regular', formality: 2 });
  await api('POST', 'items', { name: 'מכנס כדורסל', category: 'bottom_short', primaryColor: 'purple', fabricWeight: 'medium', fitOnBody: 'regular', formality: 2 });
  const striped = (await api('GET', 'items')).find((i) => i.name === 'פסים').id;
  const ball = (await api('GET', 'items')).find((i) => i.name === 'מכנס כדורסל').id;
  const reply = await api('POST', 'chat', { message: 'המכנס כדורסל הוא גם בולט', request: {} });
  assert.match(reply.reply, /למדתי: מכנס כדורסל בולט/);
  const tops = await api('POST', 'alternatives', { request: {}, itemIds: ['demo-tee-white', ball, 'demo-sneaker-white'], slot: 'top' });
  assert.ok(tops.length && !tops.includes(striped));
  await api('POST', 'chat', { message: 'מכנס כדורסל לא בולט', request: {} });
  assert.ok((await api('POST', 'alternatives', { request: {}, itemIds: ['demo-tee-white', ball, 'demo-sneaker-white'], slot: 'top' })).includes(striped));
});
