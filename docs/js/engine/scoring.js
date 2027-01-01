// ניקוד לוק: מזג אוויר, רשמיות, צבעים, גזרות, העדפות ורוטציה. מחזיר גם הסברים בעברית
import { COLORS, isMixed, patternOf, isPolo, isBold } from '../constants.js';
import { shadeOf, shadeGap } from './color.js';
import { pairingScore } from './pairings.js';
import { harmony } from './shades.js';

const WARMTH = {
  top_short: { light: 1, medium: 1.5, heavy: 2, windproof: 1.5 },
  top_long: { light: 2, medium: 3, heavy: 4.5, windproof: 3 },
  outerwear: { light: 1.5, medium: 3, heavy: 5, windproof: 3.5 },
  scarf: { light: 0.5, medium: 1, heavy: 1.5, windproof: 1 },
};
const targetWarmth = (felt) =>
  felt >= 27 ? 1 : felt >= 23 ? 1.5 : felt >= 20 ? 2.5 : felt >= 17 ? 4.2 : felt >= 14 ? 5.5 : felt >= 10 ? 7 : 9;
const warmthOf = (item) => WARMTH[item.category]?.[item.fabricWeight] ?? 0;
const hues = (item) => [item.primaryColor].filter((c) => !COLORS[c].neutral).map((c) => COLORS[c].hue);
const names = (keys) => [...new Set(keys)].map((k) => COLORS[k].he);
const WIDE = ['relaxed', 'oversized'];
const CLOSE = ['slim', 'tailored'];
const CLASH = new Set(['pink|red', 'orange|red', 'green|red', 'orange|pink', 'purple|yellow', 'purple|orange', 'green|pink']);

// שילובים בין שני צבעים בולטים שעובדים טוב
const HARMONY = new Set(['blue|orange', 'blue|yellow', 'blue|pink', 'blue|red', 'blue|green', 'blue|purple', 'green|purple', 'orange|teal', 'green|yellow', 'green|orange']);

// ההעדפה: לגוון, בלי "הכל באותו צבע", ובלי שילוב שנראה מגוחך
function colorScore({ top, under, bottom, outerwear, shoes, scarf, accessory }) {
  const main = [outerwear, top, under, bottom, shoes, scarf].filter(Boolean);
  const distinct = new Set(main.map((i) => (isMixed(i) ? `mixed-${i.primaryColor}` : i.primaryColor)));
  const chroma = [...new Set(main.flatMap(hues))];
  const accent = main.find((i) => !COLORS[i.primaryColor].neutral);
  let score;
  let text;
  if (distinct.size === 1) {
    score = -16;
    text = `הכל ב${COLORS[top.primaryColor].he}`;
  } else if (chroma.length === 0) {
    score = distinct.size >= 3 ? 6 : 3;
    text = `בסיס ניטרלי מגוון (${names(main.map((i) => i.primaryColor)).join(', ')})`;
  } else if (chroma.length === 1) {
    score = 10;
    text = `${COLORS[accent.primaryColor].he} כצבע מוביל על בסיס ניטרלי`;
  } else if (chroma.length === 2) {
    const pair = [...chroma].sort().join('|');
    const clash = CLASH.has(pair) || CLASH.has(pair.split('|').reverse().join('|'));
    score = HARMONY.has(pair) && !clash ? 8 : clash ? -12 : -2;
    text = clash ? 'שני צבעים חזקים שמתנגשים' : HARMONY.has(pair) ? 'שני צבעים שמשלימים זה את זה' : 'שני צבעים בולטים, שילוב נועז';
  } else {
    score = -10;
    text = 'יותר מדי צבעים בולטים יחד';
  }
  // בפריט עם פסים הגוון שנמדד הוא של אחד הפסים, ולכן לא משווים בהירות
  const upper = outerwear ?? top;
  const shade = isMixed(upper) || isMixed(bottom) ? { score: 0, text: null } : shadeScore({ top, bottom, outerwear });
  score += shade.score;
  if (shade.text) text += `. ${shade.text}`;
  // כששני הגוונים נמדדו מתמונות, מוסיפים את ההרמוניה ביניהם
  if (!isMixed(upper) && !isMixed(bottom) && upper.shadeHex && bottom.shadeHex) score += 1.5 * harmony(shadeOf(upper), shadeOf(bottom));
  const pairing = isMixed(upper) || isMixed(bottom) ? { score: 0, text: null } : pairingScore({ top, bottom, outerwear });
  score += pairing.score;
  if (pairing.text) text += `. ${pairing.text}`;
  if (top.primaryColor === bottom.primaryColor && !isMixed(top) && !isMixed(bottom)) score -= 8;
  if (accessory) {
    const [a, b] = [accessory.primaryColor, shoes.primaryColor];
    if (a === b) { score += 3; text += '. החגורה תואמת לנעליים'; }
    else if ((a === 'brown' && b === 'black') || (a === 'black' && b === 'brown')) score -= 4;
  }
  return { score, text: `${text}.` };
}

// לוק שהצבעים שלו לא עובדים לא נכנס לרשימה הארוכה
export const colorsWork = (look) => colorScore(look).score >= 0;

function fitScore({ top, bottom, outerwear }, profile) {
  const likesWide = profile.preferredFits?.some((f) => WIDE.includes(f));
  const wideTop = WIDE.includes(top.fitOnBody);
  const wideBottom = WIDE.includes(bottom.fitOnBody);
  let score;
  let text;
  if (wideTop && wideBottom) {
    score = likesWide ? 5 : -4;
    text = likesWide ? 'מראה משוחרר מלמעלה ומלמטה, כמו שאתה אוהב' : 'מראה רחב מלמעלה ומלמטה';
  } else if (wideTop) {
    score = 6; text = 'חלק עליון משוחרר מאוזן עם מכנסיים בגזרה מסודרת';
  } else if (wideBottom) {
    score = 5; text = 'מכנסיים משוחררים מאוזנים עם חולצה מסודרת';
  } else if (CLOSE.includes(top.fitOnBody) && CLOSE.includes(bottom.fitOnBody)) {
    score = likesWide ? -2 : 4; text = 'קו צמוד ומחויט';
  } else {
    score = 3; text = 'פרופורציות קלאסיות ומאוזנות';
  }
  if (outerwear) {
    if (outerwear.fitOnBody === 'cropped') { score += 2; text += '. שכבה קצרה שמאריכה את הרגליים'; }
    if (outerwear.fitOnBody === 'tailored') { score += 1; text += '. שכבה מחויטת שנותנת מבנה לכתפיים'; }
    if (CLOSE.includes(outerwear.fitOnBody) && top.fitOnBody === 'oversized') { score -= 8; text += '. חולצת אוברסייז מתחת לשכבה צרה עלולה להצטבר'; }
  }
  for (const item of [top, bottom, outerwear].filter(Boolean)) {
    if (profile.preferredFits?.includes(item.fitOnBody)) score += 2.5;
    if (profile.avoidedFits?.includes(item.fitOnBody)) score -= 5;
  }
  return { score, text: `${text}.` };
}

// העדפה ולא חוק: מכנס קצר עם עליון ארוך, יותר מחולצה קצרה עם מכנס ארוך
function lengthScore({ top, under, bottom, outerwear }, profile) {
  if (profile.preferShortsLong === false) return 0;
  const longTop = top.category === 'top_long' || Boolean(under) || Boolean(outerwear);
  if (bottom.category === 'bottom_short') return longTop ? 7 : 0;
  return longTop ? 0 : -3;
}

function weatherScore(look, brief) {
  const { top, under, bottom, outerwear, shoes, scarf } = look;
  const warmth = [top, under, outerwear, scarf].filter(Boolean).reduce((sum, i) => sum + warmthOf(i), 0);
  const gap = warmth - targetWarmth(brief.felt);
  // משקל מתון: את ההתאמה הסופית למזג האוויר המשתמש עושה בעצמו
  let score = -2 * Math.abs(gap);
  if (brief.felt < 18 && bottom.fabricWeight === 'light') score -= 8;
  if (brief.felt >= 25 && bottom.fabricWeight === 'heavy') score -= 6;
  if (brief.felt >= 25 && shoes.fabricWeight === 'heavy') score -= 5;
  if (brief.felt < 16 && top.category === 'top_short' && !under) score -= 5;
  // סגנון חורפי אהוב: ארוכה דקה מתחת לקצרה. עדיף בצבעים שונים, כדי שהשרוולים ייראו
  if (under) score += under.primaryColor === top.primaryColor ? 5 : 8;
  if (brief.windy && outerwear?.fabricWeight === 'windproof') score += 6;
  if (brief.rain && outerwear?.fabricWeight === 'windproof') score += 5;

  const layers = [outerwear?.name, scarf?.name].filter(Boolean);
  const where = `${Math.round(brief.temperature)}°${brief.outdoor ? ' בחוץ' : ''}${brief.sitting ? ', בישיבה' : ''}`;
  let text = layers.length
    ? `ל-${where}: ${layers.join(' ו-')} מוסיפים חום שאפשר להוריד.`
    : `ל-${where}: שכבה אחת מספיקה.`;
  if (gap <= -1.5) text += ' ייתכן שיהיה קריר, כדאי שכבה נוספת.';
  if (gap >= 2) text += ' ייתכן שיהיה חמים.';
  return { score, text };
}

function formalityScore(look, brief) {
  const core = [look.top, look.bottom, look.shoes, look.outerwear].filter(Boolean);
  let score = -core.reduce((sum, i) => sum + Math.abs(i.formality - brief.formality), 0) * (12 / core.length);
  const levels = core.map((i) => i.formality);
  if (Math.max(...levels) - Math.min(...levels) >= 3) score -= 6;
  const avg = levels.reduce((a, b) => a + b, 0) / levels.length;
  const diff = avg - brief.formality;
  const verdict = Math.abs(diff) <= 0.6 ? 'בדיוק ברמה' : diff > 0 ? 'מעט מוקפד יותר מהנדרש' : 'מעט נינוח יותר מהנדרש';
  return { score, text: `${brief.occasion}: ${verdict}.` };
}

function rotationScore(items, now) {
  return items.reduce((score, i) => {
    if (i.category === 'shoes' || i.category === 'accessory') return score; // כולל כובע
    const days = i.lastWornAt ? (now - Date.parse(i.lastWornAt)) / 86400000 : Infinity;
    if (days < 2) return score - 6;
    if (days < 5) return score - 2;
    return score + (i.wearCount === 0 ? 1.5 : 0);
  }, 0);
}

// חוק קשיח: חולצה או שכבה עליונה לא באותו צבע כמו המכנסיים
// השכבה התחתונה פטורה: מותר שתהיה בצבע המכנסיים
// גם גוון כמעט זהה נחשב אותו צבע, כששני הגוונים נמדדו מתמונות
export const sameColorAsBottom = ({ top, bottom, outerwear }) =>
  [top, outerwear].some((item) => item && !isMixed(item) && !isMixed(bottom) && (item.primaryColor === bottom.primaryColor
    || (item.shadeHex && bottom.shadeHex && shadeGap(item, bottom) < 12)));

// בהירות ועוצמה של הגוונים עצמם: ניגוד בין למעלה למטה, ולא שני גוונים עכורים או צעקניים יחד
function shadeScore({ top, bottom, outerwear }) {
  const upper = shadeOf(outerwear ?? top);
  const lower = shadeOf(bottom);
  const gap = Math.abs(upper.light - lower.light);
  if (gap >= 25) return { score: 4, text: upper.light > lower.light ? 'חלק עליון בהיר מעל מכנסיים כהים' : 'חלק עליון כהה מעל מכנסיים בהירים' };
  const soft = (s) => s.strength < 25 && s.light > 25 && s.light < 65;
  if (upper.measured && lower.measured && gap < 12 && soft(upper) && soft(lower)) return { score: -7, text: 'שני גוונים עמומים באותה בהירות' };
  if (upper.strength > 45 && lower.strength > 45) return { score: -5, text: 'שני גוונים חזקים יחד' };
  return { score: 0, text: null };
}

// כובע: ניטרלי מתאים תמיד. צבעוני הכי טוב כשהוא הנגיעה הצבעונית היחידה, או חוזר על צבע שכבר בלוק
export function hatScore(hat, look) {
  if (COLORS[hat.primaryColor].neutral) return 2;
  const worn = [look.outerwear, look.top, look.under, look.bottom].filter(Boolean);
  const others = worn.filter((i) => !COLORS[i.primaryColor].neutral);
  if (!others.length) return 4;
  return others.every((i) => COLORS[i.primaryColor].hue === COLORS[hat.primaryColor].hue) ? 3 : -3;
}

// חוק קשיח: טרנינג ובגדי ספורט לא הולכים עם פריטים מוקפדים
const SPORTY = /טרנינג|כדורסל|ספורט|ג['׳]וגר|פוטר|אימון/;
const DRESSY_SHOES = /מגפ|מוקסין|אוקספורד|דרבי|עקב|אלגנט/;
const label = (item) => `${item.name ?? ''} ${item.customCategory ?? ''}`;
export const isSporty = (item) => SPORTY.test(label(item));
export function clashesWithSport({ top, under, bottom, outerwear, shoes, accessory }) {
  if (!SPORTY.test(label(bottom))) return false;
  if (shoes.formality >= 4 || DRESSY_SHOES.test(label(shoes))) return true;
  if (accessory && /חגורה|חגורת/.test(label(accessory))) return true;
  return [top, under, outerwear].some((item) => item && item.formality >= 4);
}

// חוק אישי: מגפיים שחורים (או אפור כהה) רק עם מכנסיים שבשמם "דגמח"
export const bootsWithoutCargo = ({ shoes, bottom }) => /מגפ/.test(label(shoes))
  && ['black', 'charcoal'].includes(shoes.primaryColor)
  && !/דגמח/.test(label(bottom).replace(/["'׳״]/g, ''));

// חוק קשיח: לא יותר מפריט בולט אחד בלוק, ולא שני פריטים עם דוגמה
export const tooBold = ({ top, under, bottom, outerwear, hat, shoes, scarf }) => {
  const worn = [top, under, bottom, outerwear, hat, shoes, scarf].filter(Boolean);
  return worn.filter(isBold).length > 1 || worn.filter((item) => patternOf(item) !== 'solid').length > 1;
};

export const poloWithOuter = ({ top, outerwear }) => Boolean(outerwear) && isPolo(top);

// חוק קשיח לפי האירוע: ביציאה מוקפדת אין בגדי ספורט, ובפגישה עם לקוח ומעלה אין גם מכנס קצר
// מתחת לטמפרטורה (המורגשת) הזאת לא מציעים מכנס קצר
export const SHORTS_FROM = 20;
export function wrongForOccasion(item, brief) {
  if (brief.felt < SHORTS_FROM && item.category === 'bottom_short') return true;
  if (brief.formality >= 3 && (SPORTY.test(label(item)) || /סווטש|קפוצ/.test(label(item)))) return true;
  return brief.formality >= 3.5 && item.category === 'bottom_short';
}

export const itemsOf = (look) => ['hat', 'outerwear', 'top', 'under', 'bottom', 'shoes', 'scarf', 'accessory'].map((s) => look[s]).filter(Boolean);

export function scoreLook(look, brief, profile = {}, now = Date.now()) {
  const colors = colorScore(look);
  const fit = fitScore(look, profile);
  const weather = weatherScore(look, brief);
  const formality = formalityScore(look, brief);
  if (look.hat) colors.text += ` ${look.hat.name} ${hatScore(look.hat, look) > 0 ? 'משתלב' : 'מתנגש קצת'} עם שאר הצבעים.`;
  return {
    score: lengthScore(look, profile) + colors.score + fit.score + weather.score + formality.score + rotationScore(itemsOf(look), now),
    explanation: { brief: formality.text, colors: colors.text, fit: fit.text, weather: weather.text },
  };
}
