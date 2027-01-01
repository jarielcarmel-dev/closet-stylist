// "שרת" מקומי: אותם נתיבים, רצים בתוך הדפדפן. storage מוחלף בבדיקות
import { cleanItem, cleanProfile, cleanCategory } from './validate.js';
import { recommend, explain, alternatives, comboKey } from './engine/recommend.js';
import { readMessage } from './engine/chat.js';
import { advise, verdict, intentOf } from './engine/advisor.js';
import { isRemark, readRule, readBold, describe } from './engine/rules.js';
import { REJECT_REASONS } from './constants.js';

// ברירת המחדל לפי ההעדפה שנמסרה: גזרות משוחררות, פחות צמוד
export const DEFAULT_PROFILE = {
  heightCm: null, build: null, preferredFits: ['relaxed', 'oversized'], avoidedFits: ['slim'], notes: '', referenceImageUrl: null,
};
const newId = () => `item-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const ids = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 20) : []);
const count = (v) => (Number.isInteger(v) && v > 0 ? v : 0);
const date = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);

export function createApi({ storage, loadSeed, seedStorage = storage }) {
  let queue = Promise.resolve();

  async function items() {
    let list = await storage.get('closet');
    if (!list) await seedStorage.set('closet', (list = await loadSeed()));
    return list.map((i) => (i.status === 'laundry' ? { ...i, status: 'available' } : i));
  }
  const profile = async () => ({ ...DEFAULT_PROFILE, ...(await storage.get('profile')) });
  const feedback = async () => (await storage.get('feedback')) ?? [];
  const categories = async () => (await storage.get('categories')) ?? [];
  const rules = async () => (await storage.get('rules')) ?? [];
  const notes = async () => (await storage.get('notes')) ?? [];
  const saveItems = (list) => storage.set('closet', list);
  const find = (list, id) => {
    const index = list.findIndex((i) => i.id === id);
    if (index < 0) throw new Error('הפריט לא נמצא');
    return index;
  };
  const context = async () => ({ items: await items(), profile: await profile() });

  async function handle(method, path, body = {}) {
    const [resource, id] = path.split('/');
    switch (`${method} ${resource}`) {
      case 'GET items': return items();
      case 'POST items': {
        const list = await items();
        const item = { id: newId(), ...cleanItem(body), wearCount: 0, lastWornAt: null };
        await saveItems([...list, item]);
        return item;
      }
      case 'PUT items': {
        const list = await items();
        const i = find(list, id);
        list[i] = { ...list[i], ...cleanItem({ ...list[i], ...body }) };
        await saveItems(list);
        return list[i];
      }
      case 'DELETE items': {
        const list = await items();
        list.splice(find(list, id), 1);
        await saveItems(list);
        return { ok: true };
      }
      case 'DELETE demo': {
        const list = await items();
        const keep = list.filter((i) => !i.id.startsWith('demo-'));
        await saveItems(keep);
        return { removed: list.length - keep.length };
      }
      case 'GET categories': return categories();
      case 'POST categories': {
        const category = cleanCategory(body);
        const list = await categories();
        const existing = list.find((c) => c.name === category.name);
        if (existing) {
          // שינוי סוג של קטגוריה קיימת מעדכן גם את הפריטים שבה
          if (existing.base !== category.base) {
            await storage.set('categories', list.map((c) => (c.name === category.name ? category : c)));
            await saveItems((await items()).map((i) => (i.customCategory === category.name ? { ...i, category: category.base } : i)));
          }
          return category;
        }
        await storage.set('categories', [...list, category]);
        return category;
      }
      case 'DELETE categories': {
        // הפריטים נשארים, וחוזרים לקטגוריה המובנית שלהם
        await storage.set('categories', (await categories()).filter((c) => c.name !== body.name));
        await saveItems((await items()).map((i) => (i.customCategory === body.name ? { ...i, customCategory: null } : i)));
        return { ok: true };
      }
      case 'GET profile': return profile();
      case 'PUT profile': {
        const clean = cleanProfile(body);
        await storage.set('profile', clean);
        return clean;
      }
      case 'POST recommend': {
        const rejected = [...(await feedback()).map((f) => f.itemIds), ...(body.shown ?? []).map(ids)];
        return recommend({ ...(await context()), request: body.request, rejected, rules: await rules() });
      }
      case 'GET rules': return (await rules()).map((r) => ({ id: r.id, text: r.text, summary: describe(r) }));
      case 'DELETE rules': {
        await storage.set('rules', (await rules()).filter((r) => r.id !== body.id));
        return { ok: true };
      }
      case 'GET notes': return notes();
      case 'POST advise': {
        const message = String(body.message ?? '').slice(0, 400);
        const answer = advise({ ...(await context()), rules: await rules(), message });
        return answer ?? { type: 'text', text: 'אני יודעת לעזור באריזה לנסיעה ("נוסע ל-3 ימים עם תיק גב"), ובקניות ("מה חסר לי?", "איזו חולצה לקנות?"). בקשות ללוקים כותבים במסך הלוקים.' };
      }
      case 'POST verdict': {
        const item = cleanItem({ ...body, name: 'פריט מהחנות', fabricWeight: 'medium', fitOnBody: 'relaxed', formality: 2 });
        return verdict({ ...item, id: 'new', wearCount: 0 }, await items(), await rules());
      }
      case 'POST chat': {
        const request = body.request ?? {};
        const message = String(body.message ?? '').slice(0, 300);
        const list = await items();
        // הערה שלא הובנה נשמרת, יחד עם הלוק שהוצג, כדי שאפשר יהיה לקרוא אותה אחר כך
        const keepNote = async () => {
          const look = Object.values(body.look ?? {}).map((x) => list.find((i) => i.id === x)?.name).filter(Boolean);
          await storage.set('notes', [...(await notes()), { text: message, look, at: new Date().toISOString() }].slice(-100));
          return { reply: 'לא הצלחתי להפוך את זה לחוק. שמרתי את ההערה, ואפשר לבקש מדוריס לקרוא אותה. ניסוח שאני מבינה: "X לא עם Y" או "X רק עם Y".', changed: false, request };
        };
        // "המכנס כדורסל בולט" מסמן את הפריט עצמו
        const bold = readBold(message, list);
        if (bold) {
          for (const item of bold.items) item.bold = bold.value;
          await saveItems(list);
          return { reply: `למדתי: ${bold.items.map((i) => i.name).join(', ')} ${bold.value ? 'בולט. לא אציע יותר מפריט בולט אחד בלוק' : 'לא בולט'}.`, changed: true, request };
        }
        // נסיעה וקניות שייכות ללשונית "יועצת"
        if (intentOf(message)) return { reply: 'את זה כותבים בלשונית "יועצת", שם אקבל תשובה מלאה.', changed: false, request };
        if (isRemark(message)) {
          const rule = readRule(message, list);
          if (!rule) return keepNote();
          await storage.set('rules', [...(await rules()), { id: newId(), ...rule }]);
          return { reply: `למדתי: ${describe(rule)}. אפשר לבטל ברשימת החוקים.`, changed: true, request };
        }
        const read = readMessage({ message, items: list, categories: await categories(), look: body.look, only: request.only, notIds: request.notIds });
        if (!read.changed && read.reply.startsWith('לא הבנתי')) return keepNote();
        return { ...read, request: { ...request, only: read.only, notIds: read.notIds } };
      }
      case 'POST explain': {
        const look = explain({ ...(await context()), request: body.request, itemIds: ids(body.itemIds) });
        if (!look) throw new Error('לוק חייב לכלול חולצה, מכנסיים ונעליים');
        return look;
      }
      case 'POST alternatives':
        return alternatives({ ...(await context()), request: body.request, itemIds: ids(body.itemIds), slot: body.slot, rules: await rules() });
      case 'POST wear': {
        const wanted = new Set(ids(body.itemIds));
        const at = new Date().toISOString();
        const list = await items();
        const worn = list.filter((i) => wanted.has(i.id));
        for (const i of worn) { i.wearCount += 1; i.lastWornAt = at; }
        await saveItems(list);
        return worn;
      }
      case 'POST feedback': {
        if (!Object.hasOwn(REJECT_REASONS, body.reason)) throw new Error('סיבה לא מוכרת');
        const list = await items();
        // אקססורי לא נחשב לזהות הלוק. "חם/קר/רשמי" תלויים בבריף ולא חוסמים לתמיד
        const core = ids(body.itemIds).filter((x) => list.find((i) => i.id === x)?.category !== 'accessory');
        if (['colors', 'fit', 'other'].includes(body.reason)) {
          await storage.set('feedback', [...(await feedback()), { key: comboKey(core), itemIds: core, reason: body.reason, at: new Date().toISOString() }]);
        }
        return { ok: true };
      }
      case 'GET backup': return { version: 1, items: await items(), categories: await categories(), profile: await profile(), feedback: await feedback(), rules: await rules(), notes: await notes() };
      case 'POST backup': {
        if (!Array.isArray(body.items)) throw new Error('זה לא קובץ גיבוי של הארון');
        // הכל נבדק לפני שמשהו נשמר
        const incoming = body.items.map((raw) => ({
          ...cleanItem(raw),
          id: /^[\w-]{1,60}$/.test(raw.id ?? '') ? raw.id : newId(),
          wearCount: count(raw.wearCount),
          lastWornAt: date(raw.lastWornAt),
        }));
        const incomingCategories = (Array.isArray(body.categories) ? body.categories : []).map(cleanCategory);
        const newProfile = body.profile ? cleanProfile(body.profile) : null;
        const byId = new Map((await items()).map((i) => [i.id, i]));
        for (const item of incoming) byId.set(item.id, item);
        await saveItems([...byId.values()]);
        const merged = new Map([...(await categories()), ...incomingCategories].map((c) => [c.name, c]));
        await storage.set('categories', [...merged.values()]);
        if (newProfile) await storage.set('profile', newProfile);
        if (Array.isArray(body.feedback)) {
          await storage.set('feedback', body.feedback.map((f) => ({ ...f, itemIds: ids(f.itemIds) })));
        }
        for (const key of ['rules', 'notes']) if (Array.isArray(body[key])) await storage.set(key, body[key]);
        return { count: incoming.length };
      }
      default: throw new Error('פעולה לא מוכרת');
    }
  }

  // פעולה אחת בכל רגע, כדי ששמירות לא ידרסו זו את זו
  return (method, path, body) => {
    const job = queue.then(() => handle(method, path, body));
    queue = job.catch(() => {});
    return job;
  };
}
