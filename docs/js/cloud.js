// גיבוי וסנכרון ל-Supabase. הטלפון הוא המקור, והענן מקבל עותק. בלי ספריות חיצוניות
// הנתונים: שורה אחת לכל משתמש. התמונות: קבצים פרטיים, ובשורה נשמרת רק הפניה אליהן
export const CONFIG = {
  url: 'https://wqvhdjvwhlchtdhcercb.supabase.co',
  key: 'sb_publishable_jkAr3dg3qiz7bOehEinw5w_PcWhWYlT', // מפתח ציבורי, ההגנה היא בהרשאות בשרת
};
const KEYS = ['closet', 'profile', 'feedback', 'categories', 'rules', 'notes'];
const FIELDS = ['imageUrl', 'onBodyImageUrl', 'referenceImageUrl'];
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

// עובר על כל שדות התמונה בנתונים ומחליף את ערכם
async function mapImages(data, convert) {
  const one = async (obj) => {
    if (!obj) return obj;
    const copy = { ...obj };
    for (const field of FIELDS) if (copy[field]) copy[field] = await convert(copy[field]);
    return copy;
  };
  const closet = [];
  for (const item of data.closet ?? []) closet.push(await one(item));
  return { ...data, closet, profile: await one(data.profile) };
}

async function photoName(dataUrl) {
  const [head, body] = dataUrl.split(',');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
  const hex = [...new Uint8Array(hash)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex}.${EXT[head.slice(5, head.indexOf(';'))]}`;
}
const toBytes = (dataUrl) => Uint8Array.from(atob(dataUrl.split(',')[1]), (c) => c.charCodeAt(0));
async function toDataUrl(response) {
  const type = response.headers.get('content-type').split(';')[0];
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${type};base64,${btoa(binary)}`;
}

export function createCloud({ storage, config = CONFIG, fetch: request = (...a) => fetch(...a), shrink = async (url) => url }) {
  let rev = 0; // עולה בכל שינוי מקומי, כדי לזהות שינוי שקרה בזמן סנכרון
  let queue = Promise.resolve();

  const meta = async () => (await storage.get('syncMeta')) ?? {};
  const setMeta = async (patch) => storage.set('syncMeta', { ...(await meta()), ...patch });

  async function call(path, { method = 'GET', body, headers = {}, token } = {}) {
    const res = await request(`${config.url}${path}`, {
      method,
      headers: { apikey: config.key, ...(token && { authorization: `Bearer ${token}` }), ...headers },
      body,
      cache: 'no-store',
    });
    if (res.ok) return res;
    const info = await res.json().catch(() => ({}));
    const text = info.msg || info.message || info.error_description;
    const HEBREW = { 'Invalid login credentials': 'מייל או סיסמה שגויים', 'Email not confirmed': 'צריך לאשר קודם את המייל שנשלח אליך' };
    const error = new Error(HEBREW[text] ?? text ?? `שגיאת ענן ${res.status}`);
    error.status = res.status;
    throw error;
  }
  const json = (value) => ({ body: JSON.stringify(value), headers: { 'content-type': 'application/json' } });

  async function saveSession(data) {
    const session = {
      access_token: data.access_token, refresh_token: data.refresh_token,
      expires_at: Date.now() + data.expires_in * 1000, user: { id: data.user.id, email: data.user.email },
    };
    await storage.set('session', session);
    return session;
  }
  async function session() {
    const current = await storage.get('session');
    if (!current || current.expires_at - Date.now() > 60000) return current;
    try {
      const res = await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', ...json({ refresh_token: current.refresh_token }) });
      return await saveSession(await res.json());
    } catch (error) {
      if (error.status === 400 || error.status === 401) { await storage.set('session', null); return null; }
      throw error;
    }
  }

  const localData = async () => Object.fromEntries(await Promise.all(KEYS.map(async (k) => [k, await storage.get(k)])));

  async function push(me) {
    // מכשיר שעוד לא טען ארון לא דורס את הענן בארון ריק
    if ((await storage.get('closet')) === undefined) return;
    const startRev = rev;
    const uploaded = new Set((await meta()).uploaded ?? []);
    const used = new Set();
    const data = await mapImages(await localData(), async (url) => {
      const name = await photoName(url);
      used.add(name);
      if (!uploaded.has(name)) {
        await call(`/storage/v1/object/photos/${me.user.id}/${name}`, {
          method: 'POST', token: me.access_token, body: toBytes(url),
          headers: { 'content-type': url.slice(5, url.indexOf(';')), 'x-upsert': 'true' },
        });
        uploaded.add(name);
        await setMeta({ uploaded: [...uploaded] });
      }
      return `photo:${name}`;
    });
    const res = await call('/rest/v1/closet_state?on_conflict=user_id', {
      method: 'POST', token: me.access_token,
      body: JSON.stringify({ user_id: me.user.id, data, updated_at: new Date().toISOString() }),
      headers: { 'content-type': 'application/json', prefer: 'resolution=merge-duplicates,return=representation' },
    });
    const [row] = await res.json();
    await setMeta({ version: row.updated_at, dirty: rev !== startRev });
    // תמונה שנמחקה בטלפון נמחקת גם מהענן
    const orphans = [...uploaded].filter((name) => !used.has(name));
    if (orphans.length) {
      await call('/storage/v1/object/photos', { method: 'DELETE', token: me.access_token, ...json({ prefixes: orphans.map((n) => `${me.user.id}/${n}`) }) });
      await setMeta({ uploaded: [...used] });
    }
  }

  async function download(me, data) {
    // תמונות שכבר נמצאות בטלפון לא מורדות שוב
    const have = new Map();
    await mapImages(await localData(), async (url) => { have.set(await photoName(url), url); return url; });
    const names = new Set();
    const shrunk = new Set();
    const full = await mapImages(data, async (ref) => {
      const name = ref.replace('photo:', '');
      names.add(name);
      if (!have.has(name)) {
        const res = await call(`/storage/v1/object/authenticated/photos/${me.user.id}/${name}`, { token: me.access_token });
        const original = await toDataUrl(res);
        const small = await shrink(original).catch(() => original);
        if (small !== original) shrunk.add(name);
        have.set(name, small);
      }
      return have.get(name);
    });
    // את המקור של תמונה שכווצה לא מוחקים מהענן, ולכן הוא לא נרשם ברשימת ההעלאות
    return { full, names: [...names].filter((n) => !shrunk.has(n)), shrunk: shrunk.size };
  }
  const save = async (data) => { for (const k of KEYS) if (data[k] !== undefined && data[k] !== null) await storage.set(k, data[k]); };

  async function runSync() {
    const me = await session();
    if (!me) return { signedIn: false, changed: false };
    const res = await call('/rest/v1/closet_state?select=data,updated_at', { token: me.access_token });
    const [remote] = await res.json();
    const state = await meta();
    const startRev = rev;
    if (!remote || (state.version && state.dirty)) { await push(me); return { signedIn: true, changed: false }; }
    if (state.version === remote.updated_at) return { signedIn: true, changed: false };

    const { full, names, shrunk } = await download(me, remote.data);
    if (rev !== startRev) return { signedIn: true, changed: false }; // נערך בזמן ההורדה, ננסה שוב בפעם הבאה
    let extra = [];
    if (!state.version) {
      // חיבור ראשון של מכשיר: שומרים גם פריטים אישיים שכבר הוזנו בו
      const known = new Set((full.closet ?? []).map((i) => i.id));
      extra = ((await storage.get('closet')) ?? []).filter((i) => !i.id.startsWith('demo-') && !known.has(i.id));
      full.closet = [...(full.closet ?? []), ...extra];
    }
    await save(full);
    await setMeta({ version: remote.updated_at, dirty: false, uploaded: names });
    if (extra.length || shrunk) await push(me);
    return { signedIn: true, changed: true };
  }

  return {
    session,
    sync() {
      const job = queue.then(runSync);
      queue = job.catch(() => {});
      return job;
    },
    async markDirty() { rev += 1; await setMeta({ dirty: true }); },
    async signIn(email, password) {
      const res = await call('/auth/v1/token?grant_type=password', { method: 'POST', ...json({ email, password }) });
      await storage.set('syncMeta', {});
      return saveSession(await res.json());
    },
    async signUp(email, password) {
      await call('/auth/v1/signup', { method: 'POST', ...json({ email, password }) });
    },
    async signOut() { await storage.set('session', null); await storage.set('syncMeta', {}); },
    keys: KEYS,
  };
}
