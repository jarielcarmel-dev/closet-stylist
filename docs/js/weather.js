// מזג האוויר עכשיו לפי המיקום, מ-Open-Meteo (חינם לשימוש לא מסחרי, נתונים ברישיון CC BY 4.0)
const CACHE = 'weather';
const FRESH = 20 * 60000;

const position = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation) return reject(new Error('אין גישה למיקום'));
  navigator.geolocation.getCurrentPosition(resolve, () => reject(new Error('לא אושרה גישה למיקום')), { maximumAge: FRESH, timeout: 10000 });
});

export async function currentWeather() {
  const saved = JSON.parse(localStorage.getItem(CACHE) ?? 'null');
  if (saved && Date.now() - saved.at < FRESH) return saved;
  const { coords } = await position();
  // מיקום מעוגל (בערך קילומטר) מספיק למזג אוויר ולא חושף כתובת
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.latitude.toFixed(2)}&longitude=${coords.longitude.toFixed(2)}&current=temperature_2m,precipitation,wind_speed_10m`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  const now = (await res.json()).current;
  if (!res.ok || !Number.isFinite(now?.temperature_2m)) throw new Error('שירות מזג האוויר לא זמין');
  const weather = { at: Date.now(), temperature: Math.round(now.temperature_2m), rain: now.precipitation > 0, windy: now.wind_speed_10m >= 25 };
  localStorage.setItem(CACHE, JSON.stringify(weather));
  return weather;
}
