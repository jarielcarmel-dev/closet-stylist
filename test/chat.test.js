import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readMessage } from '../docs/js/engine/chat.js';
import { recommend } from '../docs/js/engine/recommend.js';

const items = JSON.parse(readFileSync(new URL('../docs/seed.json', import.meta.url)));
const byId = (id) => items.find((i) => i.id === id);
const ask = (message, extra) => readMessage({ message, items, ...extra });

test('מכנס כתום: כל הלוקים סביבו', () => {
  const read = ask('באלי מכנס כתום, תתאימי לי חולצה');
  assert.deepEqual(read.only, { bottom: ['demo-chino-orange'] });
  const { looks } = recommend({ items, request: { text: 'מסיבה', only: read.only } });
  assert.ok(looks.length >= 3);
  assert.ok(looks.every((l) => l.slots.bottom === 'demo-chino-orange'));
  assert.ok(new Set(looks.map((l) => l.slots.top)).size > 1);
});

test('כמה פריטים בהודעה אחת, וצבע מורכב', () => {
  const { only } = ask('חולצה לבנה עם מכנסיים כחולים כהים');
  assert.ok(only.top.every((id) => byId(id).primaryColor === 'white'));
  assert.ok(only.bottom.every((id) => byId(id).primaryColor === 'navy'));
});

test('חולצה אחרת מוציאה את הנוכחית', () => {
  const read = ask('חולצה אחרת', { look: { top: 'demo-tee-white' } });
  assert.deepEqual(read.notIds, ['demo-tee-white']);
  assert.ok(read.changed);
});

test('פריט שאין, בלי צעיף, איפוס והודעה לא מובנת', () => {
  const none = ask('מכנס סגול');
  assert.equal(none.changed, false);
  assert.match(none.reply, /יש בצבעים/);
  assert.deepEqual(ask('בלי צעיף').only, { scarf: [] });
  assert.deepEqual(ask('נקי', { only: { bottom: ['x'] } }).only, {});
  assert.equal(ask('מה קורה').changed, false);
});

test('שני פריטים נעולים עדיין נותנים כמה הצעות', () => {
  const only = { top: ['demo-tee-white'], bottom: ['demo-chino-orange'] };
  assert.ok(recommend({ items, request: { only } }).looks.length >= 3);
});

test('מכנס קצר מצמצם למכנסיים קצרים', () => {
  assert.deepEqual(ask('בא לי מכנס קצר').only, { bottom: ['demo-shorts-navy'] });
  assert.ok(ask('מכנס ארוך כחול').only.bottom.every((id) => byId(id).category === 'bottom'));
});

test('חולצת פסים מוצאת פריט לפי הדוגמה', () => {
  const striped = { ...byId('demo-tee-black'), id: 'striped', name: 'פסים' };
  assert.deepEqual(readMessage({ message: 'בא לי חולצת פסים', items: [...items, striped] }).only, { top: ['striped'] });
});
