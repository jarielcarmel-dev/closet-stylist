// שילובים שמדריכי סטייל ממליצים עליהם: צבע המכנסיים -> צבעי חלק עליון.
// נאסף מתקצירי חיפוש (31.12.2026), בעיקר בלוגים של חנויות בגדים: כיוון כללי ולא חוק מוחלט.
// מקורות: grisfer.in, larssonandco.com, tailoraedge.com, paulbrownengland.com, myfinch.in,
// powerlook.in, unirecstore.com, studiosuits.com, westwoodhart.com, essembl.com
export const PAIRS = {
  navy: { good: ['white', 'lightblue', 'pink', 'beige', 'gray'], avoid: ['black'] },
  black: { good: ['white', 'lightblue', 'burgundy', 'green', 'navy'] },
  denim: { good: ['white', 'gray', 'navy', 'pink', 'lightblue', 'cream'] },
  beige: { good: ['navy', 'burgundy', 'black'] },
  olive: { good: ['beige', 'cream', 'green', 'lightblue'] },
  gray: { good: ['navy', 'lightblue'] },
  white: { good: ['navy', 'lightblue'] },
  burgundy: { good: ['navy', 'cream', 'pink'] },
};

export function pairingScore({ top, bottom, outerwear }) {
  const rule = PAIRS[bottom.primaryColor];
  const upper = [outerwear, top].filter(Boolean).map((i) => i.primaryColor);
  if (!rule) return { score: 0, text: null };
  if (upper.some((c) => rule.avoid?.includes(c))) return { score: -6, text: 'שילוב שמדריכי סטייל מציעים להימנע ממנו' };
  const hits = upper.filter((c) => rule.good.includes(c)).length;
  return hits ? { score: 2 + 2 * hits, text: 'שילוב שמדריכי סטייל ממליצים עליו' } : { score: 0, text: null };
}
