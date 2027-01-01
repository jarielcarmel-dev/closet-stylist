import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { intentOf, parseTrip, packTrip, shopping, verdict } from '../docs/js/engine/advisor.js';

const items = JSON.parse(readFileSync(new URL('../docs/seed.json', import.meta.url)));
const byId = (id) => items.find((i) => i.id === id);

test('בריף נסיעה מפוענח', () => {
  const t = parseTrip('אני נוסע ל-4 ימים עם תיק גב, צריך 5 לוקים, כנס אחד ושני ערבים, 10-16 מעלות');
  assert.deepEqual([t.days, t.count, t.bag, t.temperature], [4, 5, 'backpack', 13]);
  assert.deepEqual(t.events.slice(0, 3), ['כנס', 'ערב רגוע עם חברים', 'ערב רגוע עם חברים']);
  assert.equal(parseTrip('טס לשבוע עם מזוודה').days, 7);
});

test('תיק גב: מעט פריטים, וכל לוק מורכב ממה שנארז', () => {
  const r = packTrip({ items, message: 'נוסע ל-4 ימים עם תיק גב, 4 לוקים' });
  const packed = new Set(r.list.flatMap((g) => g.ids));
  assert.equal(r.plan.length, 4);
  assert.ok(r.plan.every((p) => p.ids.length && p.ids.every((id) => packed.has(id))));
  assert.ok(packed.size <= 10, `${packed.size}`);
  assert.equal(r.list.find((g) => g.slot === 'shoes').ids.length, 1);
  assert.ok(r.list.find((g) => g.slot === 'bottom').ids.length <= 2);
});

test('המלצות קנייה בצבעים שאין, ופסק דין לפריט מהחנות', () => {
  const s = shopping({ items, message: 'איזו חולצה כדאי לי לקנות?' });
  assert.equal(s.groups.length, 1);
  assert.ok(s.groups[0].options.length);
  for (const o of s.groups[0].options) assert.ok(/^#[0-9a-f]{6}$/.test(o.hex) && o.ids.length && o.ids.every(byId));
  const v = verdict({ id: 'new', name: 'x', category: 'bottom', primaryColor: 'black', fitOnBody: 'relaxed', fabricWeight: 'medium', formality: 2, status: 'available' }, items);
  assert.match(v.title, /כדאי|לוותר|לא לקנות|בסדר/);
  assert.equal(intentOf('בא לי מכנס כתום'), null);
  assert.equal(intentOf('מה חסר לי?'), 'shop');
});

test('מכנס כדורסל לא נחשב סיבה לקנות גוון', async () => {
  const { suggest } = await import('../docs/js/engine/advisor.js');
  const ball = { ...byId('demo-shorts-navy'), id: 'ball', name: 'מכנס כדורסל', primaryColor: 'purple', shadeHex: '#47336f' };
  for (const s of suggest('top', [...items, ball], [], 12)) assert.ok(!s.partners.includes('ball'), s.name);
});
