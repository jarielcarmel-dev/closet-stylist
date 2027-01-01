// הבנת בקשות כמו "בא לי מכנס כתום" או "חולצה אחרת". זיהוי מילים מקומי, לא מודל AI
import { COLORS, SLOTS, slotOf, slotOfItem, isHat, patternOf } from '../constants.js';

const PREFIX = '[והבלמשכ]{0,2}';
export const re = (stems) => new RegExp(`(?<![א-ת'])${PREFIX}(?:${stems})(?![א-ת'])`, 'g');

// מילה -> משבצת. kind מצמצם לפי שם הפריט
export const NOUNS = [
  ['bottom', 'מכנס|מכנסים|מכנסיים|מכנסי'],
  ['bottom', "ג'ינס", "ג'ינס"], ['bottom', 'ברמודה|שורטס|שורט'], ['bottom', 'דגמ"ח|דגמח', 'דגמ"ח'],
  ['top', 'חולצה|חולצת|חולצות'],
  ['top', 'טישרט|טי שירט', 'טישרט'], ['top', 'פולו', 'פולו'], ['top', 'סוודר|סריג', 'סוודר|סריג'], ['top', 'סווטשירט', 'סווטשירט'],
  ['shoes', 'נעל|נעליים|נעלים'], ['shoes', 'סניקרס|סניקרז', 'סניקרס'], ['shoes', 'מגפיים|מגפים|מגף', 'מגפ'], ['shoes', 'מוקסינים|מוקסין', 'מוקסינ'],
  ['outerwear', "ז'קט|ג'קט|שכבה"], ['outerwear', 'מעיל', 'מעיל'], ['outerwear', 'בלייזר', 'בלייזר'], ['outerwear', 'אוברשירט', 'אוברשירט'],
  ['scarf', 'צעיף'],
  ['accessory', 'חגורה|אקססורי'],
  ['hat', 'כובע|קסקט|ביני'],
];
const COLOR_WORDS = {
  white: 'לבן|לבנה|לבנים|לבנות', cream: 'שמנת', beige: "בז'|בז", camel: 'קאמל', brown: 'חום|חומה|חומים|חומות',
  gray: 'אפור|אפורה|אפורים|אפורות', charcoal: 'אפור כהה|פחם', black: 'שחור|שחורה|שחורים|שחורות',
  navy: 'כחול כהה|כחולה כהה|כחולים כהים|נייבי', denim: "ג'ינס כחול", olive: 'זית',
  lightblue: 'תכלת', blue: 'כחול|כחולה|כחולים|כחולות', green: 'ירוק|ירוקה|ירוקים|ירוקות',
  khaki: 'חאקי', sage: 'מרווה|ירוק מרווה', teal: 'טורקיז|טורקיז כהה|פטרול', lilac: 'לילך|סגלגל',
  burgundy: 'בורדו', red: 'אדום|אדומה|אדומים|אדומות', rust: 'חמרה', orange: 'כתום|כתומה|כתומים|כתומות',
  mustard: 'חרדל|צהוב|צהובה|צהובים', pink: 'ורוד|ורודה|ורודים|ורודות', purple: 'סגול|סגולה|סגולים|סגולות',
};
// צבע כללי כולל גם את הגוונים שלו
const SHADES = { blue: ['blue', 'navy', 'denim'], gray: ['gray', 'charcoal'], green: ['green', 'olive', 'sage'], purple: ['purple', 'lilac'] };
export const clean = (text) => String(text).slice(0, 300).replace(/[׳’`]/g, "'").replace(/[״”“]/g, '"').replace(/[.,!?:;()\-]/g, ' ').replace(/\s+/g, ' ');

// צבעים בקטע טקסט, מהארוך לקצר כדי ש"כחול כהה" לא ייתפס כ"כחול"
export function colorsIn(text) {
  const found = [];
  let rest = text;
  for (const [key, words] of Object.entries(COLOR_WORDS).sort((a, b) => b[1].split('|')[0].length - a[1].split('|')[0].length)) {
    const pattern = re(words);
    if (pattern.test(rest)) { found.push(key); rest = rest.replace(pattern, ' '); }
  }
  return found;
}

function mentions(text, categories) {
  // גם קטגוריות אישיות מזוהות לפי שמן
  const custom = categories.map((c) => [isHat({ category: c.base, customCategory: c.name }) ? 'hat' : slotOf(c.base), c.name.replace(/[^א-תa-zA-Z0-9 ]/g, ''), null, c.name]).filter(([, words]) => words);
  const all = [...NOUNS, ...custom].flatMap(([slot, words, kind, custom]) => [...text.matchAll(re(words))].map((m) => ({ slot, kind, custom, at: m.index, end: m.index + m[0].length })))
    .sort((a, b) => a.at - b.at);
  // "מכנסי ג'ינס" או "חולצת פולו" הם אזכור אחד
  return all.reduce((list, m) => {
    const prev = list.at(-1);
    if (prev && prev.slot === m.slot && m.at - prev.end <= 2) { prev.end = Math.max(prev.end, m.end); prev.kind ??= m.kind; prev.custom ??= m.custom; } else list.push({ ...m });
    return list;
  }, []);
}

/**
 * מחזיר את ההגבלות החדשות ותשובה בעברית.
 * only: { slot: [ids] } (מערך ריק = בלי המשבצת), notIds: פריטים לא להציע
 */
export function readMessage({ message, items, look = {}, only = {}, notIds = [], categories = [] }) {
  const text = clean(message);
  if (/(?<![א-ת])(נקי|נקה|אפס|תאפסי|מההתחלה|תשחררי|בטלי)(?![א-ת])/.test(text)) {
    return { only: {}, notIds: [], reply: 'ניקיתי את הבקשות. הנה הצעות חדשות.', changed: true };
  }
  const next = { ...only };
  let skip = [...notIds];
  const done = [];
  const problems = [];
  const found = mentions(text, categories);

  found.forEach((m, i) => {
    const before = text.slice(Math.max(0, m.at - 6), m.at);
    const segment = text.slice(m.end, found[i + 1]?.at ?? text.length);
    const label = SLOTS[m.slot];
    if (/בלי $/.test(before)) {
      next[m.slot] = [];
      done.push(`בלי ${label}`);
      return;
    }
    const colors = colorsIn(segment);
    const pattern = /^ *(עם )?פסים/.test(segment) ? 'stripes' : /^ *(עם )?משבצות/.test(segment) ? 'checks' : /^ *(עם )?(הדפס|מודפס)/.test(segment) ? 'print' : null;
    // "מכנס קצר" או "ברמודה" מצמצמים למכנסיים קצרים, "מכנס ארוך" לארוכים
    const word = text.slice(m.at, m.end);
    const length = m.slot !== 'bottom' ? null
      : /ברמודה|שורט/.test(word) || /^ *קצר/.test(segment) ? 'bottom_short'
        : /^ *ארוך/.test(segment) ? 'bottom' : null;
    const other = /(?<![א-ת])(אחר|אחרת|אחרים|אחרות)(?![א-ת])/.test(segment);
    if (other && look[m.slot]) {
      skip = [...new Set([...skip, look[m.slot]])];
      delete next[m.slot];
      if (!colors.length && !pattern && !m.kind && !m.custom && !length) { done.push(`${label}: אפשרות אחרת`); return; }
    }
    if (!colors.length && !pattern && !m.kind && !m.custom && !length) {
      if (!other) problems.push(`איזה ${label}? אפשר לכתוב צבע, למשל "${label} בצבע שחור"`);
      return;
    }
    const inSlot = items.filter((it) => slotOfItem(it) === m.slot && it.status !== 'archived');
    const matches = inSlot.filter((it) =>
      (!m.kind || new RegExp(m.kind).test(clean(it.name)))
      && (!m.custom || it.customCategory === m.custom)
      && (!length || it.category === length)
      && (!pattern || patternOf(it) === pattern)
      && (!colors.length || colors.some((c) => (SHADES[c] ?? [c]).includes(it.primaryColor))));
    const ready = matches.filter((it) => it.status === 'available');
    if (ready.length) {
      next[m.slot] = ready.map((it) => it.id);
      skip = skip.filter((id) => !next[m.slot].includes(id));
      done.push(ready.length === 1 ? ready[0].name : `${label}: ${ready.length} פריטים מתאימים`);
    } else {
      const have = [...new Set(inSlot.filter((it) => it.status === 'available').map((it) => COLORS[it.primaryColor].he))];
      problems.push(`לא מצאתי בארון ${label} כזה${have.length ? `. יש בצבעים: ${have.join(', ')}` : ''}`);
    }
  });

  if (!found.length) {
    problems.push('לא הבנתי. אפשר לכתוב "בא לי מכנס כתום", "חולצה אחרת", "בלי צעיף" או "נקי"');
  }
  const reply = [done.length ? `בניתי סביב: ${done.join(', ')}.` : '', ...problems.map((p) => `${p}.`)].filter(Boolean).join(' ');
  return { only: next, notIds: skip, reply, changed: done.length > 0 };
}
