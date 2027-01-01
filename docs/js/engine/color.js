// זיהוי הגוון של בגד מתוך צילום שלו, והשוואת גוונים. מחושב במכשיר
import { COLORS } from '../constants.js';

const rgbOfHex = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOfRgb = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

// CIE Lab: מרחק בו קרוב יותר לאיך שהעין רואה הבדל בין צבעים
export function labOfRgb([r, g, b]) {
  const [lr, lg, lb] = [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * lr + 0.3576 * lg + 0.1805 * lb) / 0.95047);
  const y = f(0.2126 * lr + 0.7152 * lg + 0.0722 * lb);
  const z = f((0.0193 * lr + 0.1192 * lg + 0.9505 * lb) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** הגוון של הפריט: המדוד אם יש, אחרת הגוון הכללי של שם הצבע. light: 0 עד 100, strength: עוצמה */
export function shadeOf(item) {
  const lab = labOfRgb(rgbOfHex(item.shadeHex ?? COLORS[item.primaryColor].hex));
  return { lab, light: lab[0], strength: Math.hypot(lab[1], lab[2]), measured: Boolean(item.shadeHex) };
}
export const shadeGap = (a, b) => distance(shadeOf(a).lab, shadeOf(b).lab);

export function nearestColor(hex) {
  const lab = labOfRgb(rgbOfHex(hex));
  return Object.entries(COLORS).map(([key, c]) => [key, distance(lab, labOfRgb(rgbOfHex(c.hex)))]).sort((a, b) => a[1] - b[1])[0][0];
}

const labPixels = (data, size) => Array.from({ length: size }, (_, i) => labOfRgb([data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]));

/** 1 לכל פיקסל שהוא רקע: מתחיל בשולי התמונה ומתפשט לפיקסלים דומים */
export function backgroundMask({ data, width, height }, lab = labPixels(data, width * height)) {
  const size = width * height;
  const background = new Uint8Array(size);
  const stack = [];
  // צבע הרקע: החציון של פיקסלי השוליים. בלי ההשוואה אליו, שוליים מטושטשים "מוליכים" את הרקע לתוך בגד בהיר
  const edge = [];
  for (let x = 0; x < width; x += 1) edge.push(x, size - 1 - x);
  for (let y = 0; y < height; y += 1) edge.push(y * width, y * width + width - 1);
  const reference = [0, 1, 2].map((k) => edge.map((i) => lab[i][k]).sort((a, b) => a - b)[Math.floor(edge.length / 2)]);
  const visit = (i, from) => {
    if (background[i]) return;
    // רקע: שקוף, או דומה לפיקסל השכן שכבר זוהה כרקע
    if (data[i * 4 + 3] >= 128 && from !== null && (distance(lab[i], lab[from]) > 6 || distance(lab[i], reference) > 10)) return;
    background[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < width; x += 1) { visit(x, null); visit(size - 1 - x, null); }
  for (let y = 0; y < height; y += 1) { visit(y * width, null); visit(y * width + width - 1, null); }
  while (stack.length) {
    const i = stack.pop();
    const x = i % width;
    if (x > 0) visit(i - 1, i);
    if (x < width - 1) visit(i + 1, i);
    if (i >= width) visit(i - width, i);
    if (i < size - width) visit(i + width, i);
  }

  return background;
}

/**
 * מקבל פיקסלים (RGBA). מוריד את הרקע, שמתחיל בשולי התמונה, ומחזיר את הגוון הנפוץ במה שנשאר.
 * קפלים וצללים מזיזים בעיקר את הבהירות, לכן לוקחים את האמצע של הקבוצה הגדולה ולא ממוצע של הכל
 */
export function analyzeShade({ data, width, height }) {
  const size = width * height;
  const lab = labPixels(data, size);
  const background = backgroundMask({ data, width, height }, lab);

  let pixels = [];
  for (let i = 0; i < size; i += 1) if (!background[i] && data[i * 4 + 3] >= 128) pixels.push(i);
  // בגד לבן על רקע לבן נבלע ברקע, ואז לוקחים את מרכז התמונה
  if (pixels.length < size * 0.04) {
    pixels = [];
    for (let y = Math.floor(height * 0.35); y < height * 0.65; y += 1) {
      for (let x = Math.floor(width * 0.35); x < width * 0.65; x += 1) pixels.push(y * width + x);
    }
  }
  const groups = new Map();
  for (const i of pixels) {
    const key = `${Math.round(lab[i][1] / 12)},${Math.round(lab[i][2] / 12)},${Math.round(lab[i][0] / 25)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(i);
  }
  const main = [...groups.values()].sort((a, b) => b.length - a.length)[0];
  if (!main) return null;
  return hexOfRgb([0, 1, 2].map((channel) => {
    const values = main.map((i) => data[i * 4 + channel]).sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)];
  }));
}
