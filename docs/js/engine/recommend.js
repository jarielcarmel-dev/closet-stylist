// מנוע ההמלצות: בונה צירופים מפריטים זמינים בלבד, מנקד ובוחר לוקים מגוונים
import { slotOfItem, canBeUnder, isPolo } from '../constants.js';
import { parseBrief } from './brief.js';
import { breaksRules, rulesBonus } from './rules.js';
import { scoreLook, itemsOf, sameColorAsBottom, hatScore, clashesWithSport, colorsWork, bootsWithoutCargo, tooBold, poloWithOuter, wrongForOccasion } from './scoring.js';

const PER_SLOT = 10; // תקרה לכל משבצת, כדי שגם ארון גדול יחושב מהר
export const MAX_LOOKS = 40;

export const comboKey = (ids) => [...ids].sort().join('+');

export function usableItems(items, brief, excludeIds = []) {
  return items.filter((i) =>
    i.status === 'available' && !excludeIds.includes(i.id) && !brief.excludedColors.includes(i.primaryColor));
}

function bySlot(items, brief) {
  const slots = { hat: [], top: [], bottom: [], shoes: [], outerwear: [], scarf: [], accessory: [] };
  for (const item of items) slots[slotOfItem(item)]?.push(item);
  slots.under = brief.felt < 20 ? items.filter(canBeUnder) : [];
  const rank = (i) => Math.abs(i.formality - brief.formality) + Math.min(i.wearCount, 20) / 40;
  for (const key of Object.keys(slots)) slots[key].sort((a, b) => rank(a) - rank(b));
  // חוקי סף לפי מזג אוויר
  if (brief.felt >= 24) {
    slots.outerwear = slots.outerwear.filter((i) => i.fabricWeight === 'light');
    slots.scarf = [];
    slots.top = preferred(slots.top, (i) => i.fabricWeight !== 'heavy');
  }
  if (brief.felt >= 14) slots.scarf = []; // צעיף רק כשבאמת קר
  return slots;
}
const preferred = (list, test) => (list.some(test) ? list.filter(test) : list);

function* combos(slots, brief, only) {
  const top = (list) => list.slice(0, PER_SLOT);
  // בקור חובה שכבה עליונה (אם יש), בחום היא לא חובה
  const forced = (slot) => only[slot]?.length && slots[slot].length;
  const outers = forced('outerwear') || (brief.felt < 16 && slots.outerwear.length) ? top(slots.outerwear)
    : brief.felt >= 26 ? [null] : [null, ...top(slots.outerwear)];
  const scarves = forced('scarf') ? top(slots.scarf) : [null, ...top(slots.scarf).slice(0, 3)];
  for (const t of top(slots.top))
    for (const under of t.category === 'top_short' ? [null, ...top(slots.under).slice(0, 3)] : [null])
      for (const bottom of top(slots.bottom))
        for (const shoes of top(slots.shoes))
          for (const outerwear of isPolo(t) && !forced('outerwear') ? [null] : outers)
            for (const scarf of scarves) yield { top: t, under, bottom, shoes, outerwear, scarf, accessory: null };
}

function addAccessory(look, accessories, brief, profile, now) {
  let best = { look, ...scoreLook(look, brief, profile, now) };
  if (brief.formality < 2.5) return best;
  for (const accessory of accessories) {
    const next = { ...look, accessory };
    if (clashesWithSport(next)) continue;
    const result = scoreLook(next, brief, profile, now);
    if (result.score > best.score) best = { look: next, ...result };
  }
  return best;
}

// כובע הוא תוספת ולא חובה: הלוק הראשון שהוא מתאים לו, ואז כל שני. אם ביקשו אותו, תמיד
function withHat(look, hats, used, forced, turn) {
  const ranked = hats.map((hat) => ({ hat, score: hatScore(hat, look), times: used.get(hat.id) ?? 0 }))
    .filter((h) => forced || (h.score > 0 && !tooBold({ ...look, hat: h.hat })))
    .sort((a, b) => b.score - a.score || a.times - b.times);
  if (!ranked.length) return look;
  if (!forced && (turn.count += 1) % 2 === 0) return look;
  used.set(ranked[0].hat.id, ranked[0].times + 1);
  return { ...look, hat: ranked[0].hat };
}

export function toResult({ look, score, explanation }) {
  const items = itemsOf(look).map((i) => i.id);
  return {
    id: comboKey(items),
    items,
    slots: Object.fromEntries(Object.entries(look).map(([slot, i]) => [slot, i?.id ?? null])),
    score: Math.round(score * 10) / 10,
    explanation,
  };
}

export function recommend({ items, profile = {}, request = {}, rejected = [], rules = [], count = MAX_LOOKS, now = Date.now() }) {
  const brief = parseBrief(request);
  const excluded = [...(request.adjustments?.excludeIds ?? []), ...(request.notIds ?? [])];
  // בקשה מפורשת בצ'אט (only) עדיין יכולה להביא פריט כזה
  const slots = bySlot(usableItems(items, brief, excluded).filter((i) => !wrongForOccasion(i, brief)), brief);
  // בקשה מפורשת מהצ'אט גוברת על חוקי מזג האוויר
  const only = request.only ?? {};
  for (const [slot, ids] of Object.entries(only)) {
    if (!slots[slot]) continue;
    slots[slot] = items.filter((i) => ids.includes(i.id) && i.status === 'available' && slotOfItem(i) === slot);
  }
  const missing = Object.entries({ top: 'חולצה', bottom: 'מכנסיים', shoes: 'נעליים' })
    .filter(([slot]) => !slots[slot].length).map(([, he]) => he);
  if (missing.length) return { brief, looks: [], warnings: [`אין בארון פריטים זמינים מסוג: ${missing.join(', ')}`] };

  const skip = new Set(rejected.map(comboKey));
  const candidates = [];
  for (const look of combos(slots, brief, only)) {
    if (sameColorAsBottom(look) || clashesWithSport(look) || bootsWithoutCargo(look) || tooBold(look) || poloWithOuter(look) || breaksRules(look, rules)) continue;
    if (skip.has(comboKey(itemsOf(look).filter((i) => i.category !== 'accessory').map((i) => i.id)))) continue;
    candidates.push({ look, score: scoreLook(look, brief, profile, now).score + rulesBonus(look, rules) });
  }
  candidates.sort((a, b) => b.score - a.score);

  // בחירה חמדנית עם קנס על חזרה על פריטים, כדי שההצעות יהיו שונות זו מזו
  // הנעליים והאקססוריז לא יוצרים לוק "חדש": מספיק ההרכב הטוב ביותר לכל צירוף בגדים.
  // כשגם החולצה וגם המכנסיים נעולים, ההצעות נבדלות גם בנעליים
  const pinned = only.top?.length === 1 && only.bottom?.length === 1;
  const keyOf = ({ top, under, bottom, outerwear, shoes }) =>
    [top.id, under?.id, bottom.id, outerwear?.id, pinned ? shoes.id : ''].join('|');
  const best = new Map();
  for (const c of candidates) if (!best.has(keyOf(c.look))) best.set(keyOf(c.look), c);
  const all = [...best.values()];
  // קודם כל מה שהצבעים שלו עובדים. אם אין לפחות 3 כאלה, משלימים מהשאר
  const good = all.filter((c) => colorsWork(c.look));
  const pool = (good.length >= 3 ? good : all).slice(0, 600);
  const picked = [];
  const used = {};
  const wanted = Math.min(MAX_LOOKS, Math.max(3, count));
  while (picked.length < wanted) {
    let best = null;
    let bestValue = -Infinity;
    for (const c of pool) {
      const { top, bottom, shoes, outerwear } = c.look;
      if (picked.includes(c)) continue;
      const penalty = 9 * (used[top.id] ?? 0) + 7 * (used[bottom.id] ?? 0) + 4 * (used[shoes.id] ?? 0)
        + 5 * (outerwear ? used[outerwear.id] ?? 0 : 0);
      if (c.score - penalty > bestValue) { best = c; bestValue = c.score - penalty; }
    }
    if (!best) break;
    picked.push(best);
    for (const item of itemsOf(best.look)) used[item.id] = (used[item.id] ?? 0) + 1;
  }

  const hatsWorn = new Map();
  const turn = { count: 0 };
  const looks = picked.map((p) => {
    let look = withHat(p.look, slots.hat, hatsWorn, Boolean(only.hat?.length), turn);
    if (only.accessory?.length && slots.accessory.length) look = { ...look, accessory: slots.accessory[0] };
    else look = addAccessory(look, slots.accessory, brief, profile, now).look;
    if (clashesWithSport(look)) look = { ...look, accessory: null };
    // תוספות שנבחרו אחרי הצירוף לא יכולות לשבור חוק
    for (const slot of ['accessory', 'hat']) if (look[slot] && breaksRules(look, rules)) look = { ...look, [slot]: null };
    return toResult({ look, ...scoreLook(look, brief, profile, now) });
  });
  const warnings = looks.length < 3 ? ['נמצאו פחות מ-3 שילובים. כדאי להוסיף פריטים.'] : [];
  return { brief, looks, warnings };
}

const lookFromIds = (items, ids) => {
  const look = { hat: null, top: null, under: null, bottom: null, shoes: null, outerwear: null, scarf: null, accessory: null };
  for (const item of ids.map((id) => items.find((i) => i.id === id)).filter(Boolean)) {
    const slot = slotOfItem(item);
    // שתי חולצות: הקצרה היא העליונה, והארוכה מתחתיה
    if (slot === 'top' && look.top) {
      const [upper, lower] = item.category === 'top_short' ? [item, look.top] : [look.top, item];
      Object.assign(look, { top: upper, under: lower });
    } else look[slot] = item;
  }
  return look;
};

// ניקוד והסבר מחדש ללוק קיים (למשל אחרי החלפת פריט)
export function explain({ items, profile = {}, request = {}, itemIds, now = Date.now() }) {
  const look = lookFromIds(items, itemIds);
  if (!look.top || !look.bottom || !look.shoes) return null;
  return toResult({ look, ...scoreLook(look, parseBrief(request), profile, now) });
}

// חלופות למשבצת אחת, מדורגות לפי התאמה לשאר הלוק
export function alternatives({ items, profile = {}, request = {}, itemIds, slot, rules = [], now = Date.now() }) {
  const brief = parseBrief(request);
  const look = lookFromIds(items, itemIds);
  if (!look.top || !look.bottom || !look.shoes) return [];
  return usableItems(items, brief).filter((i) => !wrongForOccasion(i, brief))
    .filter((i) => (slot === 'under' ? canBeUnder(i) && look.top.category === 'top_short' : slotOfItem(i) === slot)
      && (slot !== 'top' || !look.under || i.category === 'top_short')
      && i.id !== look[slot]?.id && i.id !== look.top.id && !sameColorAsBottom({ ...look, [slot]: i }) && !clashesWithSport({ ...look, [slot]: i }) && !bootsWithoutCargo({ ...look, [slot]: i }) && !tooBold({ ...look, [slot]: i }) && !poloWithOuter({ ...look, [slot]: i }) && !breaksRules({ ...look, [slot]: i }, rules))
    .map((item) => ({ id: item.id, score: scoreLook({ ...look, [slot]: item }, brief, profile, now).score }))
    .sort((a, b) => b.score - a.score)
    .map((a) => a.id);
}
