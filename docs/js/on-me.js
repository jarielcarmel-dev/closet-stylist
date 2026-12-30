// הרכבת תמונה מצילומים אחידים: מכנסיים בבסיס, נעליים מלמטה, חולצה וז'קט עד קו הסיום שלהם
import { h } from './ui.js';

export const DEFAULT_HEM = { top_short: 0.52, top_long: 0.52, outerwear: 0.56 };
const SHOES_FROM = 0.88;

export function layersFor({ bottom, shoes, top, outerwear }) {
  const hem = (item) => item.hemY ?? DEFAULT_HEM[item.category];
  return [
    bottom && { item: bottom, from: 0, to: 1 },
    shoes && { item: shoes, from: SHOES_FROM, to: 1 },
    top && { item: top, from: 0, to: hem(top) },
    outerwear && { item: outerwear, from: 0, to: hem(outerwear) },
  ].filter((layer) => layer?.item.onBodyImageUrl);
}

export function onMeView(look) {
  const missing = [look.top, look.bottom, look.shoes, look.outerwear].filter((i) => i && !i.onBodyImageUrl).map((i) => i.name);
  if (!look.top?.onBodyImageUrl || !look.bottom?.onBodyImageUrl) {
    return h('p', { class: 'empty' }, `כדי להרכיב תמונה צריך צילום "עליי" לחולצה ולמכנסיים. חסר: ${missing.join(', ')}.`);
  }
  return h('div', {},
    h('div', { class: 'composite' }, layersFor(look).map(({ item, from, to }) => {
      const img = h('img', { src: item.onBodyImageUrl, alt: item.name });
      img.style.clipPath = `inset(${from * 100}% 0 ${(1 - to) * 100}% 0)`;
      return img;
    })),
    missing.length > 0 && h('p', { class: 'muted small center' }, `בלי צילום עליי: ${missing.join(', ')}`));
}
