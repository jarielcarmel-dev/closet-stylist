import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeShade, nearestColor, shadeGap } from '../docs/js/engine/color.js';
import { sameColorAsBottom } from '../docs/js/engine/scoring.js';

// תמונה מדומה: רקע לבן עם צללה קלה, ובגד במרכז עם קפלים כהים יותר
function photo(garment, width = 100, height = 100) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const inside = x > 25 && x < 75 && y > 20 && y < 85;
      const fold = inside && x % 9 === 0 ? 0.8 : 1;
      const base = inside ? garment.map((v) => v * fold) : [250 - y / 10, 250 - y / 10, 250 - y / 10];
      data.set([...base, 255], (y * width + x) * 4);
    }
  }
  return { data, width, height };
}
const close = (hex, rgb) => [1, 3, 5].every((i, k) => Math.abs(parseInt(hex.slice(i, i + 2), 16) - rgb[k]) <= 4);

test('מזהה את הגוון של הבגד ולא של הרקע', () => {
  const darkOlive = [62, 68, 40];
  const shade = analyzeShade(photo(darkOlive));
  assert.ok(close(shade, darkOlive), shade);
  assert.equal(nearestColor(shade), 'olive');
  assert.ok(close(analyzeShade(photo([170, 200, 228])), [170, 200, 228]));
});

test('בגד לבן על רקע לבן לא נופל', () => {
  assert.equal(nearestColor(analyzeShade(photo([247, 246, 242]))), 'white');
});

test('זית כהה וזית בהיר שונים, וגוונים כמעט זהים נחשבים אותו צבע', () => {
  const item = (primaryColor, shadeHex) => ({ primaryColor, shadeHex });
  assert.ok(shadeGap(item('olive', '#3e4428'), item('olive', '#9a9c6e')) > 25);
  const bottom = item('navy', '#2b3a55');
  assert.ok(sameColorAsBottom({ top: item('denim', '#2f3f5c'), bottom }));
  assert.ok(!sameColorAsBottom({ top: item('denim', '#7d9bc4'), bottom }));
});

test('התאמות ממדריכי סטייל משפיעות על הניקוד', async () => {
  const { pairingScore } = await import('../docs/js/engine/pairings.js');
  const c = (primaryColor) => ({ primaryColor });
  assert.ok(pairingScore({ top: c('white'), bottom: c('navy') }).score > 0);
  assert.ok(pairingScore({ top: c('black'), bottom: c('navy') }).score < 0);
  assert.equal(pairingScore({ top: c('white'), bottom: c('orange') }).score, 0);
});

test('כל הצבעים בטבלת ההתאמות קיימים בפלטה', async () => {
  const { PAIRS } = await import('../docs/js/engine/pairings.js');
  const { COLORS } = await import('../docs/js/constants.js');
  for (const [bottom, rule] of Object.entries(PAIRS)) {
    for (const color of [bottom, ...rule.good, ...(rule.avoid ?? [])]) assert.ok(COLORS[color], color);
  }
});

test('מסכת הרקע מפרידה בין הבגד לרקע, והפריסה כוללת רק את מה שבלוק', async () => {
  const { backgroundMask } = await import('../docs/js/engine/color.js');
  const image = photo([62, 68, 40]);
  const mask = backgroundMask(image);
  assert.equal(mask[0], 1);
  assert.equal(mask[50 * 100 + 50], 0);
  const { layout } = await import('../docs/js/lookbook.js');
  assert.deepEqual(layout({ top: { category: 'top_short' }, bottom: { category: 'bottom' }, shoes: {}, outerwear: null }).map((p) => p.slot), ['top', 'bottom', 'shoes']);
});

test('שוליים מטושטשים של בגד בהיר לא מוחקים אותו', async () => {
  const { backgroundMask } = await import('../docs/js/engine/color.js');
  // מעבר הדרגתי בצעדים קטנים מלבן לשמנת, כמו אחרי דחיסה
  const width = 60;
  const data = new Uint8ClampedArray(width * width * 4);
  for (let y = 0; y < width; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const depth = Math.max(0, Math.min(1, (Math.min(x, y, width - 1 - x, width - 1 - y) - 8) / 10));
      data.set([250 - depth * 23, 250 - depth * 36, 249 - depth * 60, 255], (y * width + x) * 4);
    }
  }
  const mask = backgroundMask({ data, width, height: width });
  assert.equal(mask[30 * width + 30], 0);
  assert.equal(mask[0], 1);
});

test('הרמוניה: ניגוד ומשלימים טובים, זוויות ביניים חזקות לא', async () => {
  const { harmony, SHADES } = await import('../docs/js/engine/shades.js');
  const { shadeOf } = await import('../docs/js/engine/color.js');
  const s = (hex) => shadeOf({ primaryColor: 'black', shadeHex: hex });
  assert.ok(harmony(s('#1d1d1f'), s('#f1ede4')) >= 1.5);
  assert.ok(harmony(s('#2a4f9e'), s('#d99c7a')) >= 1.5);
  assert.ok(harmony(s('#a33a32'), s('#2f8a3a')) < 1.5);
  assert.equal(new Set(SHADES.map((x) => x.name)).size, SHADES.length);
});
