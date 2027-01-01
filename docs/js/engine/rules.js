// חוקים שנלמדים מהמשתמש בצ'אט: "X לא עם Y", "X רק עם Y", "אני מעדיף X עם Y". פענוח מקומי, לא מודל AI
import { slotOfItem, patternOf, SLOTS, CATEGORIES, COLORS, PATTERNS } from '../constants.js';
import { NOUNS, colorsIn, clean, re } from './chat.js';

const plain = (text) => clean(text).replace(/["'׳״]/g, '').trim();
const REMARK = /(?<![א-ת])(עם|בלי)(?![א-ת])|(?<![א-ת])(חוק|תלמדי|תזכרי|אסור|אף פעם|בחיים|תמיד)(?![א-ת])/;
const NEGATIVE = /(?<![א-ת])ו?(לא|אסור|אל|בלי|בחיים|אף)(?![א-ת])/;
const POSITIVE = /(?<![א-ת])(מעדיף|אוהב|מתאים|מתאימה|הולך|הולכת|יפה|טוב)(?![א-ת])/;
// בקשה ("בא לי...", "תתאימי לי...") אינה חוק, גם אם יש בה "עם"
const REQUEST = /(?<![א-ת])(בא לי|באלי|תציעי|תתאימי|תביאי|היום)(?![א-ת])/;
const GENERIC = new Set(['חולצה', 'חולצת', 'חולצות', 'מכנס', 'מכנסי', 'מכנסיים', 'נעל', 'נעליים', 'קצר', 'קצרה', 'ארוך', 'ארוכה', 'עליונה', 'שכבה']);

export const isRemark = (message) => {
  const text = clean(message);
  return REMARK.test(text) && (!REQUEST.test(text) || /(?<![א-ת])אל (תציעי|תתאימי|תביאי)/.test(text));
};

// צד אחד של משפט -> תיאור של קבוצת פריטים
function selector(side, items) {
  const text = plain(side);
  const words = text.split(' ').flatMap((w) => [w, w.replace(/^[והבלמשכ]{1,2}(?=.{3})/, '')]);
  const sel = {};
  const noun = NOUNS.find(([, stems]) => re(plain(stems.replace(/\|/g, '§')).replace(/§/g, '|')).test(text));
  if (noun) {
    sel.slot = noun[0];
    if (noun[2]) sel.kind = plain(noun[2].replace(/\|/g, '§')).replace(/§/g, '|');
  }
  // מילה מתוך שם של פריט או של קטגוריה אישית: "דגמח", "פולו", "טראוויס"
  const name = words.find((w) => w.length >= 3 && !GENERIC.has(w) && !colorsIn(w).length
    && items.some((i) => plain(`${i.name} ${i.customCategory ?? ''}`).split(' ').includes(w)));
  // אם המילה היא פשוט סוג הבגד ("גקט", "כובע", "מגפיים"), הסוג מספיק ולא מחפשים אותה בשם
  const isNoun = name && noun && re(plain(noun[1].replace(/\|/g, '§')).replace(/§/g, '|')).test(name);
  if (name && !isNoun) { sel.name = name; delete sel.kind; }
  const colors = colorsIn(clean(side));
  if (colors.length) sel.colors = colors;
  if (/קצר/.test(text) && sel.slot === 'bottom') sel.category = 'bottom_short';
  if (/ארוכ|ארוך/.test(text) && sel.slot === 'bottom') sel.category = 'bottom';
  if (/ארוכ|ארוך/.test(text) && sel.slot === 'top') sel.category = 'top_long';
  if (/קצר/.test(text) && sel.slot === 'top') sel.category = 'top_short';
  if (/פסים/.test(text)) sel.pattern = 'stripes';
  if (/משבצ/.test(text)) sel.pattern = 'checks';
  if (!Object.keys(sel).length) return null;
  return sel;
}

export function matches(item, sel) {
  const slot = slotOfItem(item);
  const words = plain(`${item.name} ${item.customCategory ?? ''}`);
  // שם מזהה את הפריט בעצמו. בלי שם, לפי המשבצת (חולצה כוללת גם את השכבה התחתונה)
  if (sel.name) { if (!words.split(' ').includes(sel.name)) return false; } else if (sel.slot && slot !== sel.slot) return false;
  if (sel.kind && !new RegExp(sel.kind).test(words)) return false;
  if (sel.colors && !sel.colors.includes(item.primaryColor)) return false;
  if (sel.category && item.category !== sel.category) return false;
  if (sel.pattern && patternOf(item) !== sel.pattern) return false;
  return true;
}

/** משפט -> חוק, או null אם לא הובן */
export function readRule(message, items) {
  const text = clean(message);
  const only = text.split(/(?<![א-ת])רק עם(?![א-ת])/);
  const parts = only.length === 2 ? only : text.split(/(?<![א-ת])(?:עם|בלי)(?![א-ת])/);
  if (parts.length !== 2) return null;
  const type = only.length === 2 ? 'only' : NEGATIVE.test(text) ? 'never' : POSITIVE.test(text) ? 'prefer' : null;
  const [a, b] = parts.map((side) => selector(side, items));
  return type && a && b ? { type, a, b, text: message.trim().slice(0, 200) } : null;
}

/** "X בולט" או "X לא בולט" -> הפריטים שהתכוונו אליהם. null אם זה לא משפט כזה */
export function readBold(message, items) {
  const text = clean(message);
  const word = /(?<![א-ת])(?:ה|מאוד )?בולט(?:ת|ים|ות)?(?![א-ת])/;
  if (!word.test(text) || /(?<![א-ת])(עם|בא לי|באלי)(?![א-ת])/.test(text)) return null;
  const value = !/(?<![א-ת])לא (?:כל כך )?בולט/.test(text);
  const sel = selector(text.split(word)[0].replace(/(?<![א-ת])(לא|כל כך|הוא|היא|פריט|מאוד|גם|ש|את|די)(?![א-ת])/g, ' '), items);
  const found = sel ? items.filter((i) => matches(i, sel)) : [];
  // תיאור רחב מדי ("חולצה בולטת") לא מסמן חצי ארון
  return found.length && found.length <= 5 ? { value, items: found } : null;
}

const pairs = (look, rule) => {
  const worn = Object.values(look).filter(Boolean);
  return { first: worn.filter((i) => matches(i, rule.a)), worn };
};
export const breaksRules = (look, rules = []) => rules.some((rule) => {
  if (rule.type === 'prefer') return false;
  const { first, worn } = pairs(look, rule);
  if (!first.length) return false;
  const together = (x) => first.some((f) => f !== x);
  if (rule.type === 'never') return worn.some((x) => matches(x, rule.b) && together(x));
  return !worn.some((x) => matches(x, rule.b));
});
export const rulesBonus = (look, rules = []) => rules.filter((r) => {
  if (r.type !== 'prefer') return false;
  const { first, worn } = pairs(look, r);
  return worn.some((x) => matches(x, r.b) && first.some((f) => f !== x));
}).length * 6;

// תיאור אחיד של צד בחוק, לפי מה שהובן ממנו
const KINDS = [['מגפ', 'מגפיים'], ['מוקסינ', 'מוקסינים'], ['סניקרס', 'סניקרס'], ['דגמח', 'דגמח'], ['פולו', 'פולו'], ['ג.ינס', 'ג׳ינס']];
const name = (sel) => {
  const kind = sel.kind && KINDS.find(([k]) => sel.kind.includes(k))?.[1];
  const base = sel.name ?? kind ?? (sel.category ? CATEGORIES[sel.category] : SLOTS[sel.slot]) ?? 'פריט';
  const extra = [...(sel.colors ?? []).map((c) => COLORS[c].he), sel.pattern && PATTERNS[sel.pattern]].filter((x) => x && x !== base);
  return extra.length ? `${base} (${extra.join(', ')})` : base;
};
export const describe = (rule) => (rule.type === 'only' ? `${name(rule.a)}: רק עם ${name(rule.b)}`
  : rule.type === 'never' ? `${name(rule.a)}: לא עם ${name(rule.b)}` : `עדיפות: ${name(rule.a)} עם ${name(rule.b)}`);
