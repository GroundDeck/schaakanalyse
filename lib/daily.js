// De training van vandaag: tien korte oefeningen door elkaar, zodat je zelf niets hoeft te kiezen.
// Werkt in Node en browser (geen DOM). Stand: { day, ids: [gedane oefeningen], ok: [1/0], days: { dag: aantal } }
import { moduleById } from './training.js';

export const GOAL = 10;
const LONG_AT = [3, 7]; // op deze plekken een langere oefening (eindspel of afmaken), de rest is kort
const OPENING_AT = 5; // en hier één lijn uit je opening
const KEEP_DAYS = 90;

const pad = n => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayBefore = key => { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d - 1)); };

// De stand voor vandaag: op een nieuwe dag begin je opnieuw, je dagen blijven staan
export function today(state, day = dayKey()) {
  const days = { ...(state?.days || {}) };
  for (const k of Object.keys(days).sort().slice(0, -KEEP_DAYS)) delete days[k];
  return state?.day === day ? { ...state, ids: [...state.ids], ok: [...state.ok], days } : { day, ids: [], ok: [], days };
}
export function addDone(state, id, ok) {
  const s = today(state, state.day);
  s.ids.push(id);
  s.ok.push(ok ? 1 : 0);
  s.days[s.day] = s.ids.length;
  return s;
}
// Hoeveel dagen op rij haalde je de tien? Vandaag telt mee zodra je er bent, maar breekt de reeks nog niet.
export function streak(state, day = dayKey()) {
  const full = k => (state?.days?.[k] || 0) >= GOAL;
  let k = full(day) ? day : dayBefore(day);
  let n = 0;
  while (full(k)) { n++; k = dayBefore(k); }
  return n;
}
// Deze week, van maandag tot en met zondag: [{ key, label, n, today, future }]
export function week(state, now = new Date()) {
  const day = dayKey(now);
  const mon = now.getDate() - ((now.getDay() + 6) % 7);
  return ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map((label, i) => {
    const key = dayKey(new Date(now.getFullYear(), now.getMonth(), mon + i));
    return { key, label, n: state?.days?.[key] || 0, today: key === day, future: key > day };
  });
}

const isLong = id => ['endgame', 'convert'].includes(moduleById(id)?.kind);

// Welke oefening nu? recs = aanbevelingen [{ id, score }] (ook onderdelen buiten lib/training.js, zoals puzzels),
// left(id) = hoeveel er nog zijn, ids = wat je vandaag al deed, avoid = net overgeslagen
export function nextExercise({ recs, left, ids, avoid = null }) {
  const slot = ids.length % GOAL;
  if (slot === OPENING_AT && avoid !== 'opening' && left('opening') > 0) return 'opening';
  const usable = recs.filter(r => left(r.id) > 0);
  const last = avoid || ids.at(-1);
  if (LONG_AT.includes(slot) && !isLong(avoid)) {
    const long = usable.filter(r => isLong(r.id));
    // elke dag iets anders: wat je vandaag al deed gaat achteraan
    const pick = long.find(r => !ids.includes(r.id)) || long[0];
    if (pick) return pick.id;
  }
  const quick = usable.filter(r => !isLong(r.id));
  if (!ids.length && !avoid && quick.some(r => r.id === 'mate')) return 'mate'; // makkelijk beginnen
  // naar verhouding van wat je nodig hebt, en nooit twee keer hetzelfde achter elkaar als het anders kan
  const weight = r => Math.min(1.2, Math.max(0.15, r.score));
  const sum = quick.reduce((s, r) => s + weight(r), 0) || 1;
  const done = ids.filter(id => quick.some(r => r.id === id)).length;
  const need = r => (weight(r) / sum) * (done + 1) - ids.filter(id => id === r.id).length;
  const order = [...quick].sort((a, b) => need(b) - need(a));
  return (order.find(r => r.id !== last) || order[0] || usable[0])?.id || null;
}
