import { BUILDS, FITS } from '../constants.js';
import { capture } from '../camera.js';
import { api, h, field, select, toast, readImage } from '../ui.js';

// הנתונים נמצאים רק במכשיר הזה, לכן גיבוי לקובץ חשוב
function backupBox(root) {
  const save = async () => {
    const data = await api('GET', 'backup');
    const file = new File([JSON.stringify(data)], `closet-backup-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {});
    const link = h('a', { href: URL.createObjectURL(file), download: file.name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  const input = h('input', { type: 'file', accept: '.json,application/json', onchange: async () => {
    try {
      const { count } = await api('POST', 'backup', JSON.parse(await input.files[0].text()));
      toast(`נטענו ${count} פריטים`);
      await profileView(root);
    } catch (error) { toast(error instanceof SyntaxError ? 'הקובץ לא תקין' : error.message); }
  } });
  return h('section', { class: 'backup' }, h('h2', {}, 'גיבוי'),
    h('p', { class: 'muted small' }, 'הארון והתמונות שמורים רק במכשיר הזה. מומלץ לשמור גיבוי אחרי שמוסיפים בגדים.'),
    h('button', { class: 'ghost', type: 'button', onclick: save }, 'שמירת גיבוי'),
    h('label', { class: 'field' }, h('span', {}, 'טעינה מקובץ (מוסיף ומעדכן פריטים)'), input));
}

export async function profileView(root) {
  const p = await api('GET', 'profile');
  const checks = (name, selected) => h('div', { class: 'chips' }, Object.entries(FITS).map(([k, label]) =>
    h('label', { class: 'chip check' }, h('input', { type: 'checkbox', name, value: k, checked: selected.includes(k) }), label)));
  const form = h('form', { class: 'form' },
    field('גובה (ס״מ)', h('input', { type: 'number', name: 'heightCm', min: 100, max: 250, value: p.heightCm ?? '' })),
    field('מבנה גוף', select('build', BUILDS, p.build, [['', 'לא צוין']])),
    h('fieldset', { class: 'span' }, h('legend', {}, 'גזרות שאני אוהב'), checks('preferredFits', p.preferredFits)),
    h('fieldset', { class: 'span' }, h('legend', {}, 'גזרות להימנע מהן'), checks('avoidedFits', p.avoidedFits)),
    h('label', { class: 'field span' }, h('span', {}, 'הערות'), h('textarea', { name: 'notes', rows: 3, maxLength: 500, value: p.notes })),
    field('תמונת ייחוס (גוף מלא)', h('input', { type: 'file', name: 'reference', accept: 'image/*' })),
    h('button', { class: 'ghost', type: 'button', onclick: async () => {
      const shot = await capture();
      if (!shot) return;
      try {
        await api('PUT', 'profile', { ...p, referenceImageUrl: shot });
        toast('תמונת הייחוס נשמרה. היא תופיע כצל בצילומים הבאים');
        await profileView(root);
      } catch (error) { toast(error.message); }
    } }, '📷 צילום ייחוס עם מדריך'),
    p.referenceImageUrl && h('img', { class: 'reference', src: p.referenceImageUrl, alt: 'תמונת ייחוס' }),
    h('div', { class: 'row span' }, h('button', { class: 'primary', type: 'submit' }, 'שמירה')));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const data = new FormData(form);
      const reference = data.get('reference');
      await api('PUT', 'profile', {
        heightCm: data.get('heightCm'),
        build: data.get('build'),
        notes: data.get('notes'),
        preferredFits: data.getAll('preferredFits'),
        avoidedFits: data.getAll('avoidedFits'),
        referenceImageUrl: reference.size ? (await readImage(reference)).dataUrl : p.referenceImageUrl,
      });
      toast('הפרופיל נשמר');
      await profileView(root);
    } catch (error) { toast(error.message); }
  });
  root.replaceChildren(h('div', { class: 'page-head' }, h('h1', {}, 'הפרופיל שלי')),
    h('p', { class: 'muted' }, 'העדפות הגזרה משפיעות על הדירוג. גובה ומבנה משפיעים על הדמות בהדמיה.'), form, backupBox(root));
}
