import { canBeUnder, isHat, isPolo, SLOTS, FORMALITY, REJECT_REASONS, slotOf } from '../constants.js';
import { api, show, h, picture, toast, openDialog, dialog } from '../ui.js';
import { state, saveState } from '../state.js';
import { figureSvg } from '../figure.js';
import { onMeView } from '../on-me.js';
import { render as renderLook } from '../renderer.js';

let mode = 'figure';

export async function deckView(root) {
  let items = await api('GET', 'items');
  const profile = await api('GET', 'profile');
  let busy = false;
  const byId = (id) => items.find((i) => i.id === id);
  // לוק שמכיל פריט שנמחק או עבר לארכיון כבר לא רלוונטי
  state.looks = state.looks.filter((l) => l.items.every((id) => byId(id) && (state.chosen === l.id || byId(id).status === 'available')));
  state.index = Math.min(state.index, Math.max(0, state.looks.length - 1));

  const current = () => state.looks[state.index];
  const go = (step) => {
    if (!state.looks.length) return;
    state.index = (state.index + step + state.looks.length) % state.looks.length;
    draw();
  };
  const run = async (fn) => {
    if (busy) return;
    busy = true;
    try { await fn(); } catch (error) { toast(error.message); } finally { busy = false; }
  };

  const choose = () => run(async () => {
    const look = current();
    if (!look || state.chosen) return;
    await api('POST', 'wear', { itemIds: look.items });
    state.chosen = look.id;
    items = await api('GET', 'items');
    toast('מעולה. הלבישה נרשמה בארון.');
    await draw();
  });

  async function replaceItem(slot, newId) {
    const look = current();
    const ids = Object.entries(look.slots).filter(([key, id]) => id && key !== slot).map(([, id]) => id);
    if (newId) ids.push(newId);
    state.looks[state.index] = await api('POST', 'explain', { request: state.request, itemIds: ids });
    dialog().close();
    await draw();
  }

  const swap = (slot) => run(async () => {
    const look = current();
    const options = await api('POST', 'alternatives', { request: state.request, itemIds: look.items, slot });
    const removable = ['hat', 'under', 'outerwear', 'scarf', 'accessory'].includes(slot) && look.slots[slot];
    openDialog(`${look.slots[slot] ? 'החלפת' : 'הוספת'} ${SLOTS[slot]}`,
      h('p', { class: 'muted' }, 'מסודר מההתאמה הטובה ביותר לפחות טובה.'),
      h('div', { class: 'grid picker' },
        options.map((id) => h('button', { class: 'card', onclick: () => run(() => replaceItem(slot, id)) },
          h('div', { class: 'thumb' }, picture(byId(id))), h('span', {}, byId(id).name)))),
      !options.length && h('p', { class: 'empty' }, 'אין חלופות זמינות.'),
      removable && h('button', { class: 'ghost', onclick: () => run(() => replaceItem(slot, null)) }, `בלי ${SLOTS[slot]}`));
  });

  const reject = () => {
    const look = current();
    if (!look) return;
    const send = (reason, itemId) => run(async () => {
      await api('POST', 'feedback', { itemIds: look.items, reason, brief: state.request.text });
      const adj = (state.request.adjustments ??= {});
      if (reason === 'too_hot') adj.temperature = (adj.temperature ?? 0) + 4;
      if (reason === 'too_cold') adj.temperature = (adj.temperature ?? 0) - 4;
      if (reason === 'too_formal') adj.formality = (adj.formality ?? 0) - 1;
      if (reason === 'too_casual') adj.formality = (adj.formality ?? 0) + 1;
      if (reason === 'item') adj.excludeIds = [...(adj.excludeIds ?? []), itemId];
      // תיקון טמפרטורה/רשמיות/פריט משנה את כל החפיסה, אחרת מחליפים רק את הלוק שנדחה
      const reshuffle = ['too_hot', 'too_cold', 'too_formal', 'too_casual', 'item'].includes(reason);
      const shown = (reshuffle ? [look] : state.looks).map((l) => l.items.filter((id) => byId(id).category !== 'accessory'));
      const result = await api('POST', 'recommend', { request: state.request, shown });
      if (reshuffle) {
        state.looks = result.looks;
        state.index = 0;
        state.interpretation = result.brief;
      } else {
        const known = new Set(state.looks.map((l) => l.id));
        const next = result.looks.find((l) => !known.has(l.id));
        state.looks.splice(state.index, 1, ...(next ? [next] : []));
        state.index = Math.min(state.index, Math.max(0, state.looks.length - 1));
      }
      state.warnings = result.warnings;
      dialog().close();
      toast('הבנתי, עדכנתי את ההצעות.');
      await draw();
    });
    const pickItem = () => openDialog('איזה פריט?', h('div', { class: 'reasons' },
      look.items.map((id) => h('button', { class: 'ghost', onclick: () => send('item', id) }, byId(id).name))));
    openDialog('למה לא?', h('div', { class: 'reasons' }, Object.entries(REJECT_REASONS).map(([key, label]) =>
      h('button', { class: 'ghost', onclick: () => (key === 'item' ? pickItem() : send(key)) }, label))));
  };

  // מקום לשכבה תחתונה מוצג רק מתחת לחולצה קצרה, וכשיש חולצה מתאימה
  const optionalSlot = (look, slot) => ['scarf', 'accessory'].includes(slot)
    || (slot === 'outerwear' && !isPolo(byId(look.slots.top)))
    || (slot === 'hat' && items.some((i) => isHat(i) && i.status === 'available'))
    || (slot === 'under' && byId(look.slots.top).category === 'top_short' && items.some((i) => canBeUnder(i) && i.status === 'available'));

  function collage(look) {
    return h('div', { class: 'collage' }, Object.entries(SLOTS).map(([slot, label]) => {
      const item = byId(look.slots[slot]);
      const optional = optionalSlot(look, slot);
      if (['under', 'hat', 'outerwear'].includes(slot) && !item && !optional) return null;
      return h('div', { class: `piece ${slot} ${item ? '' : 'vacant'}` },
        item
          ? [picture(item),
            h('span', { class: 'piece-name' }, item.name),
            !state.chosen && h('button', { class: 'swap', onclick: () => swap(slot) }, '⇄ החלף פריט')]
          : optional && !state.chosen && h('button', { class: 'add', onclick: () => swap(slot) }, `+ ${label}`));
    }));
  }

  // הדמות, ומתחתיה הפריטים להחלפה
  function figure(look) {
    const chosenItems = Object.fromEntries(Object.entries(look.slots).map(([slot, id]) => [slot, byId(id)]));
    const art = h('div', { class: 'figure' });
    art.innerHTML = figureSvg(chosenItems, profile); // SVG שנבנה מקודי צבע וגזרה בלבד, בלי טקסט חופשי
    return h('div', {}, art, h('div', { class: 'strip' }, Object.entries(SLOTS).map(([slot, label]) => {
      const item = chosenItems[slot];
      if (!item && (state.chosen || !optionalSlot(look, slot))) return null;
      return h('button', { class: `mini ${item ? '' : 'vacant'}`, disabled: Boolean(state.chosen), onclick: () => swap(slot),
        'aria-label': item ? `החלף: ${item.name}` : `הוסף ${label}` },
        item ? picture(item) : h('b', {}, '+'), h('span', {}, item ? '⇄ החלף' : label));
    })));
  }

  // צ'אט: "בא לי מכנס כתום". ההגבלות נשמרות עד "נקי" או בריף חדש
  async function refreshLooks(request) {
    const result = await api('POST', 'recommend', { request });
    if (!result.looks.length) return false;
    Object.assign(state, { request, looks: result.looks, interpretation: result.brief, warnings: result.warnings, index: 0, chosen: null });
    return true;
  }
  const say = (from, text) => { state.chat = [...(state.chat ?? []), { from, text }].slice(-4); };

  const send = (message) => run(async () => {
    const look = current();
    const read = await api('POST', 'chat', { message, request: state.request, look: look?.slots });
    say('me', message);
    let reply = read.reply;
    if (read.changed && !(await refreshLooks(read.request))) reply = 'לא הצלחתי לבנות לוק עם הבקשה הזאת. כתוב "נקי" או נסה פריט אחר.';
    say('app', reply);
    rules = await learned();
    await draw();
  });

  const learned = async () => api('GET', 'rules');
  let rules = await learned();
  const forget = (id) => run(async () => {
    await api('DELETE', 'rules', { id });
    rules = await learned();
    await refreshLooks(state.request);
    await draw();
  });

  const unlock = (slot) => run(async () => {
    const only = { ...state.request.only };
    delete only[slot];
    await refreshLooks({ ...state.request, only });
    await draw();
  });

  function chat() {
    const input = h('input', { type: 'text', maxLength: 300, placeholder: 'בקשה או הערה: "מגפיים לא עם טרנינג"', 'aria-label': 'בקשה או הערה לסטייליסטית', enterKeyHint: 'send' });
    const locks = Object.entries(state.request.only ?? {});
    return h('section', { class: 'chat' },
      (state.chat ?? []).map((m) => h('p', { class: `bubble ${m.from}` }, m.text)),
      locks.length > 0 && h('div', { class: 'chips' }, locks.map(([slot, ids]) => h('button', { class: 'chip', onclick: () => unlock(slot) },
        `${!ids.length ? `בלי ${SLOTS[slot]}` : ids.length === 1 ? byId(ids[0])?.name ?? SLOTS[slot] : SLOTS[slot]} ✕`))),
      h('form', { onsubmit: (e) => { e.preventDefault(); if (input.value.trim()) send(input.value.trim()); } },
        input, h('button', { class: 'primary', type: 'submit' }, 'שליחה')),
      rules.length > 0 && h('details', { class: 'rules' }, h('summary', {}, `החוקים שלימדת אותי (${rules.length})`),
        rules.map((r) => h('div', { class: 'rule' }, h('span', {}, r.summary),
          h('button', { class: 'icon', type: 'button', 'aria-label': `ביטול החוק ${r.summary}`, onclick: () => forget(r.id) }, '✕')))));
  }

  async function draw() {
    saveState();
    const look = current();
    const b = state.interpretation;
    if (!look) {
      show(root, h('div', { class: 'hero' }, h('h1', {}, 'אין כרגע לוקים להצגה'),
        state.warnings.map((w) => h('p', {}, w)), h('a', { class: 'button primary', href: '#brief' }, 'לבריף חדש')));
      return;
    }
    const chosen = state.chosen === look.id;
    const render = await renderLook({ items: look.items.map(byId), profile });
    if (current() !== look) return;
    const slotItems = () => Object.fromEntries(Object.entries(look.slots).map(([slot, id]) => [slot, byId(id)]));
    show(root,
      h('div', { class: 'chips summary' },
        [b.occasion, FORMALITY[Math.round(b.formality)], `${Math.round(b.temperature)}° (${b.temperatureSource})`,
          state.request.adjustments?.temperature && `הלבשה ${state.request.adjustments.temperature < 0 ? 'חמה' : 'קלה'} יותר, לפי הדחייה`,
          b.outdoor && 'בחוץ', b.sitting && 'בישיבה', b.windy && 'רוח', b.rain && 'גשם', b.evening && 'ערב']
          .filter(Boolean).map((t) => h('span', { class: 'chip static' }, t)),
        h('a', { href: '#brief' }, 'שינוי הבריף')),
      state.warnings.map((w) => h('p', { class: 'warning' }, w)),
      chat(),
      h('div', { class: 'deck' },
        h('button', { class: 'arrow', 'aria-label': 'הלוק הקודם', onclick: () => go(-1) }, '→'),
        h('section', { class: `look ${chosen ? 'chosen' : ''}` },
          h('div', { class: 'stage' },
            h('div', { class: 'tabs' }, [['figure', 'על דמות'], ['me', 'עליי'], ['pieces', 'הפריטים']].map(([key, label]) =>
              h('button', { class: mode === key ? 'on' : '', onclick: () => { mode = key; draw(); } }, label))),
            render.type === 'image' ? h('img', { class: 'rendered', src: render.imageUrl, alt: 'הדמיית הלוק' })
              : mode === 'figure' ? figure(look) : mode === 'me' ? onMeView(slotItems()) : collage(look)),
          h('aside', {},
            h('p', { class: 'muted' }, `לוק ${state.index + 1} מתוך ${state.looks.length} · מהמתאים ביותר והלאה`),
            h('h2', {}, `${byId(look.slots.top).name} + ${byId(look.slots.bottom).name}`),
            [['התאמה לבריף', 'brief'], ['צבעים', 'colors'], ['איזון גזרות', 'fit'], ['מזג אוויר', 'weather']]
              .map(([title, key]) => h('div', { class: 'why' }, h('h3', {}, title), h('p', {}, look.explanation[key]))),
            h('div', { class: 'actions' },
              h('button', { class: 'primary', disabled: Boolean(state.chosen), onclick: choose },
                chosen ? '✓ נבחר להיום' : 'בחרתי לוק'),
              !state.chosen && h('button', { class: 'ghost', onclick: reject }, 'דחה')),
            h('details', {}, h('summary', {}, 'JSON'), h('pre', { dir: 'ltr' }, JSON.stringify(look, null, 2))))),
        h('button', { class: 'arrow', 'aria-label': 'הלוק הבא', onclick: () => go(1) }, '←')),
      state.looks.length <= 8 && h('div', { class: 'dots' }, state.looks.map((l, i) => h('button', {
        class: i === state.index ? 'on' : '', 'aria-label': `לוק ${i + 1}`, onclick: () => { state.index = i; draw(); },
      }))),
      h('p', { class: 'muted small center' }, 'אפשר להחליק באצבע · מקלדת: ← לוק הבא · → קודם · Enter בחירה · X דחייה'));
  }

  // בעמוד בעברית "הבא" הוא חץ שמאלה
  const onKey = (e) => {
    if (dialog().open || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,textarea,select')) return;
    if (e.key === 'ArrowLeft') go(1);
    else if (e.key === 'ArrowRight') go(-1);
    else if (e.key === 'Enter' && !e.target.closest('button,a,summary')) choose();
    else if (e.code === 'KeyX' && !state.chosen) reject();
    else return;
    e.preventDefault();
  };
  // החלקה באצבע: בעברית החלקה ימינה מביאה את הבא
  let start = null;
  root.addEventListener('touchstart', (e) => { start = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
  root.addEventListener('touchend', (e) => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) go(dx > 0 ? 1 : -1);
  }, { passive: true });
  document.addEventListener('keydown', onKey);
  await draw();
  return () => document.removeEventListener('keydown', onKey);
}
