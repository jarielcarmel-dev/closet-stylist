import { h, toast } from './ui.js';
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
navigator.serviceWorker?.register('sw.js').catch(() => {});
navigator.storage?.persist?.();
addEventListener('hashchange', route);
route();
