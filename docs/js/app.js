import { api, h, toast, shadeFromUrl } from './ui.js';
import { syncNow } from './backend.js';
import { briefView } from './views/brief.js';
import { deckView } from './views/deck.js';
import { closetView } from './views/closet.js';
import { profileView } from './views/profile.js';

const routes = { brief: briefView, deck: deckView, closet: closetView, profile: profileView };
const main = document.getElementById('view');
let cleanup;

async function route() {
  const name = location.hash.slice(1) in routes ? location.hash.slice(1) : 'brief';
  cleanup?.();
  cleanup = undefined;
  document.getElementById('dialog').close();
  document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('active', a.hash === `#${name}`));
  const view = h('div', { class: `view view-${name}` });
  main.replaceChildren(view);
  try {
    const done = await routes[name](view);
    if (view.isConnected) cleanup = done; else done?.();
  } catch (error) { toast(error.message); }
}
// עבודה בלי רשת (רק ב-https או localhost), ובקשה מהדפדפן לא למחוק את הנתונים
// כפתור רענון קבוע: באפליקציה במסך הבית אין כפתור כזה של הדפדפן
document.getElementById('refresh').addEventListener('click', async (e) => {
  e.currentTarget.disabled = true;
  // בודקים אם יש גרסה חדשה לפני הטעינה. בלי רשת פשוט טוענים מחדש
  await navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {});
  location.reload();
});

// עדכון אוטומטי: בודקים בכל חזרה לאפליקציה, ומרעננים כשלא באמצע טופס או צילום
const sw = navigator.serviceWorker;
if (sw) {
  let outdated = false;
  const hadVersion = Boolean(sw.controller); // בהתקנה ראשונה אין מה לרענן
  const refresh = () => { if (outdated && !document.querySelector('dialog[open]')) location.reload(); };
  sw.addEventListener('controllerchange', () => { if (hadVersion) { outdated = true; refresh(); } });
  sw.register('sw.js', { updateViaCache: 'none' }).then((registration) => {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      registration.update().catch(() => {});
      refresh();
    });
    addEventListener('hashchange', refresh);
  }).catch(() => {});
}
navigator.storage?.persist?.();
addEventListener('hashchange', route);
// לפריטים שהועלו לפני זיהוי הגוון: משלימים אותו ברקע
async function fillShades() {
  const missing = (await api('GET', 'items')).filter((i) => i.imageUrl && !i.shadeHex);
  for (const item of missing) {
    const shadeHex = await shadeFromUrl(item.imageUrl).catch(() => null);
    if (shadeHex) await api('PUT', `items/${item.id}`, { shadeHex });
  }
  if (missing.length && !document.querySelector('dialog[open]')) await route();
}
route().then(syncNow).then(fillShades).catch(() => {});
addEventListener('online', syncNow);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
