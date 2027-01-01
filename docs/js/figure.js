// דמות מאוירת שלבושה בצבעי הלוק. הגזרה משפיעה על הרוחב. זו לא תמונה שלך
import { COLORS, isMixed, patternOf } from './constants.js';

const WIDTH = { slim: 0.9, tailored: 0.95, regular: 1, cropped: 1.02, relaxed: 1.15, oversized: 1.3 };
const BUILD = { slim: 0.92, average: 1, athletic: 1.05, broad: 1.12, heavy: 1.18 };
const SKIN = '#d8b59a';
const color = (item, key = 'primaryColor') => (key === 'primaryColor' && item?.shadeHex) || COLORS[item?.[key]]?.hex;
const shape = (d, fill) => `<path d="${d}" fill="${fill}" stroke="#00000040" stroke-width="1.2" stroke-linejoin="round"/>`;
const both = (markup) => `${markup}<g transform="matrix(-1 0 0 1 200 0)">${markup}</g>`; // שיקוף לצד השני

export function figureSvg({ hat, top, under, bottom, shoes, outerwear, scarf, accessory }, profile = {}) {
  // פסים ומשבצות מצוירים כמילוי על הבגד
  const defs = [];
  const fill = (item) => {
    if (!isMixed(item)) return color(item);
    // לא הגוון שנמדד: בפריט עם דוגמה הוא של אחד הפסים בלבד
    const base = COLORS[item.primaryColor].hex;
    const line = color(item, 'secondaryColor') ?? COLORS[item.primaryColor === 'white' ? 'black' : 'white'].hex;
    const id = `p${defs.length}`;
    const cross = patternOf(item) === 'checks' ? `<rect width="8" height="2" fill="${line}" opacity=".8"/>` : '';
    defs.push(`<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="${base}"/><rect width="2" height="8" fill="${line}"/>${cross}</pattern>`);
    return `url(#${id})`;
  };
  const b = BUILD[profile.build] ?? 1;
  const w = (item, base) => base * b * (WIDTH[item?.fitOnBody] ?? 1);
  const sleeve = (item, half, long, pad, paint) => {
    const x = 100 - half;
    const end = long ? 212 : 144;
    const wide = 15 * (WIDTH[item.fitOnBody] ?? 1) + pad;
    return shape(`M${x + 6} 82 L${x - wide + 4} 98 L${x - wide - (long ? 6 : 1)} ${end} L${x - (long ? 8 : 2)} ${end + 2} L${x + 4} 124 Z`, paint);
  };
  const torso = (item, half, hem) => `M${100 - half} 90 Q${100 - half + 4} 80 86 77 Q100 92 114 77 Q${100 + half - 4} 80 ${100 + half} 90 L${100 + half - 2} ${hem} L${100 - half + 2} ${hem} Z`;

  const arm = `<path d="M${100 - 30 * b} 90 L${100 - 46 * b} 214" stroke="${SKIN}" stroke-width="12" stroke-linecap="round" fill="none"/>`;
  let out = both(arm)
    + `<circle cx="100" cy="44" r="24" fill="${SKIN}"/><path d="M76 42 Q78 14 100 16 Q124 16 124 42 Q112 30 100 30 Q86 30 76 42Z" fill="#4a3628"/>`
    + `<rect x="91" y="62" width="18" height="22" fill="${SKIN}"/>`;

  if (bottom) {
    const hip = w(bottom, 31);
    const leg = w(bottom, 21);
    const short = bottom.category === 'bottom_short' || /ברמודה|שורט|קצר/.test(bottom.name ?? '');
    const end = short ? 282 : 372;
    if (short) out += both(`<rect x="${100 - 22 * b}" y="270" width="15" height="104" fill="${SKIN}"/>`);
    out += shape(`M${100 - hip} 194 L${100 + hip} 194 L${100 + Math.max(hip, leg + 9)} ${end} L104 ${end} L100 232 L96 ${end} L${100 - Math.max(hip, leg + 9)} ${end} Z`, fill(bottom));
  }
  if (shoes) {
    const s = color(shoes);
    out += both(shape('M66 368 L94 368 L96 392 L54 392 Q52 380 66 377 Z', s)
      + (color(shoes, 'secondaryColor') ? `<rect x="53" y="389" width="44" height="5" rx="2" fill="${color(shoes, 'secondaryColor')}"/>` : ''));
  }
  if (top) {
    const half = w(top, 33);
    const hem = top.fitOnBody === 'cropped' ? 188 : top.fitOnBody === 'oversized' ? 220 : 204;
    if (under) out += both(sleeve(under, half, true, -2, fill(under))); // שרוולי השכבה התחתונה
    out += both(sleeve(top, half, top.category === 'top_long', 0, fill(top))) + shape(torso(top, half, hem), fill(top));
  }
  if (accessory && top?.fitOnBody !== 'oversized') {
    out += `<rect x="${100 - w(bottom, 31)}" y="196" width="${2 * w(bottom, 31)}" height="7" fill="${color(accessory)}"/><rect x="95" y="195" width="10" height="9" fill="none" stroke="#b9a06a" stroke-width="2"/>`;
  }
  if (outerwear) {
    const half = w(outerwear, 37);
    const paint = fill(outerwear);
    const hem = outerwear.fitOnBody === 'cropped' ? 192 : /מעיל צמר|פרקה/.test(outerwear.name ?? '') ? 276 : 220;
    out += both(sleeve(outerwear, half, true, 2, paint)
      + shape(`M${100 - half} 90 Q${100 - half + 4} 79 87 76 L94 130 L93 ${hem} L${100 - half} ${hem} Z`, paint));
  }
  if (scarf) {
    out += shape('M82 70 Q100 86 118 70 L122 84 Q100 100 78 84 Z', color(scarf)) + shape('M104 88 L118 86 L122 160 L108 162 Z', color(scarf));
  }
  if (hat) {
    out += shape('M74 38 Q76 10 100 10 Q124 10 126 38 Z', color(hat)) + shape('M72 36 L134 36 Q136 43 128 43 L74 42 Z', color(hat));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 404" role="img" aria-label="הדמיית הלוק על דמות מאוירת"><defs>${defs.join('')}</defs>${out}</svg>`;
}
