import { cloud, syncNow, syncStatus } from '../backend.js';
import { BUILDS, FITS } from '../constants.js';
import { capture } from '../camera.js';
import { api, show, h, field, select, toast, readImage } from '../ui.js';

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
    h('p', { class: 'muted small' }, 'עותק לקובץ, בנוסף לענן.'),
    h('button', { class: 'ghost', type: 'button', onclick: save }, 'שמירת גיבוי'),
    h('label', { class: 'field' }, h('span', {}, 'טעינה מקובץ (מוסיף ומעדכן פריטים)'), input));
}

// כניסה לענן ומצב הסנכרון
function cloudBox(root) {
  const box = h('section', { class: 'backup' });
  const draw = async () => {
    const me = await cloud.session().catch(() => null);
    const title = h('h2', {}, 'ענן');
    if (me) {
      return show(box, title,
        h('p', { class: 'muted small' }, `מחובר: ${me.user.email}`),
        h('p', { class: 'muted small' }, syncStatus.busy ? 'מסנכרן… בפעם הראשונה זה יכול לקחת כמה דקות. השאר את האפליקציה פתוחה' : syncStatus.error ? `⚠ ${syncStatus.error}` : syncStatus.at ? `✓ מסונכרן (${syncStatus.at.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })})` : 'מסנכרן…'),
        h('div', { class: 'row' },
          h('button', { class: 'ghost', type: 'button', onclick: syncNow }, 'סנכרון עכשיו'),
          h('button', { class: 'ghost', type: 'button', onclick: async () => { await cloud.signOut(); draw(); } }, 'יציאה')));
    }
    const email = h('input', { type: 'email', autocomplete: 'email', required: true, dir: 'ltr' });
    const password = h('input', { type: 'password', autocomplete: 'current-password', required: true, minLength: 8, dir: 'ltr' });
    const run = async (fn) => {
      if (!email.reportValidity() || !password.reportValidity()) return;
      try { await fn(); } catch (error) { toast(error.message); }
    };
    const form = h('form', { class: 'form' },
      field('מייל', email), field('סיסמה (8 תווים לפחות)', password),
      h('div', { class: 'row span' },
        h('button', { class: 'primary', type: 'submit' }, 'כניסה'),
        h('button', { class: 'ghost', type: 'button', onclick: () => run(async () => {
          await cloud.signUp(email.value, password.value);
          toast('נשלח מייל אישור. לוחצים על הקישור וחוזרים לכאן להיכנס');
        }) }, 'יצירת חשבון')));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      run(async () => { await cloud.signIn(email.value, password.value); await draw(); await syncNow(); });
    });
    show(box, title, h('p', { class: 'muted small' }, 'אחרי כניסה הארון והתמונות נשמרים גם בענן, באופן אוטומטי.'), form);
  };
  syncStatus.listener = () => { if (box.isConnected) draw(); };
  draw();
  return box;
}

export async function profileView(root) {
  const p = await api('GET', 'profile');
  const checks = (name, selected) => h('div', { class: 'chips' }, Object.entries(FITS).map(([k, label]) =>
    h('label', { class: 'chip check' }, h('input', { type: 'checkbox', name, value: k, checked: selected.includes(k) }), label)));
  const form = h('form', { class: 'form' },
    field('גובה (ס״מ)', h('input', { type: 'number', name: 'heightCm', min: 100, max: 250, value: p.heightCm ?? '' })),
    field('מבנה גוף', select('build', BUILDS, p.build, [['', 'לא צוין']])),
    h('label', { class: 'chip check span' }, h('input', { type: 'checkbox', name: 'preferShortsLong', checked: p.preferShortsLong !== false }),
      'אני מעדיף מכנס קצר עם עליון ארוך, על פני חולצה קצרה עם מכנס ארוך'),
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
        preferShortsLong: data.has('preferShortsLong'),
        preferredFits: data.getAll('preferredFits'),
        avoidedFits: data.getAll('avoidedFits'),
        referenceImageUrl: reference.size ? (await readImage(reference)).dataUrl : p.referenceImageUrl,
      });
      toast('הפרופיל נשמר');
      await profileView(root);
    } catch (error) { toast(error.message); }
  });
  show(root, h('div', { class: 'page-head' }, h('h1', {}, 'הפרופיל שלי')),
    h('p', { class: 'muted' }, 'העדפות הגזרה משפיעות על הדירוג. גובה ומבנה משפיעים על הדמות בהדמיה.'), form, cloudBox(root), backupBox(root));
}
