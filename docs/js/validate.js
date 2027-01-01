import { PATTERNS, CATEGORIES, WEIGHTS, FITS, STATUSES, COLORS, BUILDS } from './constants.js';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (msg) => { throw new HttpError(400, msg); };
const oneOf = (value, map, label) => (Object.hasOwn(map, value) ? value : fail(`ערך לא תקין בשדה ${label}`));
// תמונות נשמרות בתוך הנתונים עצמם, בלי קישורים חיצוניים
const imageUrl = (v) => {
  if (v === null || v === undefined || v === '') return null;
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : fail('תמונה לא תקינה');
};

export function cleanItem(input) {
  const name = String(input.name ?? '').trim().slice(0, 80);
  if (!name) fail('חסר שם לפריט');
  const formality = Number(input.formality);
  if (!Number.isInteger(formality) || formality < 1 || formality > 5) fail('רמת רשמיות היא 1 עד 5');
  return {
    name,
    category: oneOf(input.category, CATEGORIES, 'קטגוריה'),
    customCategory: String(input.customCategory ?? '').trim().slice(0, 30) || null,
    primaryColor: oneOf(input.primaryColor, COLORS, 'צבע ראשי'),
    secondaryColor: input.secondaryColor ? oneOf(input.secondaryColor, COLORS, 'צבע משני') : null,
    fabricWeight: oneOf(input.fabricWeight, WEIGHTS, 'משקל בד'),
    fitOnBody: oneOf(input.fitOnBody, FITS, 'גזרה'),
    formality,
    // 'laundry' היה סטטוס בגרסה קודמת
    // הגוון שזוהה מהתמונה
    shadeHex: /^#[0-9a-f]{6}$/i.test(input.shadeHex ?? '') ? input.shadeHex.toLowerCase() : null,
    pattern: input.pattern ? oneOf(input.pattern, PATTERNS, 'דוגמה') : null,
    bold: input.bold === undefined || input.bold === null ? null : input.bold === true || input.bold === 'on',
    status: oneOf(input.status === 'laundry' ? 'available' : input.status ?? 'available', STATUSES, 'סטטוס'),
    imageUrl: imageUrl(input.imageUrl),
    onBodyImageUrl: imageUrl(input.onBodyImageUrl),
    // היכן הפריט נגמר בצילום עליי, כחלק מגובה התמונה
    hemY: input.hemY === null || input.hemY === undefined || input.hemY === '' ? null
      : Math.min(0.95, Math.max(0.3, Number(input.hemY) || 0.52)),
  };
}

export function cleanCategory(input) {
  const name = String(input?.name ?? '').trim().slice(0, 30);
  if (!name) fail('חסר שם לקטגוריה');
  if (Object.values(CATEGORIES).includes(name)) fail('קטגוריה בשם הזה כבר קיימת');
  return { name, base: oneOf(input.base, CATEGORIES, 'סוג') };
}

export function cleanProfile(input) {
  const height = input.heightCm === null || input.heightCm === '' || input.heightCm === undefined ? null : Number(input.heightCm);
  if (height !== null && !(height >= 100 && height <= 250)) fail('גובה בס״מ, בין 100 ל-250');
  const fits = (list) => (Array.isArray(list) ? list : []).filter((f) => Object.hasOwn(FITS, f));
  return {
    heightCm: height,
    build: input.build ? oneOf(input.build, BUILDS, 'מבנה גוף') : null,
    preferShortsLong: input.preferShortsLong !== false, // ברירת המחדל: כן
    preferredFits: fits(input.preferredFits),
    avoidedFits: fits(input.avoidedFits),
    notes: String(input.notes ?? '').slice(0, 500),
    referenceImageUrl: imageUrl(input.referenceImageUrl),
  };
}
