// שילובים שמדריכי סטייל ממליצים עליהם: צבע המכנסיים -> צבעי חלק עליון.
// נאסף מתקצירי חיפוש (31.12.2026), בעיקר בלוגים של חנויות בגדים: כיוון כללי ולא חוק מוחלט.
// מקורות: grisfer.in, larssonandco.com, tailoraedge.com, paulbrownengland.com, myfinch.in,
// powerlook.in, unirecstore.com, studiosuits.com, westwoodhart.com, essembl.com,
// hockerty.com, menswearhouse.com, pantproject.com, wdrobe.app, dunniotailor.com,
// bridesmaidforhire.com, meridianrules.com, subtlesigns.org, mensflair.com, dapperfied.com, thevou.com
// לכתום ולסגול כמכנסיים לא נמצאו המלצות, ולכן אין להם שורה
export const PAIRS = {
  navy: { good: ['white', 'lightblue', 'pink', 'beige', 'gray', 'olive', 'sage', 'camel'], avoid: ['black'] },
  black: { good: ['white', 'lightblue', 'burgundy', 'green', 'navy'] },
  denim: { good: ['white', 'gray', 'navy', 'pink', 'lightblue', 'cream', 'olive', 'rust'] },
  beige: { good: ['navy', 'burgundy', 'black', 'olive', 'sage', 'teal'] },
  camel: { good: ['navy', 'olive', 'teal'] },
  khaki: { good: ['white', 'navy', 'black', 'olive', 'brown', 'cream', 'burgundy', 'denim', 'rust', 'sage', 'lightblue'] },
  olive: { good: ['white', 'black', 'khaki', 'navy', 'lightblue', 'brown', 'beige', 'cream', 'green'] },
  gray: { good: ['navy', 'lightblue', 'camel', 'cream', 'brown'] },
  charcoal: { good: ['olive', 'sage', 'rust', 'mustard'] },
  white: { good: ['navy', 'lightblue'] },
  cream: { good: ['sage'] },
  green: { good: ['beige', 'brown', 'black', 'gray', 'cream'] },
  teal: { good: ['black'] },
  burgundy: { good: ['gray', 'black', 'white', 'navy', 'cream', 'pink'] },
  mustard: { good: ['white', 'navy', 'burgundy', 'green', 'brown', 'lightblue', 'cream', 'charcoal'], avoid: ['rust', 'orange'] },
  rust: { good: ['navy', 'cream', 'denim', 'olive', 'black', 'gray', 'charcoal'], avoid: ['mustard'] },
};

export function pairingScore({ top, bottom, outerwear }) {
  const rule = PAIRS[bottom.primaryColor];
  const upper = [outerwear, top].filter(Boolean).map((i) => i.primaryColor);
  if (!rule) return { score: 0, text: null };
  if (upper.some((c) => rule.avoid?.includes(c))) return { score: -6, text: 'שילוב שמדריכי סטייל מציעים להימנע ממנו' };
  const hits = upper.filter((c) => rule.good.includes(c)).length;
  return hits ? { score: 2 + 2 * hits, text: 'שילוב שמדריכי סטייל ממליצים עליו' } : { score: 0, text: null };
}
