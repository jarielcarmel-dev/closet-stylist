import { FORMALITY } from '../constants.js';
import { api, h, field, toast } from '../ui.js';
import { state, saveState } from '../state.js';
import { currentWeather } from '../weather.js';

const EXAMPLES = [
  'מסיבת יום הולדת, יושבים במרפסת, קריר בחוץ',
  'פגישה עם לקוח במשרד ממוזג, יום חם',
  'דייט בערב במסעדה',
  'טיול בפארק בשבת, נעים ויש רוח',
  'חתונה בגן, ערב קריר, בלי שחור',
];

export async function briefView(root) {
  const text = h('textarea', { rows: 3, maxLength: 500, placeholder: 'לאן הולכים ואיך מזג האוויר?', value: state.request.text ?? '' });
  const temp = h('input', { type: 'number', min: -10, max: 45, placeholder: 'לא חובה', value: state.request.temperature ?? '' });
  const time = h('input', { type: 'time', value: state.request.time ?? '' });
  const submit = h('button', { class: 'primary big', type: 'submit' }, 'תציעי לי לוקים');
  const clock = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const live = h('p', { class: 'muted small live' }, 'בודק את מזג האוויר…');
  let weather = {};
  const ready = currentWeather().then((w) => {
    weather = w;
    live.textContent = `עכשיו אצלך: ${w.temperature}°${w.rain ? ', גשם' : ''}${w.windy ? ', רוח' : ''} · ${clock()} · Open-Meteo`;
    temp.placeholder = `${w.temperature} (אוטומטי)`;
  }).catch((error) => { live.textContent = `${error.message}. אפשר להזין טמפרטורה ידנית · ${clock()}`; });

  const form = h('form', { class: 'brief' },
    field('הבריף', text),
    h('div', { class: 'chips' }, EXAMPLES.map((ex) =>
      h('button', { type: 'button', class: 'chip', onclick: () => { text.value = ex; text.focus(); } }, ex))),
    live,
    h('details', {}, h('summary', {}, 'לקבוע טמפרטורה ושעה ידנית'), h('div', { class: 'row' }, field('טמפרטורה (°C)', temp), field('שעה', time))),
    submit);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submit.disabled = true;
    try {
      // לא מחכים למזג האוויר יותר מכמה שניות
      await Promise.race([ready, new Promise((r) => setTimeout(r, 3000))]);
      state.request = { text: text.value.trim(), temperature: temp.value, time: time.value, adjustments: {},
        auto: { temperature: weather.temperature, rain: weather.rain, windy: weather.windy, time: clock() } };
      const result = await api('POST', 'recommend', { request: state.request });
      Object.assign(state, { chat: [], looks: result.looks, interpretation: result.brief, warnings: result.warnings, index: 0, chosen: null });
      saveState();
      location.hash = '#deck';
    } catch (error) {
      toast(error.message);
      submit.disabled = false;
    }
  });
  root.replaceChildren(h('div', { class: 'hero' }, h('h1', {}, 'מה לובשים היום?'),
    h('p', { class: 'muted' }, `כתוב בחופשיות. רמות הרשמיות נעות מ"${FORMALITY[1]}" עד "${FORMALITY[5]}".`)), form);
}
