// איור SVG לפריט בלי תמונה (משמש גם ליצירת תמונות הדמה)
import { COLORS, isHat } from './constants.js';

const SHAPES = {
  top_short: 'M70 40 L100 28 Q120 44 140 28 L170 40 L205 80 L178 102 L166 90 L166 205 L74 205 L74 90 L62 102 L35 80 Z',
  top_long: 'M70 40 L100 28 Q120 44 140 28 L170 40 L196 70 L214 196 L188 202 L166 100 L166 210 L74 210 L74 100 L52 202 L26 196 L44 70 Z',
  bottom: 'M74 22 L166 22 L180 220 L134 220 L120 86 L106 220 L60 220 Z',
  bottom_short: 'M74 60 L166 60 L180 180 L130 180 L120 112 L110 180 L60 180 Z',
  outerwear: 'M72 36 L104 24 L120 60 L136 24 L168 36 L200 70 L216 200 L188 206 L170 104 L174 220 L124 220 L120 68 L116 220 L66 220 L70 104 L52 206 L24 200 L40 70 Z',
  scarf: 'M88 24 Q120 70 152 24 L172 34 Q148 80 138 92 L152 214 L126 214 L120 112 L114 214 L88 214 L102 92 Q92 80 68 34 Z',
  shoes: 'M30 150 L32 108 L78 104 Q96 132 132 136 L196 150 Q214 156 212 174 L30 174 Z',
  hat: 'M52 146 Q54 64 120 64 Q186 64 188 146 L222 154 Q226 170 208 170 L52 164 Z',
  accessory: 'M24 104 L216 104 L216 136 L24 136 Z M150 92 L196 92 L196 148 L150 148 Z M162 104 L162 136 L184 136 L184 104 Z',
};

export function garmentSvg(item) {
  const main = COLORS[item.primaryColor]?.hex ?? '#999999';
  const accent = COLORS[item.secondaryColor]?.hex;
  const path = isHat(item) ? SHAPES.hat : SHAPES[item.category] ?? SHAPES.accessory;
  const trim = accent && !isHat(item)
    ? item.category === 'shoes'
      ? `<rect x="30" y="174" width="182" height="12" rx="6" fill="${accent}" stroke="#0002"/>`
      : item.category.startsWith('bottom')
        ? `<rect x="74" y="${item.category === 'bottom' ? 22 : 60}" width="92" height="12" fill="${accent}"/>`
        : `<rect x="117" y="48" width="6" height="150" rx="3" fill="${accent}"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><path d="${path}" fill="${main}" fill-rule="evenodd" stroke="#00000033" stroke-width="2.5" stroke-linejoin="round"/>${trim}</svg>`;
}
