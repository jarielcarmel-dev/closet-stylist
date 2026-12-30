import test from 'node:test';
import assert from 'node:assert/strict';
import { layersFor } from '../docs/js/on-me.js';
import { cleanItem } from '../docs/js/validate.js';

const worn = (category, extra) => ({ category, onBodyImageUrl: 'data:image/png;base64,AA==', ...extra });

test('ז\'קט ארוך מכסה יותר מחולצה, ופריט בלי צילום לא נכנס', () => {
  const layers = layersFor({ bottom: worn('bottom'), top: worn('top_long'), outerwear: worn('outerwear', { hemY: 0.7 }), shoes: { category: 'shoes' } });
  assert.deepEqual(layers.map((l) => [l.item.category, l.to]), [['bottom', 1], ['top_long', 0.52], ['outerwear', 0.7]]);
});

test('קו הסיום נשמר בגבולות', () => {
  const base = { name: 'x', category: 'outerwear', primaryColor: 'navy', fabricWeight: 'light', fitOnBody: 'regular', formality: 2 };
  assert.equal(cleanItem({ ...base, hemY: '0.7' }).hemY, 0.7);
  assert.equal(cleanItem({ ...base, hemY: 5 }).hemY, 0.95);
  assert.equal(cleanItem(base).hemY, null);
});
