import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recommend, alternatives, explain } from '../docs/js/engine/recommend.js';
import { hatScore } from '../docs/js/engine/scoring.js';
import { parseBrief } from '../docs/js/engine/brief.js';

const items = JSON.parse(readFileSync(new URL('../docs/seed.json', import.meta.url)));
const byId = (id) => items.find((i) => i.id === id);
const run = (request, extra = {}) => recommend({ items, request, ...extra });

test('הבריף מהדוגמה מפוענח נכון', () => {
  const b = parseBrief({ text: 'מסיבת יום הולדת, יושבים במרפסת, קריר בחוץ' });
  assert.equal(b.formality, 3);
  assert.equal(b.temperature, 17);
  assert.ok(b.outdoor && b.sitting && b.felt < 17);
});

test('מילים דומות לא נתפסות בטעות', () => {
  assert.equal(parseBrief({ text: 'ביקור בבוקר אצל חמישה' }).temperatureSource, 'ברירת מחדל');
  assert.equal(parseBrief({ text: 'לא קר היום' }).temperatureSource, 'ברירת מחדל');
});

for (const text of ['מסיבה במרפסת, קריר', 'יום חם בפארק', 'פגישה עם לקוח, קר וגשום', 'חתונה בערב', '']) {
  test(`הרבה לוקים תקינים: "${text}"`, () => {
    const { looks } = run({ text });
    assert.ok(looks.length > 5 && looks.length <= 40, `${looks.length}`);
    assert.equal(new Set(looks.map((l) => l.id)).size, looks.length);
    for (const look of looks) {
      for (const id of look.items) assert.equal(byId(id)?.status, 'available');
      for (const slot of ['top', 'bottom', 'shoes']) assert.ok(look.slots[slot]);
      for (const key of ['colors', 'fit', 'weather']) assert.ok(look.explanation[key]);
    }
  });
}

test('בקור יש שכבה עליונה, בחום אין', () => {
  // פולו הוא החריג: אף פעם בלי שכבה עליונה
  assert.ok(run({ text: '', temperature: 8 }).looks.every((l) => (l.slots.top.includes('polo') ? !l.slots.outerwear : l.slots.outerwear)));
  assert.ok(run({ text: '', temperature: 31 }).looks.every((l) => !l.slots.outerwear && !l.slots.scarf));
});

test('בלי לוק בצבע אחד', () => {
  for (const text of ['מסיבה', 'עבודה', 'דייט בערב', '']) {
    for (const look of run({ text }).looks) {
      const colors = ['top', 'bottom', 'shoes'].map((s) => byId(look.slots[s]).primaryColor);
      assert.ok(new Set(colors).size > 1, `${text}: ${colors}`);
    }
  }
});

test('אין צעיף בקריר עדין', () => {
  assert.ok(run({ text: 'מסיבה במרפסת, קריר' }).looks.every((l) => !l.slots.scarf));
});

test('צבע שביקשו להשמיט לא מופיע', () => {
  const { looks } = run({ text: 'מסיבה, בלי שחור' });
  assert.ok(looks.every((l) => l.items.every((id) => byId(id).primaryColor !== 'black')));
});

test('לוק שנדחה לא חוזר', () => {
  const first = run({ text: 'דייט' }).looks[0];
  const core = first.items.filter((id) => byId(id).category !== 'accessory');
  assert.ok(run({ text: 'דייט' }, { rejected: [core] }).looks.every((l) => l.id !== first.id));
});

test('ארון בלי נעליים מחזיר אזהרה', () => {
  const result = recommend({ items: items.filter((i) => i.category !== 'shoes'), request: {} });
  assert.equal(result.looks.length, 0);
  assert.match(result.warnings[0], /נעליים/);
});

test('חלופות מאותה משבצת בלבד', () => {
  const look = run({ text: 'עבודה' }).looks[0];
  const list = alternatives({ items, request: { text: 'עבודה' }, itemIds: look.items, slot: 'shoes' });
  assert.ok(list.length && list.every((id) => byId(id).category === 'shoes' && id !== look.slots.shoes));
});

test('חלק עליון אף פעם לא בצבע של המכנסיים', () => {
  const clash = (look, slots) => slots.some((s) => look.slots[s] && byId(look.slots[s]).primaryColor === byId(look.slots.bottom).primaryColor);
  for (const text of ['מסיבה', 'עבודה', 'קר וגשום', 'חתונה בערב', 'יום חם']) {
    for (const look of run({ text }).looks) assert.ok(!clash(look, ['top', 'outerwear']), `${text}: ${look.items}`);
  }
  // גם בהחלפת פריט: ליד ג'ינס כחול לא מוצע ז'קט ג'ינס
  const itemIds = ['demo-tee-white', 'demo-jeans-blue', 'demo-sneaker-white'];
  assert.ok(!alternatives({ items, itemIds, slot: 'outerwear' }).includes('demo-jacket-denim'));
});

test('בחורף: ארוכה דקה מתחת לקצרה, ובחום לא', () => {
  const thin = { ...byId('demo-shirt-blue'), id: 'thin', name: 'ארוכה דקה', primaryColor: 'black', fitOnBody: 'slim', formality: 2 };
  const all = [...items, thin];
  const winter = recommend({ items: all, request: { text: 'יציאה עם חברים בחורף' } }).looks;
  const layered = winter.filter((l) => l.slots.under);
  assert.ok(layered.length);
  for (const look of layered) {
    assert.equal(all.find((i) => i.id === look.slots.top).category, 'top_short');
    assert.equal(look.slots.under, 'thin');
  }
  assert.ok(recommend({ items: all, request: { text: 'יום חם' } }).looks.every((l) => !l.slots.under));
  // שכבה תחתונה שחורה מותרת גם עם מכנסיים שחורים
  const blackPants = alternatives({ items: all, request: { text: 'בחורף' }, itemIds: ['demo-tee-white', 'demo-jeans-black', 'demo-sneaker-white'], slot: 'under' });
  assert.ok(blackPants.includes('thin'));
  // הסבר מחדש שומר על שתי החולצות
  const again = explain({ items: all, request: { text: 'בחורף' }, itemIds: layered[0].items });
  assert.deepEqual(again.slots.under, 'thin');
  assert.equal(again.slots.top, layered[0].slots.top);
});

test('כובע מוצע בכל בריף, בנוסף לחגורה', () => {
  const hat = { ...byId('demo-belt-brown'), id: 'hat', name: 'כובע טיקי', customCategory: 'כובע', primaryColor: 'burgundy' };
  const all = [...items, hat];
  for (const text of ['יום חם בפארק', 'בחורף', 'חתונה', 'ספורט']) {
    const { looks } = recommend({ items: all, request: { text } });
    // כובע מופיע בחלק מהלוקים, לא בכולם
    const count = looks.filter((l) => l.slots.hat === 'hat').length;
    assert.ok(count > 0 && count < looks.length, `${text}: ${count}/${looks.length}`);
    for (const look of looks) assert.ok(look.slots.accessory !== 'hat');
    const withHat = looks.find((l) => l.slots.hat);
    assert.equal(explain({ items: all, request: { text }, itemIds: withHat.items }).slots.hat, 'hat');
  }
});

test('העדפה: מכנס קצר עם עליון ארוך, ואפשר לכבות', () => {
  const itemIds = ['demo-sweat-gray', 'demo-shorts-navy', 'demo-sneaker-white'];
  const score = (profile) => explain({ items, profile, request: { text: 'חברים' }, itemIds }).score;
  assert.equal(score({}) - score({ preferShortsLong: false }), 7);
});

test('טרנינג אף פעם לא עם מגפיים, מוקסינים או חגורה', () => {
  const jog = { ...byId('demo-jeans-black'), id: 'jog', name: 'טרנינג שחור', formality: 2 };
  const boots = { ...byId('demo-boots-brown'), id: 'boots', name: 'מגפיים', primaryColor: 'black', formality: 3 };
  const all = [...items.filter((i) => i.category !== 'bottom'), jog, boots];
  for (const text of ['חברים', 'דייט', 'חתונה', 'בחורף']) {
    for (const look of recommend({ items: all, request: { text } }).looks) {
      assert.ok(!['boots', 'demo-boots-brown', 'demo-loafer-black'].includes(look.slots.shoes) || look.slots.bottom !== 'jog', `${text}: ${look.items}`);
      if (look.slots.bottom === 'jog') assert.equal(look.slots.accessory, null);
    }
  }
  const shoes = alternatives({ items: all, itemIds: ['demo-tee-white', 'jog', 'demo-sneaker-white'], slot: 'shoes' });
  assert.ok(!shoes.includes('boots'));
});

test('מגפיים שחורים רק עם דגמח', () => {
  const boots = { ...byId('demo-boots-brown'), id: 'boots', name: 'מגפיים', primaryColor: 'charcoal', formality: 3 };
  const cargo = { ...byId('demo-cargo-olive'), id: 'cargo', name: 'דגמ״ח' };
  const all = [...items, boots, cargo];
  for (const text of ['חברים', 'דייט', 'בחורף']) {
    for (const look of recommend({ items: all, request: { text } }).looks) {
      if (look.slots.shoes === 'boots') assert.ok(['cargo', 'demo-cargo-olive'].includes(look.slots.bottom), `${text}: ${look.slots.bottom}`);
    }
  }
  assert.ok(!alternatives({ items: all, itemIds: ['demo-tee-white', 'demo-jeans-blue', 'demo-sneaker-white'], slot: 'shoes' }).includes('boots'));
  assert.ok(alternatives({ items: all, itemIds: ['demo-tee-white', 'cargo', 'demo-sneaker-white'], slot: 'shoes' }).includes('boots'));
});

test('פסים: מותר עם מכנסיים שחורים, ולא עם עוד דוגמה', async () => {
  const striped = { ...byId('demo-tee-black'), id: 'striped', name: 'פסים' };
  const printed = { ...byId('demo-cargo-olive'), id: 'printed', pattern: 'print' };
  const all = [...items, striped, printed];
  const ids = alternatives({ items: all, itemIds: ['demo-tee-white', 'demo-jeans-black', 'demo-sneaker-white'], slot: 'top' });
  assert.ok(ids.includes('striped') && !ids.includes('demo-tee-black'));
  assert.ok(!alternatives({ items: all, itemIds: ['striped', 'demo-jeans-blue', 'demo-sneaker-white'], slot: 'bottom' }).includes('printed'));
});

test('פולו בלי ג׳קט ובלי מעיל, גם בקור, ועם ארוכה דקה מתחת', () => {
  const polo = { ...byId('demo-polo-navy'), id: 'polo', name: 'פולו', formality: 2 };
  const thin = { ...byId('demo-shirt-blue'), id: 'thin', name: 'ארוכה דקה', fitOnBody: 'slim', formality: 2, primaryColor: 'black' };
  const all = [...items.filter((i) => i.category !== 'top_short'), polo, thin];
  for (const text of ['בחורף', 'חברים']) {
    const looks = recommend({ items: all, request: { text } }).looks.filter((l) => l.slots.top === 'polo');
    assert.ok(looks.length, text);
    assert.ok(looks.every((l) => !l.slots.outerwear));
    if (text === 'בחורף') assert.ok(looks.some((l) => l.slots.under === 'thin'));
  }
  assert.deepEqual(alternatives({ items: all, itemIds: ['polo', 'demo-jeans-blue', 'demo-sneaker-white'], slot: 'outerwear' }), []);
});

test('טמפרטורה ושעה אוטומטיות, ומה שנאמר בבריף קודם להן', () => {
  const auto = { temperature: 11, time: '21:00', rain: true };
  const now = parseBrief({ text: 'חברים', auto });
  assert.deepEqual([now.temperature, now.evening, now.rain, now.temperatureSource], [11, true, true, 'עכשיו אצלך']);
  assert.equal(parseBrief({ text: 'יום חם', auto }).temperature, 28);
  assert.equal(parseBrief({ text: 'חברים', temperature: 25, auto }).temperature, 25);
  const tomorrow = parseBrief({ text: 'מחר בבוקר', auto });
  assert.deepEqual([tomorrow.temperature, tomorrow.evening, tomorrow.rain], [22, false, false]);
});

test('סריג בלי "דקה" בשם אף פעם לא מתחת לחולצה קצרה', () => {
  const knit = { ...byId('demo-shirt-blue'), id: 'knit', name: 'נאוטיקה', fabricWeight: 'light', fitOnBody: 'regular', formality: 2 };
  const all = [...items, knit];
  for (const text of ['בחורף', 'חברים בערב קריר']) {
    assert.ok(recommend({ items: all, request: { text } }).looks.every((l) => l.slots.under !== 'knit'));
  }
  assert.ok(!alternatives({ items: all, request: { text: 'בחורף' }, itemIds: ['demo-tee-white', 'demo-jeans-blue', 'demo-sneaker-white'], slot: 'under' }).includes('knit'));
});

test('בפגישה עם לקוח אין בגדי ספורט ואין מכנס קצר', () => {
  const ball = { ...byId('demo-shorts-navy'), id: 'ball', name: 'מכנס כדורסל', formality: 2 };
  const jog = { ...byId('demo-jeans-black'), id: 'jog', name: 'טרנינג שחור' };
  const all = [...items, ball, jog];
  for (const text of ['פגישה עם לקוח', 'כנס', 'ראיון', 'חתונה']) {
    const used = new Set(recommend({ items: all, request: { text } }).looks.flatMap((l) => l.items));
    for (const id of ['ball', 'jog', 'demo-shorts-navy', 'demo-sweat-gray']) assert.ok(!used.has(id), `${text}: ${id}`);
  }
  assert.ok(!alternatives({ items: all, request: { text: 'כנס' }, itemIds: ['demo-tee-white', 'demo-jeans-blue', 'demo-sneaker-white'], slot: 'bottom' }).includes('ball'));
  // בבקשה מפורשת, ובאירוע ספורטיבי, הם עדיין זמינים
  assert.ok(recommend({ items: all, request: { text: 'כנס', only: { bottom: ['ball'] } } }).looks.every((l) => l.slots.bottom === 'ball'));
  assert.ok(recommend({ items: all, request: { text: 'ספורט' } }).looks.some((l) => ['ball', 'jog', 'demo-shorts-navy'].includes(l.slots.bottom)));
});

test('ב-15 מעלות אין מכנס קצר, ובחום יש', () => {
  const shorts = (request) => recommend({ items, request }).looks.some((l) => byId(l.slots.bottom).category === 'bottom_short');
  const balcony = 'ערב רגוע אצל חבר במרפסת';
  assert.ok(!shorts({ text: balcony, auto: { temperature: 15, time: '20:00' } }));
  assert.ok(shorts({ text: balcony, auto: { temperature: 26, time: '20:00' } }));
  assert.ok(recommend({ items, request: { text: balcony, temperature: 15, only: { bottom: ['demo-shorts-navy'] } } }).looks.length);
});
