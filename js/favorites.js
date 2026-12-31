// Favoriete partijen. Een eigen database, los van de analyses: een partij hoeft niet geanalyseerd te zijn, en omdat de hele
// partij erbij staat, blijft hij te openen als chess.com hem niet meer in de laatste maanden heeft staan.
import { ICON } from './icons.js';

let dbp = null;
function db() {
  dbp ||= new Promise((resolve, reject) => {
    const r = indexedDB.open('schaakanalyse-favorieten', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('games', { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}
async function run(mode, fn) {
  const tx = (await db()).transaction('games', mode);
  const req = fn(tx.objectStore('games'));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// Map id -> { id, at (wanneer gemarkeerd), delta (ratingverschil), game }; na de eerste keer lezen in het geheugen
let mem = null;
export function favorites() {
  mem ||= run('readonly', s => s.getAll()).then(list => new Map(list.map(f => [f.id, f])))
    .catch(e => { console.warn('Favorieten lezen', e); return new Map(); });
  return mem;
}

const subs = new Set();
const tabs = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('schaakanalyse-favorieten');
if (tabs) tabs.onmessage = () => { mem = null; tell(); }; // gewijzigd in een ander tabblad
function tell() { for (const cb of [...subs]) cb(); }
// cb() bij elke wijziging; geeft een functie terug om te stoppen met luisteren
export function onFavorites(cb) { subs.add(cb); return () => subs.delete(cb); }

// Alleen de partij zelf bewaren, niet de analyse
const KEEP = ['id', 'source', 'url', 'endTime', 'date', 'timeControl', 'timeClass', 'rated', 'white', 'black', 'player', 'playerColor', 'opponent', 'outcome', 'how', 'howNl', 'pgn', 'plies'];
const slim = g => Object.fromEntries(KEEP.filter(k => g[k] !== undefined).map(k => [k, g[k]]));

// Aan of uit; geeft terug of de partij nu een favoriet is
export async function toggleFavorite(game, delta = null) {
  const map = await favorites();
  const on = !map.has(game.id);
  const f = on ? { id: game.id, at: Date.now(), delta, game: slim(game) } : null;
  await run('readwrite', s => (on ? s.put(f) : s.delete(game.id)));
  if (on) map.set(game.id, f); else map.delete(game.id);
  tabs?.postMessage('changed');
  tell();
  return on;
}

// Voor de back-up. Terugzetten vult aan: wat je hier al had, blijft staan.
export async function exportFavorites() { return [...(await favorites()).values()]; }
export async function importFavorites(list) {
  if (!Array.isArray(list)) return;
  const map = await favorites();
  for (const f of list) {
    if (typeof f?.id !== 'string' || !/^[\w-]+$/.test(f.id) || typeof f.game?.pgn !== 'string' || f.game.id !== f.id || map.has(f.id)) continue;
    const rec = { id: f.id, at: Number(f.at) || Date.now(), delta: Number.isFinite(f.delta) ? f.delta : null, game: slim(f.game) };
    await run('readwrite', s => s.put(rec));
    map.set(rec.id, rec);
  }
  tabs?.postMessage('changed');
  tell();
}

// De ster. on = is het nu een favoriet?
export const starButton = (on, cls = '') => `<button type="button" class="fav ${cls}" data-fav aria-pressed="${on}" aria-label="Favoriet" title="${on ? 'Geen favoriet meer' : 'Markeer als favoriet'}">${ICON.fav}</button>`;
export function setStar(btn, on) {
  btn.setAttribute('aria-pressed', on);
  btn.title = on ? 'Geen favoriet meer' : 'Markeer als favoriet';
}
