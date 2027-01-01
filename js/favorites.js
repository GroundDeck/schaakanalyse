// Favoriete partijen. Een eigen database, los van de analyses: een partij hoeft niet geanalyseerd te zijn, en omdat de hele
// partij erbij staat, blijft hij te openen als chess.com hem niet meer in de laatste maanden heeft staan.
import { ICON } from './icons.js';
import { h } from './util.js';
import { changed } from './store.js';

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

// Map id -> { id, at (wanneer gemarkeerd), delta (ratingverschil), note (eigen notitie), game }; na de eerste keer lezen in het geheugen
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
const NOTE_MAX = 600;
const KEEP = ['id', 'source', 'url', 'endTime', 'date', 'timeControl', 'timeClass', 'rated', 'white', 'black', 'player', 'playerColor', 'opponent', 'outcome', 'how', 'howNl', 'pgn', 'plies'];
const slim = g => Object.fromEntries(KEEP.filter(k => g[k] !== undefined).map(k => [k, g[k]]));

const cleanNote = t => (typeof t === 'string' ? t.replace(/\r/g, '').trim().slice(0, NOTE_MAX) : '');
const dropped = new Map(); // notities van partijen die je net uitzette: ster weer aan = notitie terug

// Wanneer je een ster weghaalde: zo verdwijnt hij ook op je andere apparaten (js/cloud.js)
const GONE = 'sa.favGone';
export const goneFavorites = () => JSON.parse(localStorage.getItem(GONE) || '{}');
function markGone(id, t) {
  const { [id]: _, ...rest } = goneFavorites();
  localStorage.setItem(GONE, JSON.stringify(t ? { ...rest, [id]: t } : rest));
}

// Aan of uit; geeft terug of de partij nu een favoriet is
export async function toggleFavorite(game, delta = null) {
  const map = await favorites();
  const on = !map.has(game.id);
  const f = on ? { id: game.id, at: Date.now(), delta, game: slim(game), ...(dropped.get(game.id) ? { note: dropped.get(game.id) } : {}) } : null;
  if (!on) dropped.set(game.id, map.get(game.id).note);
  await run('readwrite', s => (on ? s.put(f) : s.delete(game.id)));
  if (on) map.set(game.id, f); else map.delete(game.id);
  markGone(game.id, on ? 0 : Date.now());
  tabs?.postMessage('changed');
  tell();
  changed();
  return on;
}

// Je eigen notitie bij een favoriet
export async function setNote(id, text) {
  const f = (await favorites()).get(id);
  const note = cleanNote(text);
  if (!f || (f.note || '') === note) return;
  f.note = note;
  f.mod = Date.now();
  await run('readwrite', s => s.put(f));
  tabs?.postMessage('changed');
  tell();
  changed();
}

export const favAt = f => Math.max(Number(f.at) || 0, Number(f.mod) || 0); // laatste wijziging
// Op een ander apparaat weggehaald
export async function dropFavorites(list) {
  const map = await favorites();
  for (const { id, t } of list) {
    if (!map.has(id) || favAt(map.get(id)) >= t) continue;
    await run('readwrite', s => s.delete(id));
    map.delete(id);
    markGone(id, t);
  }
  tabs?.postMessage('changed');
  tell();
}

// Voor de back-up. Terugzetten vult aan: wat je hier al had, blijft staan.
export async function exportFavorites() { return [...(await favorites()).values()]; }
// newer: uit de cloud, dan telt de laatste wijziging.
export async function importFavorites(list, newer = false) {
  if (!Array.isArray(list)) return;
  const map = await favorites();
  for (const f of list) {
    if (typeof f?.id !== 'string' || !/^[\w-]+$/.test(f.id) || typeof f.game?.pgn !== 'string' || f.game.id !== f.id || (map.has(f.id) && !(newer && favAt(f) > favAt(map.get(f.id))))) continue;
    const rec = { id: f.id, at: Number(f.at) || Date.now(), delta: Number.isFinite(f.delta) ? f.delta : null, game: slim(f.game) };
    if (cleanNote(f.note)) rec.note = cleanNote(f.note);
    if (Number(f.mod)) rec.mod = Number(f.mod);
    markGone(f.id, 0);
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

// Het vakje met je notitie: alleen bij een favoriet. Tik erop om te typen; bewaren gaat vanzelf.
export function noteBox(id) {
  const el = h('<div class="fav-note" hidden></div>');
  let editing = false;
  const show = async () => {
    if (editing) return;
    const f = (await favorites()).get(id);
    el.hidden = !f;
    const b = h(`<button type="button" class="${f?.note ? 'has' : ''}" title="${f?.note ? 'Notitie wijzigen' : ''}">${ICON.note}<span></span></button>`);
    b.lastChild.textContent = f?.note || 'Notitie toevoegen';
    b.addEventListener('click', () => edit(f?.note || ''));
    el.replaceChildren(b);
  };
  const edit = text => {
    editing = true;
    const t = h(`<textarea rows="2" maxlength="${NOTE_MAX}" aria-label="Notitie bij deze partij" placeholder="Bijvoorbeeld: mooie aanval op de koning"></textarea>`);
    t.value = text;
    const grow = () => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; };
    let timer = 0;
    t.addEventListener('input', () => { grow(); clearTimeout(timer); timer = setTimeout(() => setNote(id, t.value), 500); });
    t.addEventListener('keydown', e => {
      e.stopPropagation();
      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Escape') { e.preventDefault(); t.blur(); }
    });
    t.addEventListener('blur', async () => { clearTimeout(timer); await setNote(id, t.value); editing = false; show(); });
    el.replaceChildren(t);
    grow();
    t.focus();
  };
  const off = onFavorites(() => { if (el.isConnected || !el.dataset.seen) show(); else off(); });
  show().then(() => { el.dataset.seen = '1'; });
  return el;
}
