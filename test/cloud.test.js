import test from 'node:test';
import assert from 'node:assert/strict';
import { createCloud } from '../docs/js/cloud.js';

// שרת מדומה בזיכרון, ושני "טלפונים" שמתחברים אליו
function server() {
  const files = new Map();
  let row = null;
  let n = 0;
  const reply = (body, type = 'application/json') => new Response(typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body), { headers: { 'content-type': type } });
  const fetch = async (url, { method, body, headers }) => {
    const { pathname } = new URL(url);
    if (pathname === '/auth/v1/token') return reply({ access_token: 't', refresh_token: 'r', expires_in: 3600, user: { id: 'u1', email: 'a@b.c' } });
    if (pathname === '/rest/v1/closet_state') {
      if (method === 'GET') return reply(row ? [row] : []);
      row = { data: JSON.parse(body).data, updated_at: `v${++n}` };
      return reply([row]);
    }
    if (method === 'DELETE') { for (const p of JSON.parse(body).prefixes) files.delete(p); return reply([]); }
    const path = pathname.split('/photos/')[1];
    if (method === 'POST') { files.set(path, { body, type: headers['content-type'] }); return reply({}); }
    return reply(files.get(path).body, files.get(path).type);
  };
  return { fetch, files, row: () => row };
}
const phone = async (srv, data = {}) => {
  const map = new Map(Object.entries(data));
  const storage = { get: async (k) => structuredClone(map.get(k)), set: async (k, v) => { map.set(k, structuredClone(v)); } };
  const cloud = createCloud({ storage, config: { url: 'https://x.test', key: 'k' }, fetch: srv.fetch });
  await cloud.signIn('a@b.c', 'password1');
  return { cloud, storage };
};
const photo = 'data:image/png;base64,iVBORw0KGgo=';
const item = (id, extra) => ({ id, name: id, imageUrl: photo, onBodyImageUrl: null, ...extra });

test('העלאה, משיכה למכשיר חדש, ומחיקת תמונה', async () => {
  const srv = server();
  const a = await phone(srv, { closet: [item('item-1')], profile: { referenceImageUrl: null } });
  await a.cloud.sync();
  assert.equal(srv.files.size, 1);
  assert.match(srv.row().data.closet[0].imageUrl, /^photo:[0-9a-f]{32}\.png$/);

  // מכשיר חדש עם ארון דמה ופריט משלו: מקבל את הענן, שומר את הפריט שלו, ובלי הדמה
  const b = await phone(srv, { closet: [item('demo-x', { imageUrl: null }), item('item-2', { imageUrl: null })] });
  assert.equal((await b.cloud.sync()).changed, true);
  const closet = await b.storage.get('closet');
  assert.deepEqual(closet.map((i) => i.id), ['item-1', 'item-2']);
  assert.equal(closet[0].imageUrl, photo);

  await b.storage.set('closet', []);
  await b.cloud.markDirty();
  await b.cloud.sync();
  assert.equal(srv.files.size, 0);
  await a.cloud.sync();
  assert.deepEqual(await a.storage.get('closet'), []);
});

test('בלי כניסה לא יוצאת שום בקשה', async () => {
  const cloud = createCloud({ storage: { get: async () => undefined, set: async () => {} }, fetch: () => assert.fail('לא אמורה לצאת בקשה') });
  assert.deepEqual(await cloud.sync(), { signedIn: false, changed: false });
});

test('תמונה כבדה מכווצת בהורדה, מועלית מחדש, והמקור לא נמחק מהענן', async () => {
  const srv = server();
  const a = await phone(srv, { closet: [item('item-1')], profile: {} });
  await a.cloud.sync();
  const original = [...srv.files.keys()][0];

  const map = new Map([['closet', []]]);
  const storage = { get: async (k) => structuredClone(map.get(k)), set: async (k, v) => { map.set(k, structuredClone(v)); } };
  const small = 'data:image/jpeg;base64,/9j/2Q==';
  const cloud = createCloud({ storage, config: { url: 'https://x.test', key: 'k' }, fetch: srv.fetch, shrink: async () => small });
  await cloud.signIn('a@b.c', 'password1');
  await cloud.sync();
  assert.equal((await storage.get('closet'))[0].imageUrl, small);
  assert.ok(srv.row().data.closet[0].imageUrl.endsWith('.jpg'));
  assert.ok(srv.files.has(original));
  assert.equal(srv.files.size, 2);
});
