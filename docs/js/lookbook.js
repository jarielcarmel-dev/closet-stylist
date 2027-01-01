// תצוגת קטלוג: התמונות האמיתיות של הפריטים, בלי הרקע, מסודרות כמו לוק
import { backgroundMask } from './engine/color.js';
import { h, picture } from './ui.js';

const SIZE = 600;
const cache = new Map(); // כתובת תמונה -> כתובת של הגזרה

// מסיר את הרקע וחותך לגבולות הבגד. מחזיר null אם אי אפשר להפריד (למשל לבן על לבן)
async function cutout(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const scale = Math.min(1, SIZE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = h('canvas', { width: Math.round(img.naturalWidth * scale), height: Math.round(img.naturalHeight * scale) });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { width, height, data } = image;
  const background = backgroundMask(image);
  let [left, top, right, bottom, kept] = [width, height, 0, 0, 0];
  for (let i = 0; i < width * height; i += 1) {
    if (background[i]) { data[i * 4 + 3] = 0; continue; }
    const x = i % width;
    const y = (i - x) / width;
    kept += 1;
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  // נשאר מעט מדי: כנראה הבגד נבלע ברקע, ועדיף להציג את התמונה המקורית
  if (kept < width * height * 0.08 || kept < (right - left) * (bottom - top) * 0.3) return null;
  ctx.putImageData(image, 0, 0);
  const cropped = h('canvas', { width: right - left + 1, height: bottom - top + 1 });
  cropped.getContext('2d').drawImage(canvas, left, top, cropped.width, cropped.height, 0, 0, cropped.width, cropped.height);
  return cropped.toDataURL('image/png');
}

// מיקום כל פריט באחוזים: [שמאל, למעלה, רוחב, גובה, שכבה]
export function layout(slots) {
  const short = slots.bottom?.category === 'bottom_short';
  const outer = Boolean(slots.outerwear);
  const places = {
    outerwear: [1, 3, 55, 48, 3],
    top: outer ? [44, 2, 54, 44, 2] : [17, 2, 66, 48, 2],
    under: outer ? [50, 8, 49, 46, 1] : [30, 7, 66, 48, 1],
    bottom: short ? [10, 50, 54, 38, 1] : [12, 43, 52, 56, 1],
    shoes: [60, 75, 39, 23, 4],
    hat: [68, 49, 29, 17, 4],
    accessory: [62, 65, 36, 10, 4],
    scarf: [2, 52, 20, 36, 4],
  };
  return Object.entries(places).filter(([slot]) => slots[slot]).map(([slot, box]) => ({ item: slots[slot], slot, box }));
}

export function lookbook(slots) {
  return h('div', { class: 'lookbook' }, layout(slots).map(({ item, slot, box: [x, y, w, hgt, z] }) => {
    const img = picture(item);
    img.style.cssText = `left:${x}%;top:${y}%;width:${w}%;height:${hgt}%;z-index:${z}`;
    img.className = `on-${slot}`;
    if (item.imageUrl) {
      if (!cache.has(item.imageUrl)) cache.set(item.imageUrl, cutout(item.imageUrl).catch(() => null));
      cache.get(item.imageUrl).then((cut) => { if (cut) img.src = cut; else img.classList.add('flat'); });
    }
    return img;
  }));
}
