// Gegevens: instellingen, opgeslagen analyses (IndexedDB + optioneel de lokale server) en chess.com Public API.
import { savedGames, mergeSaved } from './live-store.js';
import { toRecord, plyCount } from '../lib/chesscom.js';
import { refreshedReview, REVIEW_VERSION } from '../lib/analyse-game.js';

export const IS_EXTENSION = typeof chrome !== 'undefined' && !!chrome.runtime?.id;
// lokaal = de kleine server in de schaakmap (node tools/server.js); online = de website (GitHub Pages)
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
export const IS_SERVER = !IS_EXTENSION && location.protocol.startsWith('http') && LOCAL_HOSTS.includes(location.hostname);
export const IS_WEB = !IS_EXTENSION && !IS_SERVER && location.protocol.startsWith('http');

// ---------- instellingen ----------
const DEFAULTS = { user: '', depth: 14, showBest: true, liveBest: false, camOverlay: true, camCorners: null, intercept: true, sound: true, training: null, puzzles: null, coachGame: null, coachWarn: true, autoAnalyse: true, autoSince: null, autoMax: 0, notation: 'both', board: 'green', pieces: 'modern' };
export function setting(key) {
  const v = localStorage.getItem('sa.' + key);
  return v === null ? DEFAULTS[key] : JSON.parse(v);
}
export function setSetting(key, value) {
  localStorage.setItem('sa.' + key, JSON.stringify(value));
  if (IS_EXTENSION && chrome.storage?.local) chrome.storage.local.set({ [key]: value });
}

// ---------- IndexedDB ----------
let dbp = null;
function db() {
  dbp ||= new Promise((resolve, reject) => {
    const r = indexedDB.open('schaakanalyse', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('analyses', { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}
async function idb(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction('analyses', mode);
    const req = fn(tx.objectStore('analyses'));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
  });
}

let serverOk = null;
async function server() {
  if (!IS_SERVER) return false;
  if (serverOk === null) {
    try { serverOk = (await fetch('/api/ping')).ok; } catch { serverOk = false; }
  }
  return serverOk;
}

export async function getAnalysis(id) {
  const local = await idb('readonly', s => s.get(id)).catch(() => null);
  if (local) return local;
  if (await server()) {
    try {
      const r = await fetch(`/analyses/${encodeURIComponent(id)}.json`);
      if (r.ok) return await r.json();
    } catch {}
  }
  return null;
}

export async function saveAnalysis(a) {
  await idb('readwrite', s => s.put(a)).catch(e => console.warn('IndexedDB', e));
  if (await server()) {
    fetch('/api/analyses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a) }).catch(() => {});
  }
}

// Samenvattingen die met een oudere classificatie zijn gemaakt één keer opnieuw berekenen (uit de bewaarde
// engine-lijnen, dus snel) en opslaan, zodat overzichten en inzichten met de nieuwe indeling kloppen.
async function upgradeReviews(list) {
  if (!list.some(a => a.positions && a.review?.v !== REVIEW_VERSION)) return list;
  const ops = await openings().catch(() => null);
  const out = [];
  for (const a of list) {
    let r = null;
    try { r = refreshedReview(a, ops); } catch (e) { console.warn('Review bijwerken', a.id, e); }
    if (r) await idb('readwrite', s => s.put(r)).catch(() => {});
    out.push(r || a);
  }
  return out;
}

// Eén analyse ophalen met een bijgewerkte samenvatting (zie upgradeReviews)
export async function upgradeAnalysis(a) {
  return (await upgradeReviews([a]))[0];
}

export async function allAnalyses() {
  const local = await upgradeReviews((await idb('readonly', s => s.getAll()).catch(() => [])) || []);
  const map = new Map(local.map(a => [a.id, a]));
  if (await server()) {
    try {
      const idx = await (await fetch('/analyses/index.json')).json();
      for (const it of idx) if (!map.has(it.id)) map.set(it.id, { ...it, summaryOnly: true });
    } catch {}
  }
  return [...map.values()];
}

// Volledige analyses (met zetten en engine-lijnen), bijv. voor de training.
// Lokaal (server) staan in de index alleen samenvattingen: die halen we hier één keer volledig op.
const fullCache = new Map();
export async function fullAnalyses() {
  const list = await allAnalyses();
  const out = [];
  const todo = [];
  for (const a of list) {
    if (!a.summaryOnly) out.push(a);
    else if (fullCache.has(a.id)) out.push(fullCache.get(a.id));
    else todo.push(a.id);
  }
  let i = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (i < todo.length) {
      const id = todo[i++];
      try {
        const r = await fetch(`/analyses/${encodeURIComponent(id)}.json`);
        if (r.ok) { const j = await r.json(); fullCache.set(id, j); out.push(j); }
      } catch {}
    }
  }));
  return out;
}

// Jouw rating in je laatste geanalyseerde partij (null = onbekend)
export async function myRating() {
  const mine = (await allAnalyses().catch(() => [])).filter(a => a.playerColor && parseInt(a[a.playerColor === 'w' ? 'white' : 'black']?.rating, 10));
  const last = mine.sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
  return last ? parseInt(last[last.playerColor === 'w' ? 'white' : 'black'].rating, 10) : null;
}

// Back-up: al je analyses + trainingsvoortgang in één bestand (om te verhuizen naar een andere browser/computer)
export async function exportBackup() {
  return { app: 'schaakanalyse', version: 1, exported: new Date().toISOString(), user: setting('user'), training: setting('training'), puzzles: setting('puzzles'), analyses: await fullAnalyses(), live: savedGames() };
}
export async function importBackup(data) {
  if (!data || data.app !== 'schaakanalyse' || !Array.isArray(data.analyses)) throw new Error('Dit is geen back-up van Mijn Schaakanalyse.');
  let n = 0;
  for (const a of data.analyses) {
    if (!a?.id || !a.pgn || !a.positions || !/^[\w-]+$/.test(a.id)) continue;
    await saveAnalysis(a);
    n++;
  }
  mergeSaved(data.live);
  if (data.training && !setting('training')) setSetting('training', data.training);
  if (data.puzzles && !setting('puzzles')) setSetting('puzzles', data.puzzles);
  if (data.user && !setting('user')) setSetting('user', data.user);
  return n;
}

// Gebruikersnaam raden uit eerdere analyses (handig bij de eerste keer openen)
export async function guessUser() {
  const count = new Map();
  for (const a of await allAnalyses()) {
    const n = a.playerColor === 'w' ? a.white?.name : a.playerColor === 'b' ? a.black?.name : null;
    if (n) count.set(n, (count.get(n) || 0) + 1);
  }
  return [...count.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] || '';
}

// ---------- chess.com Public API ----------
const API = 'https://api.chess.com/pub/player';
// Zelfde verzoek tegelijk (bijv. startpagina + automatisch analyseren) of binnen een minuut: één keer ophalen.
const jsonCache = new Map(); // url -> { t, p }
function getJson(url, timeoutMs = 45000, maxAge = 60000) {
  const hit = jsonCache.get(url);
  if (hit && Date.now() - hit.t < maxAge) return hit.p;
  const p = (async () => {
    let r;
    // Eén keer opnieuw proberen bij een haperende verbinding (chess.com is soms traag); niet bij "niet gevonden".
    for (let attempt = 0; ; attempt++) {
      try {
        // no-cache: de browser mag een eerder antwoord alleen gebruiken als chess.com zegt dat het niet veranderd is
        // (ETag, kort 304-antwoord). Anders kan een nieuwe partij minutenlang uit de browsercache wegblijven.
        r = await fetch(url, { cache: 'no-cache', ...(AbortSignal.timeout ? { signal: AbortSignal.timeout(timeoutMs) } : {}) });
        if (r.ok || r.status === 404 || attempt >= 1) break;
      } catch (e) {
        if (attempt >= 1) {
          const err = new Error(e.name === 'TimeoutError' ? 'chess.com reageert niet op tijd. Probeer het zo nog eens.' : `chess.com is niet bereikbaar (${e.message}).`);
          err.network = true;
          throw err;
        }
      }
      await new Promise(res => setTimeout(res, 1500));
    }
    if (!r.ok) {
      const err = new Error(r.status === 404 ? 'Niet gevonden op chess.com.' : `chess.com gaf foutcode ${r.status}.`);
      err.notFound = r.status === 404;
      throw err;
    }
    return r.json();
  })();
  jsonCache.set(url, { t: Date.now(), p });
  p.catch(() => jsonCache.delete(url));
  return p;
}
// Verversknop: alles opnieuw bij chess.com vragen
export function clearChessComCache() { jsonCache.clear(); }

// ---------- eigen kopie van chess.com-archieven ----------
// Een eigen database (los van de analyses, zodat die nooit hoeft te worden omgezet): de maandarchieven en
// de lijst met maanden. Een afgelopen maand verandert niet meer en wordt daarom nooit opnieuw opgehaald;
// de huidige maand en de lijst dienen alleen om de startpagina meteen te tonen, daarna wordt er ververst.
let cdbp = null;
function cacheDb() {
  cdbp ||= new Promise((resolve, reject) => {
    const r = indexedDB.open('schaakanalyse-chesscom', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('json', { keyPath: 'url' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return cdbp;
}
async function cacheGet(url) {
  try {
    const d = await cacheDb();
    return await new Promise((resolve, reject) => {
      const req = d.transaction('json').objectStore('json').get(url);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch { return null; }
}
async function cachePut(entry) {
  try {
    const d = await cacheDb();
    await new Promise((resolve, reject) => {
      const tx = d.transaction('json', 'readwrite');
      tx.objectStore('json').put(entry);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) { console.warn('Archief bewaren', e); }
}

// Is deze maand (archief-URL eindigt op /JJJJ/MM) helemaal voorbij? Een dag marge voor partijen die rond middernacht eindigden.
export function monthClosed(url, now = Date.now()) {
  const m = /\/(\d{4})\/(\d{2})\/?$/.exec(url || '');
  if (!m) return false;
  return now >= Date.UTC(+m[1], +m[2], 1) + 86400000; // Date.UTC telt maanden vanaf 0: +m[2] = de maand erna
}

// Alleen wat de app gebruikt (scheelt opslag: chess.com stuurt per partij veel meer mee)
function slimGame(g) {
  const p = x => ({ username: x?.username, rating: x?.rating, result: x?.result });
  return { url: g.url, uuid: g.uuid, end_time: g.end_time, time_control: g.time_control, time_class: g.time_class, rated: g.rated, rules: g.rules, white: p(g.white), black: p(g.black), pgn: g.pgn };
}

const archivesUrl = user => `${API}/${encodeURIComponent(user.toLowerCase())}/games/archives`;
export async function archives(user, timeoutMs) {
  const url = archivesUrl(user);
  const j = await getJson(url, timeoutMs);
  const list = j.archives || [];
  cachePut({ url, t: Date.now(), archives: list });
  return list;
}
export async function monthGames(url, timeoutMs) {
  const hit = await cacheGet(url);
  if (hit?.closed) return hit.games;
  const j = await getJson(url, timeoutMs);
  const games = (j.games || []).map(slimGame);
  cachePut({ url, t: Date.now(), closed: monthClosed(url), games });
  return games;
}

function recordsOf(perMonth, user) {
  const out = [];
  for (const games of perMonth) {
    for (const g of games) {
      if (g.rules !== 'chess') continue;
      const rec = toRecord(g, user);
      rec.plies = plyCount(g.pgn);
      out.push(rec);
    }
  }
  return out.sort((a, b) => b.endTime - a.endTime);
}

// Partijen van de laatste maanden (maanden tegelijk ophalen = sneller).
export async function recentGames(user, months = 1, skip = 0, timeoutMs = 45000) {
  // kopie omdraaien: archives() geeft de gedeelde (gecachte) lijst terug, reverse() zou die zelf omdraaien
  const list = [...(await archives(user, timeoutMs))].reverse().slice(skip, skip + months);
  return recordsOf(await Promise.all(list.map(url => monthGames(url, timeoutMs))), user);
}

// Dezelfde lijst uit de eigen kopie, zonder chess.com (kan iets verouderd zijn). null als er iets ontbreekt.
export async function cachedRecentGames(user, months = 1) {
  const arch = await cacheGet(archivesUrl(user));
  if (!arch?.archives?.length) return null;
  const list = [...arch.archives].reverse().slice(0, months);
  const perMonth = await Promise.all(list.map(cacheGet));
  if (perMonth.some(m => !m)) return null;
  return recordsOf(perMonth.map(m => m.games), user);
}

// Zoek een afgelopen partij op ID in de openbare archieven van de spelers.
// Lopende partijen staan daar niet in, dus die kunnen bewust niet geanalyseerd worden (fair play).
export async function findGame(numId, users = []) {
  const me = setting('user');
  const tried = new Set();
  const order = [...users, me].filter(Boolean).map(u => u.toLowerCase());
  for (const u of order) {
    if (tried.has(u)) continue;
    tried.add(u);
    let list;
    try { list = [...(await archives(u))].reverse().slice(0, 12); } catch { continue; }
    for (const url of list) {
      const games = await monthGames(url);
      const g = games.find(x => (x.url || '').endsWith('/' + numId));
      if (g) {
        const rec = toRecord(g, order.includes(me.toLowerCase()) && [g.white.username, g.black.username].some(n => n.toLowerCase() === me.toLowerCase()) ? me : u);
        rec.plies = plyCount(g.pgn);
        return rec;
      }
    }
  }
  return null;
}

// Losse PGN (geplakt) -> record
export function pgnToRecord(pgn) {
  const h = {};
  for (const m of pgn.matchAll(/^\[(\w+)\s+"([^"]*)"\]/gm)) h[m[1]] = m[2];
  let hash = 0;
  for (const ch of pgn) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  const me = (setting('user') || 'jij').toLowerCase();
  const playerColor = (h.White || '').toLowerCase() === me ? 'w' : (h.Black || '').toLowerCase() === me ? 'b' : null;
  let outcome = null;
  if (playerColor && h.Result && h.Result !== '*') outcome = h.Result === '1/2-1/2' ? 'draw' : (h.Result === '1-0') === (playerColor === 'w') ? 'win' : 'loss';
  return {
    id: 'pgn-' + (hash >>> 0).toString(36), source: 'pgn', url: null, endTime: Date.now() / 1000, date: new Date().toISOString(),
    white: { name: h.White || 'Wit', rating: h.WhiteElo }, black: { name: h.Black || 'Zwart', rating: h.BlackElo },
    player: me, playerColor, opponent: playerColor === 'w' ? h.Black : playerColor === 'b' ? h.White : null,
    outcome, how: h.Termination || h.Result, howNl: h.Termination || h.Result || '', pgn, plies: plyCount(pgn),
  };
}

let openingsP = null;
export function openings() {
  openingsP ||= fetch(new URL('../data/openings.json', import.meta.url)).then(r => r.json());
  return openingsP;
}
