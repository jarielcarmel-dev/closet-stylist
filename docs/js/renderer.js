// שכבת ההדמיה. V1 מצייר בדפדפן (דמות או קולאז').
// לחיבור מחולל חיצוני: להחזיר מכאן { type: 'image', imageUrl }. שימו לב שזה מוציא תמונות מהמכשיר
export async function render({ items }) {
  return { type: 'collage', layers: items.map((i) => i.id) };
}
