// יועצת: אריזה לנסיעה, מה חסר בארון, ואם כדאי לקנות פריט. מחושב מקומית לפי אותם חוקים
import { COLORS, SLOTS, slotOfItem } from '../constants.js';
import { recommend } from './recommend.js';
import { parseBrief } from './brief.js';
import { sameColorAsBottom, colorsWork, clashesWithSport, bootsWithoutCargo, tooBold, poloWithOuter, isSporty } from './scoring.js';
import { breaksRules } from './rules.js';
import { SHADES, harmony } from './shades.js';
import { shadeOf, shadeGap, nearestColor } from './color.js';
import { clean, re, colorsIn } from './chat.js';

const NUMBERS = { אחד: 1, אחת: 1, שני: 2, שתי: 2, שניים: 2, שתיים: 2, שלושה: 3, שלוש: 3, ארבעה: 4, ארבע: 4, חמישה: 5, חמש: 5, שישה: 6, שש: 6, שבעה: 7, שבע: 7, שמונה: 8, תשעה: 9, עשרה: 10, עשר: 10 };
const NUM = `(\\d{1,2}|${Object.keys(NUMBERS).join('|')})`;
const num = (v) => NUMBERS[v] ?? Number(v);

export function intentOf(message) {
  const t = clean(message);
  if (/(?<![א-ת])[והבלמשכ]{0,2}(נוסע|נסיעה|טיסה|טס|חופשה|אריזה|לארוז|תארזי|מזוודה|טרולי|תיק גב|ימים|לילות|סופש|סוף שבוע)(?![א-ת])/.test(t)) return 'trip';
  if (/(?<![א-ת])[והבלמשכ]{0,2}(לקנות|קנייה|קניה|אקנה|חסר|חסרה|חסרים|גוון|גוונים|פלטה|ישלימו|להשלים)(?![א-ת])/.test(t)) return 'shop';
  return null;
}

// ---------- אריזה ----------
const BAGS = {
  backpack: { he: 'תיק גב', shoes: 1, bottom: 2, top: 4, under: 1, outerwear: 1, hat: 1, accessory: 1, scarf: 1 },
  carryon: { he: 'טרולי', shoes: 2, bottom: 3, top: 6, under: 2, outerwear: 2, hat: 2, accessory: 1, scarf: 1 },
  suitcase: { he: 'מזוודה', shoes: 3, bottom: 5, top: 12, under: 3, outerwear: 3, hat: 3, accessory: 2, scarf: 2 },
};
const EVENTS = [
  ['כנס', 'כנס|כנסים'], ['פגישה עם לקוח', 'פגישה|פגישות|לקוח|לקוחות'], ['חתונה', 'חתונה|אירוע'], ['דייט', 'דייט|מסעדה|מסעדות'],
  ['מסיבה', 'מסיבה|מסיבות'], ['ערב רגוע עם חברים', 'ערב|ערבים|בר|פאב'], ['טיול', 'טיול|טיולים|טבע'], ['ים', 'ים|חוף|בריכה'], ['ספורט', 'ספורט|אימון|אימונים|ריצה'],
];

export function parseTrip(message) {
  const t = clean(message);
  const find = (pattern) => t.match(new RegExp(pattern))?.[1];
  const nights = find(`${NUM} (?:לילות)`);
  let days = num(find(`${NUM} (?:ימים|יום)`) ?? (nights ? num(nights) + 1 : /שבועיים/.test(t) ? 14 : /(?<![א-ת])ל?שבוע(?![א-ת])/.test(t) ? 7 : /סופש|סוף שבוע/.test(t) ? 3 : 3));
  days = Math.min(21, Math.max(1, days));
  const count = Math.min(21, Math.max(1, num(find(`${NUM} (?:לוקים|לוק|אאוטפיטים|הופעות)`) ?? days)));
  const bag = /תיק גב|תרמיל/.test(t) ? 'backpack' : /מזוודה/.test(t) && !/קטנה|יד/.test(t) ? 'suitcase' : /טרולי|מזוודה/.test(t) ? 'carryon' : 'carryon';
  const range = t.match(/(\d{1,2}) ?(?:עד|ל) ?(\d{1,2}) ?(?:מעלות|°)/) ?? message.match(/(\d{1,2})\s*[-–]\s*(\d{1,2})\s*(?:מעלות|°)/);
  const single = find('(\\d{1,2}) ?(?:מעלות|°)');
  const temperature = range ? Math.round((Number(range[1]) + Number(range[2])) / 2) : single ? Number(single) : null;
  const events = [];
  for (const [label, words] of EVENTS) {
    const pattern = re(words);
    if (!pattern.test(t)) continue;
    const times = num(t.match(new RegExp(`${NUM} [והבלמשכ]{0,2}(?:${words})(?![א-ת])`))?.[1] ?? 1);
    for (let i = 0; i < times; i += 1) events.push(label);
  }
  while (events.length < count) events.push('טיול וסידורים');
  const weather = ['קפוא', 'קריר', 'קר', 'חמסין', 'חם', 'נעים', 'גשם', 'גשום', 'רוח'].filter((w) => re(w).test(t));
  return { days, count, bag, temperature, weather: weather.join(' '), events: events.slice(0, count) };
}

const SLOT_ORDER = ['shoes', 'bottom', 'outerwear', 'top', 'under', 'hat', 'accessory', 'scarf'];

// תכנון לוקים כשמותר לארוז רק את הנעליים הנתונות
function planWith(shoeIds, trip, caps, { items, profile, rules, now }) {
  const packed = new Map(); // id -> slot
  const countOf = (slot) => [...packed.values()].filter((s) => s === slot).length;
  const plan = [];
  const used = new Set();
  let over = 0;
  let missing = 0;
  let quality = 0;
  for (const event of trip.events) {
    const request = { text: `${event} ${trip.weather}`, ...(trip.temperature !== null && { temperature: trip.temperature }), only: { shoes: shoeIds } };
    const { looks } = recommend({ items, profile, rules, request, now });
    if (!looks.length) { plan.push({ event, look: null }); missing += 1; continue; }
    const rank = looks.map((look, i) => {
      const fresh = Object.entries(look.slots).filter(([, id]) => id && !packed.has(id));
      const extra = fresh.filter(([slot]) => countOf(slot) + 1 > caps[slot]).length;
      // קודם לא לחרוג מהתיק, אחר כך כמה שפחות פריטים חדשים, לוק שלא לבשו, ואיכות
      return { look, cost: extra * 1000 + fresh.length * (trip.bag === 'suitcase' ? 2 : 8) + (used.has(look.id) ? 30 : 0) + i * 0.5, extra };
    }).sort((a, b) => a.cost - b.cost)[0];
    over += rank.extra;
    quality += rank.look.score;
    for (const [slot, id] of Object.entries(rank.look.slots)) if (id) packed.set(id, slot);
    used.add(rank.look.id);
    plan.push({ event, look: rank.look });
  }
  return { packed, plan, over, missing, quality };
}

// כל הבחירות של זוג אחד, או זוגות של שניים כשהתיק מאפשר
const shoeSets = (shoes, limit) => (limit === 1 ? shoes.map((s) => [s]) : shoes.flatMap((a, i) => shoes.slice(i + 1).map((b) => [a, b])).concat(shoes.length === 1 ? [[shoes[0]]] : []));

export function packTrip({ items, profile, rules, message, now = Date.now() }) {
  const trip = parseTrip(message);
  const caps = BAGS[trip.bag];
  const shoes = items.filter((i) => i.status === 'available' && slotOfItem(i) === 'shoes').map((i) => i.id).slice(0, 8);
  const options = shoeSets(shoes, Math.min(2, caps.shoes)).map((set) => planWith(set, trip, caps, { items, profile, rules, now }));
  const best = options.sort((a, b) => a.missing - b.missing || a.over - b.over || b.quality - a.quality)[0]
    ?? { packed: new Map(), plan: trip.events.map((event) => ({ event, look: null })), over: 0 };
  const { packed, plan } = best;
  const list = SLOT_ORDER.map((slot) => ({ slot, label: SLOTS[slot], ids: [...packed].filter(([, s]) => s === slot).map(([id]) => id) })).filter((g) => g.ids.length);
  const pairs = list.find((g) => g.slot === 'shoes')?.ids.length ?? 0;
  const notes = [
    trip.temperature === null && !trip.weather ? 'לא כתבת מזג אוויר, אז חישבתי לפי 22°.' : null,
    best.over ? `לא הצלחתי להיכנס למגבלה של ${caps.he} בכל הלוקים. בדוק את הרשימה.` : null,
    pairs > 1 ? 'את הזוג הגדול ביותר כדאי לנעול בטיסה.' : null,
    'הרשימה כוללת בגדים מהארון בלבד, בלי תחתונים, גרביים ופיג׳מה.',
  ].filter(Boolean);
  return { type: 'trip', title: `${trip.days} ימים, ${trip.count} לוקים, ${caps.he}${trip.temperature !== null ? `, ${trip.temperature}°` : ''}`, total: packed.size, list, plan: plan.map((p) => ({ event: p.event, ids: p.look?.items ?? [] })), notes };
}

// ---------- קניות ----------
const valid = (look, rules) => !sameColorAsBottom(look) && !clashesWithSport(look) && !bootsWithoutCargo(look) && !tooBold(look) && !poloWithOuter(look) && !breaksRules(look, rules) && colorsWork(look);
const wardrobe = (items) => {
  const by = { top: [], bottom: [], shoes: [], outerwear: [] };
  for (const item of items.filter((i) => i.status === 'available')) by[slotOfItem(item)]?.push(item);
  return by;
};

// עם אילו פריטים קיימים הפריט יוצר לוק שעומד בחוקים
export function matchesFor(candidate, items, rules = []) {
  const by = wardrobe(items);
  const slot = slotOfItem(candidate);
  const found = new Map();
  const tops = slot === 'top' ? [candidate] : by.top;
  const bottoms = slot === 'bottom' ? [candidate] : by.bottom;
  const shoesList = slot === 'shoes' ? [candidate] : by.shoes;
  const outers = slot === 'outerwear' ? [candidate] : [null];
  let combos = 0;
  for (const top of tops) for (const bottom of bottoms) for (const outerwear of outers) {
    const shoes = shoesList.find((s) => valid({ top, bottom, shoes: s, outerwear }, rules));
    if (!shoes) continue;
    combos += 1;
    for (const item of [top, bottom, shoes]) if (item !== candidate) found.set(item.id, item);
  }
  return { combos, partners: [...found.values()] };
}

const SHOP = { top: ['top_short', 'חולצה'], bottom: ['bottom', 'מכנס'], shoes: ['shoes', 'נעליים'], outerwear: ['outerwear', 'ג׳קט'] };
// בנעליים רק גוונים שימושיים
const SHOE_SHADES = ['לבן שבור', 'אבן', 'חול', 'קוניאק', 'שוקולד', 'טאופ'];

// גוונים שאין בארון, ולכל אחד הפריטים הקיימים שהוא משתלב איתם, לפי החוקים ולפי ההרמוניה
export function suggest(slot, items, rules = [], limit = 5) {
  const owned = items.filter((i) => i.status === 'available' && slotOfItem(i) === slot);
  const scored = [];
  for (const shade of SHADES) {
    if (slot === 'shoes' && !SHOE_SHADES.includes(shade.name)) continue;
    const candidate = { id: 'new', name: 'חדש', category: SHOP[slot][0], primaryColor: nearestColor(shade.hex), shadeHex: shade.hex, fitOnBody: 'relaxed', fabricWeight: 'medium', formality: 2, status: 'available', wearCount: 0 };
    const nearest = Math.min(100, ...owned.map((i) => shadeGap(candidate, i)));
    if (nearest < 18) continue; // כבר יש משהו כמעט זהה
    const mine = shadeOf(candidate);
    const { partners } = matchesFor(candidate, items, rules);
    // בגדי ספורט לא נחשבים סיבה לקנות פריט
    const good = partners.filter((p) => slotOfItem(p) !== 'shoes' && !isSporty(p) && harmony(mine, shadeOf(p)) >= 1.5)
      .sort((a, b) => harmony(mine, shadeOf(b)) - harmony(mine, shadeOf(a)));
    if (!good.length) continue;
    const strength = Math.hypot(mine.lab[1], mine.lab[2]);
    // כמה פריטים משתלבים, ובונוס לגוון ששובר את הפלטה (שונה מהקיים ויש בו צבע)
    const value = good.reduce((sum, p) => sum + harmony(mine, shadeOf(p)), 0) * (0.6 + Math.min(strength, 50) / 30 + Math.min(nearest, 60) / 200);
    scored.push({ ...shade, value, partners: good.map((p) => p.id) });
  }
  // לכל היותר גוון אחד מכל משפחה, כדי שההצעות יהיו שונות זו מזו
  const families = new Set();
  return scored.sort((a, b) => b.value - a.value).filter((s) => !families.has(s.family) && families.add(s.family)).slice(0, limit);
}

export function shopping({ items, rules = [], message = '' }) {
  const t = clean(message);
  const asked = [['top', 'חולצה|חולצת|חולצות'], ['bottom', 'מכנס|מכנסים|מכנסיים'], ['shoes', 'נעל|נעליים|סניקרס'], ['outerwear', "ז'קט|ג'קט|מעיל|שכבה"]].filter(([, w]) => re(w).test(t.replace(/[׳’]/g, "'"))).map(([slot]) => slot);
  const by = wardrobe(items);
  const clothes = [...by.top, ...by.bottom, ...by.outerwear, ...by.shoes];
  const neutral = clothes.filter((i) => COLORS[i.primaryColor].neutral).length;
  const tally = {};
  for (const i of clothes) tally[i.primaryColor] = (tally[i.primaryColor] ?? 0) + 1;
  const common = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, n]) => `${COLORS[c].he} (${n})`);
  const notes = [
    `בארון: ${by.top.length} חולצות, ${by.bottom.length} מכנסיים, ${by.shoes.length} זוגות נעליים, ${by.outerwear.length} שכבות עליונות.`,
    clothes.length ? `${Math.round((neutral / clothes.length) * 100)}% מהפריטים בצבעים ניטרליים. הנפוצים: ${common.join(', ')}.` : null,
  ];
  if (!asked.length) {
    if (by.shoes.length < 4) notes.push('נעליים הן הצוואר בקבוק: כל זוג נוסף פותח הרבה לוקים.');
    if (!by.shoes.some((s) => s.formality >= 4)) notes.push('אין זוג נעליים אלגנטי (רשמיות 4 ומעלה) לאירועים.');
    if (by.bottom.length * 2 < by.top.length) notes.push('יש הרבה יותר חולצות ממכנסיים.');
  }
  const used = new Set();
  const groups = (asked.length ? asked : ['top', 'bottom', 'outerwear', 'shoes']).map((slot) => {
    const limit = asked.length ? 6 : 3;
    // גוון שכבר הוצע בקטגוריה קודמת יורד לסוף, כדי שהתמונה הכוללת תהיה מגוונת
    const ranked = suggest(slot, items, rules, 12).sort((a, b) => used.has(a.name) - used.has(b.name)).slice(0, limit);
    for (const s of ranked) used.add(s.name);
    return {
      title: `${SHOP[slot][1]}: גוונים שישלימו את הארון`,
      options: ranked.map((s) => ({ label: s.name, detail: `משתלב עם ${s.partners.length} פריטים`, hex: s.hex, ids: s.partners.slice(0, 6) })),
    };
  });
  return { type: 'shop', title: 'מה כדאי לקנות', notes: notes.filter(Boolean), groups };
}

// פריט שצולם בחנות
export function verdict(candidate, items, rules = []) {
  const { combos, partners } = matchesFor(candidate, items, rules);
  const slot = slotOfItem(candidate);
  const twins = items.filter((i) => i.status === 'available' && slotOfItem(i) === slot && i.primaryColor === candidate.primaryColor);
  const total = slot === 'shoes' ? items.length : partners.length;
  const text = !combos ? 'לא לקנות: הוא לא משתלב עם מה שיש לך לפי החוקים.'
    : twins.length >= 2 ? `אפשר לוותר: כבר יש לך ${twins.length} כאלה בצבע ${COLORS[candidate.primaryColor].he}.`
      : combos >= 8 || total >= 8 ? 'כדאי: משתלב עם הרבה מהארון.' : 'בסדר, אבל משתלב עם מעט.';
  return { type: 'shop', title: `${text}`, notes: [`${combos} צירופים. צבע שזוהה: ${COLORS[candidate.primaryColor].he}.`], groups: [{ title: 'משתלב עם', options: [{ label: '', detail: '', ids: partners.slice(0, 12).map((p) => p.id) }] }] };
}

export function advise({ message, items, profile, rules }) {
  const intent = intentOf(message);
  if (intent === 'trip') return packTrip({ items, profile, rules, message });
  if (intent === 'shop') return shopping({ items, rules, message });
  return null;
}
