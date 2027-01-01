// הגדרות משותפות לשרת ולדפדפן
// מוצג במסך "הארון", כדי לדעת איזו גרסה רצה בטלפון. לעדכן יחד עם CACHE ב-sw.js
export const VERSION = 36;

export const CATEGORIES = {
  top_short: 'חולצה קצרה',
  top_long: 'חולצה ארוכה / סריג',
  bottom: 'מכנס ארוך',
  bottom_short: 'מכנס קצר',
  outerwear: 'שכבה עליונה',
  scarf: 'צעיף',
  shoes: 'נעליים',
  accessory: 'אקססורי',
};
export const WEIGHTS = { light: 'קל', medium: 'בינוני', heavy: 'כבד', windproof: 'חוסם רוח' };
export const FITS = {
  slim: 'צמודה (Slim)', regular: 'רגילה', relaxed: 'משוחררת', oversized: 'אוברסייז',
  cropped: 'קצרה (Cropped)', tailored: 'מחויטת',
};
export const STATUSES = { available: 'זמין', archived: 'בארכיון' };
export const FORMALITY = { 1: 'ביתי / ספורט', 2: 'יומיומי', 3: 'מוקפד-נינוח', 4: 'אלגנטי', 5: 'רשמי' };
export const BUILDS = { slim: 'רזה', average: 'ממוצע', athletic: 'אתלטי', broad: 'רחב', heavy: 'מלא' };
export const COLORS = {
  white: { he: 'לבן', hex: '#f7f6f2', neutral: true, light: 9 },
  cream: { he: 'שמנת', hex: '#ece4d1', neutral: true, light: 8 },
  beige: { he: 'בז׳', hex: '#cdb795', neutral: true, light: 7 },
  camel: { he: 'קאמל', hex: '#b08455', neutral: true, light: 5 },
  brown: { he: 'חום', hex: '#6b4a33', neutral: true, light: 3 },
  gray: { he: 'אפור', hex: '#9a9a9a', neutral: true, light: 6 },
  charcoal: { he: 'אפור כהה', hex: '#45474b', neutral: true, light: 2 },
  black: { he: 'שחור', hex: '#1d1d1f', neutral: true, light: 0 },
  navy: { he: 'כחול כהה', hex: '#243352', neutral: true, light: 2 },
  denim: { he: 'ג׳ינס', hex: '#4f6d93', neutral: true, light: 4 },
  olive: { he: 'ירוק זית', hex: '#6c6b42', neutral: true, light: 3 },
  khaki: { he: 'חאקי', hex: '#a5966a', neutral: true, light: 6 },
  sage: { he: 'ירוק מרווה', hex: '#9caf88', neutral: false, light: 6, hue: 'green' },
  teal: { he: 'טורקיז כהה', hex: '#1f6f78', neutral: false, light: 3, hue: 'teal' },
  lilac: { he: 'לילך', hex: '#b9a6d6', neutral: false, light: 7, hue: 'purple' },
  lightblue: { he: 'תכלת', hex: '#a9c4e0', neutral: false, light: 7, hue: 'blue' },
  blue: { he: 'כחול', hex: '#2f62b5', neutral: false, light: 4, hue: 'blue' },
  green: { he: 'ירוק', hex: '#2f6b4f', neutral: false, light: 3, hue: 'green' },
  burgundy: { he: 'בורדו', hex: '#6e2233', neutral: false, light: 2, hue: 'red' },
  red: { he: 'אדום', hex: '#b8322f', neutral: false, light: 4, hue: 'red' },
  rust: { he: 'חמרה', hex: '#a9542f', neutral: false, light: 4, hue: 'orange' },
  orange: { he: 'כתום', hex: '#e0782a', neutral: false, light: 5, hue: 'orange' },
  mustard: { he: 'חרדל', hex: '#c6992f', neutral: false, light: 6, hue: 'yellow' },
  pink: { he: 'ורוד', hex: '#dca5ab', neutral: false, light: 7, hue: 'pink' },
  purple: { he: 'סגול', hex: '#66508a', neutral: false, light: 3, hue: 'purple' },
};
export const SLOTS = {
  hat: 'כובע', outerwear: 'שכבה עליונה', top: 'חולצה', under: 'ארוכה מתחת', bottom: 'מכנסיים', shoes: 'נעליים', scarf: 'צעיף', accessory: 'אקססורי',
};
export const slotOf = (category) => (category.startsWith('top_') ? 'top' : category.startsWith('bottom') ? 'bottom' : category);
// שם הקטגוריה להצגה: קטגוריה אישית אם יש, אחרת המובנית
// שכבה תחתונה: רק חולצה ארוכה שכתוב בשמה או בקטגוריה שלה "דקה". סריג או סווטשרט הם תמיד השכבה העליונה
export const canBeUnder = (item) => item.category === 'top_long' && /דקה/.test(`${item.name ?? ''} ${item.customCategory ?? ''}`);
// בקטגוריה אישית מציגים גם את הסוג, כדי שלא יהיה מוסתר איך המנוע מתייחס לפריט
export const categoryName = (item) => (item.customCategory ? `${item.customCategory} (${CATEGORIES[item.category]})` : CATEGORIES[item.category]);

// ניחוש הסוג לפי שם הקטגוריה. הסדר חשוב: "מכנס קצר" לפני "מכנס"
const GUESSES = [
  ['outerwear', /ג['׳]קט|ז['׳]קט|מעיל|בלייזר|אוברשירט|קפוצ|וסט|עליונה/],
  ['bottom_short', /מכנס\S* קצר|ברמודה|שורט/],
  ['bottom', /מכנס|ג['׳]ינס|טרנינג|דגמ/],
  ['top_long', /ארוכה|סריג|סוודר|סווטשרט|סווטשירט|קרדיגן/],
  ['top_short', /חולצ|טישרט|טי שירט|פולו|גופי/],
  ['shoes', /נעל|סניקרס|מגפ|מוקסינ|סנדל|כפכפ/],
  ['scarf', /צעיף/],
  ['accessory', /כובע|חגורה|שעון|משקפ|תיק|שרשרת|טבעת/],
];
export const guessType = (name) => GUESSES.find(([, pattern]) => pattern.test(name))?.[0] ?? '';
// כובע מקבל מקום משלו בלוק, ולא מתחרה בחגורה
export const isHat = (item) => item.category === 'accessory' && /כובע|קסקט|ביני/.test(`${item.customCategory ?? ''} ${item.name ?? ''}`);
export const slotOfItem = (item) => (isHat(item) ? 'hat' : slotOf(item.category));
export const PATTERNS = { solid: 'חלק', stripes: 'פסים', checks: 'משבצות', print: 'הדפס' };
// דוגמה שלא נבחרה מזוהה לפי שם הפריט
export const patternOf = (item) => item.pattern
  ?? (/פסים/.test(item.name ?? '') ? 'stripes' : /משבצ/.test(item.name ?? '') ? 'checks' : /הדפס|מודפס/.test(item.name ?? '') ? 'print' : 'solid');
// פסים ומשבצות הם תערובת של צבעים, ולכן לא נחשבים "צבע אחד"
export const isMixed = (item) => ['stripes', 'checks'].includes(patternOf(item));
// פולו לובשים בלי ג׳קט או מעיל מעליו. חולצה ארוכה דקה מתחת כן אפשר
export const isPolo = (item) => /פולו/.test(`${item.name ?? ''} ${item.customCategory ?? ''}`);
// פריט עם נוכחות חזקה. אם לא סומן אחרת, כל פריט עם דוגמה נחשב בולט
export const isBold = (item) => item.bold ?? patternOf(item) !== 'solid';
export const REJECT_REASONS = {
  too_hot: 'יהיה לי חם',
  too_cold: 'יהיה לי קר',
  too_formal: 'רשמי מדי',
  too_casual: 'לא מספיק מוקפד',
  colors: 'הצבעים לא מתחברים',
  fit: 'הגזרות לא מחמיאות',
  item: 'לא בא לי על אחד הפריטים',
  other: 'סתם לא בשבילי',
};
