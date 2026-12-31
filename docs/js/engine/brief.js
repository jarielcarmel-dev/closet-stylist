// פענוח בריף בעברית לפי מילות מפתח
import { COLORS } from '../constants.js';

// התאמת מילה שלמה, עם אותיות שימוש (ו, ה, ב, ל, מ, ש, כ). "קר" לא יתפוס את "ביקור"
const word = (stems) => new RegExp(`(?<![א-ת])(?<!לא )[והבלמשכ]{0,2}(?:${stems})(?![א-ת])`);

// לפי סדר עדיפות: ההתאמה הראשונה קובעת את רמת הרשמיות
const OCCASIONS = [
  ['חתונה / אירוע חגיגי', 4.5, 'חתונה|חינה|טקס|גאלה|אירוסין'],
  ['ראיון עבודה', 4, 'ראיון'],
  ['פגישה עם לקוח / כנס', 3.5, 'לקוח|לקוחות|משקיע|משקיעים|כנס|הרצאה|פרזנטציה'],
  ['דייט / מסעדה', 3.5, 'דייט|מסעדה|מסעדת'],
  ['עבודה / פגישה', 3, 'עבודה|משרד|פגישה|ישיבה'],
  ['מסיבה / יום הולדת', 3, 'מסיבה|מסיבת|הולדת|חגיגה'],
  ['מפגש חברים / משפחה', 2.5, 'חברים|משפחה|משפחתית|ארוחה|ארוחת|בר|פאב|קפה|סרט|הופעה'],
  ['טיול / יום בחוץ', 1.5, 'טיול|פארק|ים|חוף|פיקניק|סידורים|קניות'],
  ['ספורט / בית', 1, 'ספורט|אימון|ריצה|הליכה|בית|ספה'],
];
const TEMPS = [
  ['חורף', 14, 'חורף|בחורף|חורפי|חורפית'],
  ['קפוא', 7, 'קפוא|קפואה|כפור'],
  ['קריר', 17, 'קריר|קרירה|צינה|צונן'],
  ['קר', 11, 'קר|קרה'],
  ['חם מאוד', 32, 'שרב|לוהט|חמסין|מהביל'],
  ['חם', 28, 'חם|חמה'],
  ['נעים', 22, 'נעים|חמים'],
];

export function parseBrief({ text = '', temperature, time, adjustments = {} } = {}) {
  const t = String(text).slice(0, 500).replace(/[׳’`]/g, "'").replace(/[.,!?:;"()\-]/g, ' ');
  const occasion = OCCASIONS.find(([, , re]) => word(re).test(t));
  let formality = occasion?.[1] ?? 2.5;
  if (word("אלגנטי|רשמי|חגיגי|מוקפד|מהודר").test(t)) formality += 1;
  if (word("קז'ואל|קזואל|נינוח|זרוק|נוח|פשוט").test(t)) formality -= 0.75;
  formality = Math.min(5, Math.max(1, formality + (adjustments.formality ?? 0)));

  const outdoor = word('מרפסת|בחוץ|גינה|חצר|פארק|גג|טיול|חוף|פיקניק|בטבע').test(t);
  const sitting = word('יושבים|יושב|לשבת|ישיבה').test(t);
  const windy = word('רוח|רוחות|סוער').test(t);
  const rain = word('גשם|גשום|מטפטף').test(t);
  const airCon = word('מזגן|ממוזג').test(t);
  const hour = /^\d{1,2}:\d{2}$/.test(time ?? '') ? Number(time.split(':')[0]) : null;
  const evening = hour !== null ? hour >= 18 || hour < 7 : word('ערב|לילה|הערב|הלילה').test(t);

  const given = temperature !== '' && temperature !== null && temperature !== undefined && Number.isFinite(Number(temperature));
  const tempWord = TEMPS.find(([, , re]) => word(re).test(t));
  const temp = given ? Math.min(45, Math.max(-10, Number(temperature))) : tempWord?.[1] ?? 22;

  let felt = temp;
  // כשהטמפרטורה באה ממילה בבריף, היא כבר מתארת את התחושה בחוץ
  if (given && evening) felt -= 1;
  if (outdoor && sitting) felt -= 2;
  if (windy) felt -= 2;
  if (airCon) felt -= 2;
  felt += adjustments.temperature ?? 0;

  const excludedColors = Object.entries(COLORS)
    .filter(([, c]) => new RegExp(`(?<![א-ת])(בלי|לא) (ב|ה)?${c.he.replace(/[׳]/g, "'")}(?![א-ת])`).test(t))
    .map(([key]) => key);

  return {
    occasion: occasion?.[0] ?? 'יציאה כללית',
    formality, temperature: temp, felt,
    temperatureSource: given ? 'הוזנה' : tempWord ? `מהמילה "${tempWord[0]}"` : 'ברירת מחדל',
    outdoor, sitting, windy, rain, evening, excludedColors,
  };
}
