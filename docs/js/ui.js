import { garmentSvg } from './garment-art.js';
import { COLORS } from './constants.js';

export { api } from './backend.js';

// בניית DOM בלי innerHTML לטקסט של המשתמש
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (key in el && key !== 'list') el[key] = value;
    else el.setAttribute(key, value);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

// כמו replaceChildren, אבל מתעלם מתנאים שלא התקיימו ופורס מערכים
export const show = (el, ...children) => el.replaceChildren(...children.flat().filter((c) => c || c === 0));

export const picture = (item, url = item.imageUrl) => h('img', {
  src: url || `data:image/svg+xml;charset=utf-8,${encodeURIComponent(garmentSvg(item))}`,
  alt: item.name, loading: 'lazy',
});

export const select = (name, map, value, extra = []) => h('select', { name },
  [...extra, ...Object.entries(map).map(([k, v]) => [k, typeof v === 'string' ? v : v.he])]
    .map(([k, label]) => h('option', { value: k, selected: String(k) === String(value ?? '') }, label)));

export const field = (label, control) => h('label', { class: 'field' }, h('span', {}, label), control);

let timer;
export function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => el.classList.remove('show'), 3200);
}

export const dialog = () => document.getElementById('dialog');
export function openDialog(title, ...content) {
  const d = dialog();
  d.replaceChildren(h('div', { class: 'dialog-head' }, h('h2', {}, title),
    h('button', { class: 'icon', type: 'button', 'aria-label': 'סגירה', onclick: () => d.close() }, '✕')), ...content);
  d.showModal();
}

// הקטנת תמונה לפני שמירה (חוסך מקום). מחזיר data URL ואת ה-canvas לזיהוי צבע
export async function readImage(file) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  await img.decode().catch(() => { throw new Error('לא הצלחתי לקרוא את התמונה. נסה JPG או PNG.'); });
  const scale = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = h('canvas', { width: Math.round(img.naturalWidth * scale), height: Math.round(img.naturalHeight * scale) });
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(url);
  return { canvas, dataUrl: canvas.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.82) };
}

// הצעת צבע: הצבע הנפוץ ביותר במרכז התמונה, מתוך הפלטה
export function guessColor(canvas) {
  const small = h('canvas', { width: 40, height: 40 });
  const ctx = small.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, canvas.width * 0.25, canvas.height * 0.25, canvas.width * 0.5, canvas.height * 0.5, 0, 0, 40, 40);
  const { data } = ctx.getImageData(0, 0, 40, 40);
  const palette = Object.entries(COLORS).map(([key, c]) => [key, [1, 3, 5].map((i) => parseInt(c.hex.slice(i, i + 2), 16))]);
  const votes = {};
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    let best;
    let min = Infinity;
    for (const [key, [r, g, b]] of palette) {
      const d = 2 * (data[i] - r) ** 2 + 4 * (data[i + 1] - g) ** 2 + 3 * (data[i + 2] - b) ** 2;
      if (d < min) { min = d; best = key; }
    }
    votes[best] = (votes[best] ?? 0) + 1;
  }
  return Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0];
}
