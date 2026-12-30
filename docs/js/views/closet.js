import { CATEGORIES, WEIGHTS, FITS, STATUSES, FORMALITY, COLORS } from '../constants.js';
import { capture } from '../camera.js';
import { DEFAULT_HEM } from '../on-me.js';
import { api, h, picture, select, field, toast, openDialog, dialog, readImage, guessColor } from '../ui.js';

const filters = { category: '', status: '', q: '' };

export async function closetView(root) {
  let items = await api('GET', 'items');
  const grid = h('div', { class: 'grid' });
  const count = h('p', { class: 'muted' });
  const refresh = async () => { items = await api('GET', 'items'); draw(); };

  function draw() {
    const shown = items.filter((i) =>
      (!filters.category || i.category === filters.category)
      && (filters.status ? i.status === filters.status : i.status !== 'archived')
      && i.name.includes(filters.q));
    count.textContent = `${shown.length} פריטים מוצגים`;
    grid.replaceChildren(...shown.map((item) => card(item)));
    if (!shown.length) grid.append(h('p', { class: 'empty' }, 'אין פריטים להצגה.'));
  }

  function card(item) {
    const laundry = item.status === 'laundry';
    const setStatus = async (status) => { await api('PUT', `items/${item.id}`, { status }); await refresh(); };
    return h('article', { class: `card ${item.status}` },
      h('button', { class: 'thumb', 'aria-label': `עריכת ${item.name}`, onclick: () => edit(item) }, picture(item)),
      h('h3', {}, item.name),
      h('p', { class: 'muted small' }, `${CATEGORIES[item.category]} · ${COLORS[item.primaryColor].he} · נלבש ${item.wearCount} פעמים`),
      item.status !== 'available' && h('span', { class: 'badge' }, STATUSES[item.status]),
      h('div', { class: 'row' },
        item.status === 'archived'
          ? h('button', { class: 'ghost', onclick: () => setStatus('available') }, 'החזרה לארון')
          : h('button', { class: 'ghost', onclick: () => setStatus(laundry ? 'available' : 'laundry') }, laundry ? 'חזר מהכביסה' : 'לכביסה'),
        h('button', { class: 'ghost', onclick: () => edit(item) }, 'עריכה')));
  }

  function edit(item = null) {
    const v = item ?? { category: 'top_short', primaryColor: 'white', fabricWeight: 'medium', fitOnBody: 'regular', formality: 2, status: 'available' };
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
      const hasHem = form.elements.category.value in DEFAULT_HEM;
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
      field('קטגוריה', select('category', CATEGORIES, v.category)),
      field('צבע ראשי', select('primaryColor', COLORS, v.primaryColor)),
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
        delete data.image;
        delete data.onBody;
        data.imageUrl = image.size ? (await readImage(image)).dataUrl : item?.imageUrl ?? null;
        data.onBodyImageUrl = worn;
        data.hemY = worn && data.category in DEFAULT_HEM ? hem.value : null;
        await api(item ? 'PUT' : 'POST', item ? `items/${item.id}` : 'items', data);
        dialog().close();
        toast('נשמר');
        await refresh();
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
        const color = guessColor((await readImage(picked)).canvas);
        if (color) { form.elements.primaryColor.value = color; toast(`הצעתי צבע: ${COLORS[color].he}. כדאי לבדוק`); }
      } catch (error) { toast(error.message); }
    });
    form.elements.category.addEventListener('change', () => { hem.value = DEFAULT_HEM[form.elements.category.value] ?? 0.52; sync(); });
    openDialog(item ? 'עריכת פריט' : 'פריט חדש', form);
    sync();
  }

  const search = h('input', { type: 'search', placeholder: 'חיפוש לפי שם', value: filters.q, oninput: (e) => { filters.q = e.target.value; draw(); } });
  const category = select('category', CATEGORIES, filters.category, [['', 'כל הקטגוריות']]);
  const status = select('status', STATUSES, filters.status, [['', 'זמין + בכביסה']]);
  category.addEventListener('change', () => { filters.category = category.value; draw(); });
  status.addEventListener('change', () => { filters.status = status.value; draw(); });

  root.replaceChildren(
    h('div', { class: 'page-head' }, h('h1', {}, 'הארון שלי'),
      h('button', { class: 'primary', onclick: () => edit() }, '+ פריט חדש')),
    h('div', { class: 'toolbar' }, search, category, status),
    count, grid,
    items.some((i) => i.id.startsWith('demo-')) && h('p', { class: 'demo-note' }, 'יש בארון פריטי דמה להתנסות. ',
      h('button', { class: 'link', onclick: async () => {
        if (!confirm('להסיר את כל פריטי הדמה? הפריטים שהוספת לא ייפגעו.')) return;
        await api('DELETE', 'demo');
        await closetView(root);
      } }, 'הסרת פריטי הדמה')));
  draw();
}
