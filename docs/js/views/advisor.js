import { CATEGORIES, COLORS } from '../constants.js';
import { nearestColor } from '../engine/color.js';
import { api, show, h, picture, select, field, toast, readImage, shadeFromCanvas } from '../ui.js';

const EXAMPLES = [
  'נוסע ל-4 ימים עם תיק גב, 5 לוקים, כנס אחד ושני ערבים, 18 מעלות',
  'אילו גוונים ישלימו לי את הארון?',
  'מה חסר לי בארון?',
  'אני רוצה לקנות חולצה, מה כדאי?',
];
const saved = JSON.parse(localStorage.getItem('advisor') ?? '[]');
let history = saved;
const remember = (entry) => {
  history = [...history, entry].slice(-6);
  localStorage.setItem('advisor', JSON.stringify(history));
};

export async function advisorView(root) {
  const items = await api('GET', 'items');
  const byId = (id) => items.find((i) => i.id === id);
  const thumbs = (ids) => h('div', { class: 'thumbs' }, ids.map(byId).filter(Boolean).map((i) => h('figure', {}, picture(i), h('figcaption', {}, i.name))));

  function answer(a) {
    if (a.type === 'text') return h('p', { class: 'bubble app' }, a.text);
    if (a.type === 'trip') {
      return h('article', { class: 'answer' }, h('h2', {}, a.title), h('h3', {}, `לארוז (${a.total} פריטים)`),
        a.list.map((g) => h('div', {}, h('p', { class: 'muted small' }, g.label), thumbs(g.ids))),
        h('h3', {}, 'מה לובשים מתי'),
        a.plan.map((p, i) => h('div', {}, h('p', { class: 'small' }, h('b', {}, `לוק ${i + 1}: `), p.ids.length ? p.event : `${p.event}: לא מצאתי לוק מתאים`), thumbs(p.ids))),
        a.notes.map((n) => h('p', { class: 'muted small' }, n)));
    }
    return h('article', { class: 'answer' }, h('h2', {}, a.title), a.notes.map((n) => h('p', { class: 'small' }, n)),
      a.groups.map((g) => h('div', {}, h('h3', {}, g.title), !g.options.length && h('p', { class: 'muted small' }, 'לא מצאתי אפשרות מתאימה.'),
        g.options.map((o) => h('div', { class: 'option' }, o.label && h('p', {}, (o.hex || o.color) && h('i', { class: 'swatch big-swatch', style: `background:${o.hex ?? COLORS[o.color].hex}` }), ' ', h('b', {}, o.label), ` · ${o.detail}`), thumbs(o.ids))))));
  }

  const log = h('div', { class: 'log' });
  const draw = () => {
    show(log, history.flatMap((e) => [h('p', { class: 'bubble me' }, e.question), answer(e.answer)]));
    log.lastElementChild?.previousElementSibling?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  const input = h('textarea', { rows: 2, maxLength: 400, placeholder: 'לכמה ימים, איזה תיק, איזה מזג אוויר ואילו אירועים. או: מה חסר לי?' });
  const send = async (question) => {
    try {
      remember({ question, answer: await api('POST', 'advise', { message: question }) });
      input.value = '';
      draw();
    } catch (error) { toast(error.message); }
  };

  // "לקנות או לא": צילום של פריט בחנות
  const category = select('category', CATEGORIES, 'top_short', []);
  const file = h('input', { type: 'file', accept: 'image/*', onchange: async () => {
    try {
      const shade = shadeFromCanvas((await readImage(file.files[0])).canvas);
      if (!shade) throw new Error('לא הצלחתי לזהות את הצבע בתמונה');
      const color = nearestColor(shade);
      remember({ question: `לקנות את זה? (${CATEGORIES[category.value]})`, answer: await api('POST', 'verdict', { category: category.value, primaryColor: color, shadeHex: shade }) });
      file.value = '';
      draw();
    } catch (error) { toast(error.message); }
  } });

  show(root, h('div', { class: 'page-head' }, h('h1', {}, 'יועצת'),
    history.length > 0 && h('button', { class: 'ghost', onclick: () => { history = []; localStorage.removeItem('advisor'); advisorView(root); } }, 'ניקוי')),
  h('div', { class: 'chips' }, EXAMPLES.map((ex) => h('button', { type: 'button', class: 'chip', onclick: () => { input.value = ex; input.focus(); } }, ex))),
  h('details', { class: 'buy' }, h('summary', {}, '📷 בחנות: לקנות או לא?'), field('מה זה', category), field('צילום על רקע אחיד', file)),
  log,
  h('form', { class: 'ask', onsubmit: (e) => { e.preventDefault(); if (input.value.trim()) send(input.value.trim()); } }, input, h('button', { class: 'primary', type: 'submit' }, 'שליחה')));
  draw();
}
