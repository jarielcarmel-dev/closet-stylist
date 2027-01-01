import { CATEGORIES, WEIGHTS, FITS, STATUSES, FORMALITY, COLORS, categoryName, guessType, PATTERNS, patternOf, isBold, VERSION } from '../constants.js';
import { nearestColor } from '../engine/color.js';
import { capture } from '../camera.js';
import { DEFAULT_HEM } from '../on-me.js';
import { api, show, h, picture, select, field, toast, openDialog, dialog, readImage, shadeFromCanvas, shadeFromUrl } from '../ui.js';

const filters = { category: '', status: '', q: '' };

export async function closetView(root) {
  let items = await api('GET', 'items');
  let custom = await api('GET', 'categories');
  const failed = new Map();
  // הרשימה לבחירה: המובנות, ואחריהן האישיות (עם קידומת כדי להבדיל)
  const categoryOptions = () => ({ ...CATEGORIES, ...Object.fromEntries(custom.map((c) => [`custom:${c.name}`, `${c.name} (${CATEGORIES[c.base]})`])) });
  const valueOf = (item) => (item.customCategory ? `custom:${item.customCategory}` : item.category);
  const grid = h('div', { class: 'grid' });
  const count = h('p', { class: 'muted' });
  const refresh = async () => { items = await api('GET', 'items'); draw(); };

  function draw() {
    const shown = items.filter((i) =>
      (!filters.category || valueOf(i) === filters.category)
      && (filters.status ? i.status === filters.status : i.status !== 'archived')
      && i.name.includes(filters.q));
    count.textContent = `${shown.length} פריטים מוצגים · גרסה ${VERSION}`;
    grid.replaceChildren(...shown.map((item) => card(item)));
    if (!shown.length) grid.append(h('p', { class: 'empty' }, 'אין פריטים להצגה.'));
  }

  function card(item) {
    const setStatus = async (status) => { await api('PUT', `items/${item.id}`, { status }); await refresh(); };
    return h('article', { class: `card ${item.status}` },
      h('button', { class: 'thumb', 'aria-label': `עריכת ${item.name}`, onclick: () => edit(item) }, picture(item)),
      h('h3', {}, item.name),
      item.imageUrl && h('p', { class: 'small shade' }, item.shadeHex
        ? ['גוון שזוהה: ', h('i', { class: 'swatch big-swatch', style: `background:${item.shadeHex}` })]
        : failed.get(item.id) ? `הגוון לא זוהה: ${failed.get(item.id)}` : 'מזהה גוון…'),
      h('p', { class: 'muted small' }, `${categoryName(item)} · ${COLORS[item.primaryColor].he} · נלבש ${item.wearCount} פעמים`),
      isBold(item) && h('span', { class: 'badge' }, 'בולט'),
      item.status !== 'available' && h('span', { class: 'badge' }, STATUSES[item.status]),
      h('div', { class: 'row' },
        item.status === 'archived'
          ? h('button', { class: 'ghost', onclick: () => setStatus('available') }, 'החזרה לארון')
          : null,
        h('button', { class: 'ghost', onclick: () => edit(item) }, 'עריכה')));
  }

  function edit(item = null) {
    const v = item ?? { category: 'top_short', primaryColor: 'white', fabricWeight: 'medium', fitOnBody: 'regular', formality: 2, status: 'available' };
    const newCategory = h('div', { class: 'form span', hidden: true },
      field('שם הקטגוריה החדשה', h('input', { name: 'newName', maxLength: 30, placeholder: 'למשל: כובע' })),
      field('לאיזה סוג היא שייכת', select('newBase', CATEGORIES, '', [['', 'בחר סוג…']])));
    // הסוג המובנה שמאחורי הבחירה, לפיו המנוע יודע איפה ללבוש את הפריט
    const baseOf = (value) => (value === 'new' ? form.elements.newBase.value
      : value.startsWith('custom:') ? custom.find((c) => `custom:${c.name}` === value)?.base : value);
    // הסוג נבחר לפי השם, כל עוד לא בחרו ידנית
    let pickedByHand = false;
    newCategory.querySelector('select').addEventListener('change', () => { pickedByHand = true; });
    newCategory.querySelector('input').addEventListener('input', (e) => {
      if (pickedByHand) return;
      newCategory.querySelector('select').value = guessType(e.target.value);
      sync();
    });
    const file = (name) => h('input', { type: 'file', name, accept: 'image/*' });
    const submit = h('button', { class: 'primary', type: 'submit' }, 'שמירה');

    // צילום עליי: מהמצלמה עם מדריך, או מהגלריה. קו הסיום נגרר לפי אורך הפריט
    let worn = item?.onBodyImageUrl ?? null;
    const preview = h('img', { alt: 'צילום עליי' });
    const line = h('div', { class: 'hem-line' });
    const frame = h('div', { class: 'hem-frame' }, preview, line);
    const hem = h('input', { type: 'range', name: 'hemY', min: 0.3, max: 0.95, step: 0.005, value: item?.hemY ?? DEFAULT_HEM[v.category] ?? 0.52, dir: 'ltr' });
    const hemField = field('איפה הפריט נגמר (גרור עד שהקו על השוליים)', hem);
    const fileInput = file('onBody');
    const sync = () => {
      newCategory.hidden = form.elements.category.value !== 'new';
      const hasHem = baseOf(form.elements.category.value) in DEFAULT_HEM;
      frame.hidden = !worn;
      hemField.hidden = !worn || !hasHem;
      line.hidden = !hasHem;
      if (worn) preview.src = worn;
      line.style.top = `${hem.value * 100}%`;
    };
    const shootButton = h('button', { class: 'ghost', type: 'button', onclick: async () => {
      const profile = await api('GET', 'profile');
      const shot = await capture({ ghost: profile.referenceImageUrl });
      if (shot) { worn = shot; fileInput.value = ''; sync(); }
    } }, '📷 צילום עם מדריך');
    hem.addEventListener('input', sync);
    fileInput.addEventListener('change', async () => {
      try { if (fileInput.files[0]) { worn = (await readImage(fileInput.files[0])).dataUrl; sync(); } } catch (error) { toast(error.message); }
    });
    const form = h('form', { class: 'form' },
      field('שם הפריט', h('input', { name: 'name', value: v.name ?? '', required: true, maxLength: 80 })),
      field('קטגוריה', select('category', { ...categoryOptions(), new: '+ קטגוריה חדשה…' }, valueOf(v))),
      newCategory,
      field('צבע ראשי', select('primaryColor', COLORS, v.primaryColor)),
      field('דוגמה', select('pattern', PATTERNS, patternOf(v))),
      h('label', { class: 'chip check span' }, h('input', { type: 'checkbox', name: 'bold', checked: isBold(v) }), 'פריט בולט (נוכחות חזקה)'),
      field('צבע משני', select('secondaryColor', COLORS, v.secondaryColor, [['', 'ללא']])),
      field('משקל בד', select('fabricWeight', WEIGHTS, v.fabricWeight)),
      field('איך זה יושב עליך', select('fitOnBody', FITS, v.fitOnBody)),
      field('רשמיות', select('formality', FORMALITY, v.formality)),
      field('סטטוס', select('status', STATUSES, v.status)),
      field('תמונת הפריט (עדיף על רקע לבן)', file('image')),
      h('div', { class: 'span worn' }, field('תמונה עליך (לא חובה)', fileInput), shootButton, frame, hemField),
      h('div', { class: 'row span' }, submit,
        item && h('button', { class: 'danger', type: 'button', onclick: async () => {
          if (!confirm(`למחוק לצמיתות את "${item.name}"? אפשר במקום זה להעביר לארכיון.`)) return;
          await api('DELETE', `items/${item.id}`);
          dialog().close();
          await refresh();
        } }, 'מחיקה')));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      submit.disabled = true;
      try {
        const data = Object.fromEntries(new FormData(form));
        const { image } = data;
        data.bold = Boolean(data.bold);
        if (data.category === 'new') {
          const created = await api('POST', 'categories', { name: data.newName, base: data.newBase });
          custom = await api('GET', 'categories');
          data.category = `custom:${created.name}`;
        }
        data.customCategory = data.category.startsWith('custom:') ? data.category.slice(7) : null;
        data.category = baseOf(data.category);
        delete data.newName;
        delete data.newBase;
        delete data.image;
        delete data.onBody;
        const picked = image.size ? await readImage(image) : null;
        data.imageUrl = picked ? picked.dataUrl : item?.imageUrl ?? null;
        data.shadeHex = picked ? shadeFromCanvas(picked.canvas) : item?.shadeHex ?? (data.imageUrl && await shadeFromUrl(data.imageUrl));
        data.onBodyImageUrl = worn;
        data.hemY = worn && data.category in DEFAULT_HEM ? hem.value : null;
        // אם נבחר ידנית צבע אחר מזה שזוהה, הגוון הולך אחרי הבחירה
        const changedByHand = item ? data.primaryColor !== item.primaryColor && !picked : data.shadeHex && nearestColor(data.shadeHex) !== data.primaryColor;
        // רק ל"שחור" ו"לבן" הגוון הולך אחרי הבחירה (תאורה מטעה בהם). בשאר הצבעים הגוון שנמדד מדויק מהשם
        if (changedByHand && data.shadeHex && ['black', 'white'].includes(data.primaryColor)) data.shadeHex = COLORS[data.primaryColor].hex;
        await api(item ? 'PUT' : 'POST', item ? `items/${item.id}` : 'items', data);
        dialog().close();
        toast('נשמר');
        await closetView(root);
      } catch (error) {
        toast(error.message);
        submit.disabled = false;
      }
    });
    // אחרי בחירת תמונה מציעים צבע. אפשר לשנות ידנית
    form.elements.image.addEventListener('change', async () => {
      const [picked] = form.elements.image.files;
      if (!picked) return;
      try {
        const shade = shadeFromCanvas((await readImage(picked)).canvas);
        if (!shade) return;
        const color = nearestColor(shade);
        form.elements.primaryColor.value = color;
        toast(`זיהיתי ${COLORS[color].he}. אפשר לשנות`);
      } catch (error) { toast(error.message); }
    });
    for (const name of ['category', 'newBase']) {
      form.elements[name].addEventListener('change', () => { hem.value = DEFAULT_HEM[baseOf(form.elements.category.value)] ?? 0.52; sync(); });
    }
    openDialog(item ? 'עריכת פריט' : 'פריט חדש', form);
    sync();
  }

  const search = h('input', { type: 'search', placeholder: 'חיפוש לפי שם', value: filters.q, oninput: (e) => { filters.q = e.target.value; draw(); } });
  const category = select('category', categoryOptions(), filters.category, [['', 'כל הקטגוריות']]);
  const status = select('status', STATUSES, filters.status, [['', 'בארון']]);
  category.addEventListener('change', () => { filters.category = category.value; draw(); });
  status.addEventListener('change', () => { filters.status = status.value; draw(); });

  const removeCategory = async (name) => {
    if (!confirm(`להסיר את הקטגוריה "${name}"? הפריטים שבה יישארו בארון.`)) return;
    await api('DELETE', 'categories', { name });
    filters.category = '';
    await closetView(root);
  };

  show(root,
    h('div', { class: 'page-head' }, h('h1', {}, 'הארון שלי'),
      h('button', { class: 'primary', onclick: () => edit() }, '+ פריט חדש')),
    h('div', { class: 'toolbar' }, search, category, status),
    custom.length > 0 && h('div', { class: 'categories' }, h('span', { class: 'muted small' }, 'הקטגוריות שלי, ואיפה לובשים אותן:'),
      custom.map((c) => {
        const type = select('type', CATEGORIES, c.base);
        type.setAttribute('aria-label', `סוג הקטגוריה ${c.name}`);
        type.addEventListener('change', async () => {
          await api('POST', 'categories', { name: c.name, base: type.value });
          toast('עודכן');
          await closetView(root);
        });
        return h('div', { class: 'category-row' }, h('b', {}, c.name), type,
          h('button', { class: 'icon', 'aria-label': `הסרת הקטגוריה ${c.name}`, onclick: () => removeCategory(c.name) }, '✕'));
      })),
    count, grid,
    items.some((i) => i.id.startsWith('demo-')) && h('p', { class: 'demo-note' }, 'יש בארון פריטי דמה להתנסות. ',
      h('button', { class: 'link', onclick: async () => {
        if (!confirm('להסיר את כל פריטי הדמה? הפריטים שהוספת לא ייפגעו.')) return;
        await api('DELETE', 'demo');
        await closetView(root);
      } }, 'הסרת פריטי הדמה')));
  draw();
  fillShades().catch((error) => toast(`זיהוי הגוון נכשל: ${error.message}`));

  // לפריטים שיש להם תמונה ועוד אין להם גוון
  async function fillShades() {
    for (const item of items.filter((i) => i.imageUrl && !i.shadeHex)) {
      try {
        const shadeHex = await shadeFromUrl(item.imageUrl);
        if (!shadeHex) throw new Error('לא נמצא בד בתמונה');
        await api('PUT', `items/${item.id}`, { shadeHex });
      } catch (error) { failed.set(item.id, error.message); }
      if (!root.isConnected) return;
      await refresh();
    }
  }
}
