// Gegevens: instellingen, opgeslagen analyses (IndexedDB + optioneel de lokale server) en chess.com Public API.
import { savedGames, mergeSaved } from './live-store.js';
import { exportFavorites, importFavorites } from './favorites.js';
import { colorOf, gameId, toRecord, plyCount, ratingChanges } from '../lib/chesscom.js';
import { refreshedReview, REVIEW_VERSION } from '../lib/analyse-game.js';

export const IS_EXTENSION = typeof chrome !== 'undefined' && !!chrome.runtime?.id;
// lokaal = de kleine server in de schaakmap (node tools/server.js); online = de website (GitHub Pages)
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
export const IS_SERVER = !IS_EXTENSION && location.protocol.startsWith('http') && LOCAL_HOSTS.includes(location.hostname);
export const IS_WEB = !IS_EXTENSION && !IS_SERVER && location.protocol.startsWith('http');

// ---------- instellingen ----------
const DEFAULTS = { user: '', depth: 14, showBest: true, liveBest: false, camOverlay: true, camCorners: null, intercept: true, sound: true, soundSet: 'hout', soundSilent: false, training: null, daily: null, gamesDone: null, openings: null, myOpenings: null, openingAuto: true, puzzles: null, coachGame: null, coachWarn: true, autoAnalyse: true, autoSince: null, autoMax: 0, notation: 'fig', board: 'brown', pieces: 'eigen', lively: 'vol', hangWiggle: true, moveTags: true };
export function setting(key) {
  const v = localStorage.getItem('sa.' + key);
  return v === null ? DEFAULTS[key] : JSON.parse(v);
}
// Deze keuzes gaan mee naar je andere apparaten (js/cloud.js); geluid, camera en automatisch analyseren blijven per apparaat.
export const SHARED = ['depth', 'showBest', 'soundSet', 'myOpenings', 'openingAuto', 'coachGame', 'coachWarn', 'notation', 'board', 'pieces', 'lively', 'hangWiggle', 'moveTags'];
export function setSetting(key, value) {
  const text = JSON.stringify(value);
  if (SHARED.includes(key) && localStorage.getItem('sa.' + key) !== text) localStorage.setItem('sa.sharedAt', JSON.stringify({ ...sharedAt(), [key]: Date.now() }));
  localStorage.setItem('sa.' + key, text);
  changed();
  if (IS_EXTENSION && chrome.storage?.local) chrome.storage.local.set({ [key]: value });
}

export const sharedAt = () => JSON.parse(localStorage.getItem('sa.sharedAt') || '{}'); // wanneer je een keuze wijzigde
// cb(meteen) als er hier iets is bewaard dat naar de cloud kan; meteen = een potje, dat hoort direct op je andere apparaten
const changeSubs = new Set();
export function onChanged(cb) { changeSubs.add(cb); }
export function changed(now = false) { for (const cb of changeSubs) cb(now); }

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
  await mem?.then(m => m.set(a.id, a));
  tabs?.postMessage('changed');
  changed(true);
  if (await server()) {
    fetch('/api/analyses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a) }).catch(() => {});
  }
}

// Analyses uit de cloud: in één keer bewaren
export async function putAnalyses(list) {
  const d = await db();
  await new Promise((resolve, reject) => {
    const tx = d.transaction('analyses', 'readwrite');
    for (const a of list) tx.objectStore('analyses').put(a);
    tx.oncomplete = resolve;
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
  const m = await mem;
  for (const a of list) m?.set(a.id, a);
  tabs?.postMessage('changed');
}

// Alle analyses blijven na de eerste keer lezen in het geheugen, zodat wisselen van pagina meteen gaat.
let mem = null; // Promise<Map<id, analyse>>
const tabs = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('schaakanalyse'); // een ander tabblad bewaarde iets
if (tabs) tabs.onmessage = () => { if (!upgrading) mem = null; };

const outdated = a => a.positions && a.pgn && a.review?.v !== REVIEW_VERSION;

// Eén analyse ophalen met een bijgewerkte samenvatting (gemaakt met een oudere classificatie: opnieuw berekenen
// uit de bewaarde engine-lijnen en opslaan).
export async function upgradeAnalysis(a) {
  if (!outdated(a)) return a;
  let r = null;
  try { r = refreshedReview(a, await openings().catch(() => null)); } catch (e) { console.warn('Review bijwerken', a.id, e); }
  if (!r) return a;
  await idb('readwrite', s => s.put(r)).catch(() => {});
  mem?.then(m => m.set(r.id, r));
  return r;
}

// Hetzelfde voor alle analyses, maar dan op de achtergrond in een worker: bij veel partijen duurt het tientallen
// seconden, en daar mag geen pagina op wachten. Tot die tijd staan er de oude samenvattingen.
let upgrading = false;
const upgradeSubs = new Set();
// cb() zodra alles is bijgewerkt; geeft een functie terug om te stoppen met luisteren
export function onUpgraded(cb) { upgradeSubs.add(cb); return () => upgradeSubs.delete(cb); }

async function upgradeAll(map) {
  const todo = [...map.values()].filter(outdated).sort((a, b) => (b.date || '').localeCompare(a.date || '')); // nieuwste eerst
  if (upgrading || !todo.length) return;
  upgrading = true;
  let worker = null;
  try { worker = new Worker(new URL('./review-worker.js', import.meta.url), { type: 'module' }); } catch { /* dan hier, met pauzes */ }
  const inWorker = a => new Promise((resolve, reject) => {
    worker.onmessage = e => resolve(e.data.review);
    worker.onerror = () => reject(new Error('worker'));
    worker.postMessage(a);
  });
  try {
    for (const a of todo) {
      if (map.get(a.id) !== a) continue; // intussen opnieuw geanalyseerd
      if (worker) {
        try {
          const review = await inWorker(a);
          if (!review || map.get(a.id) !== a) continue;
          const r = { ...a, review };
          map.set(a.id, r);
          await idb('readwrite', s => s.put(r)).catch(() => {});
          continue;
        } catch { worker.terminate(); worker = null; }
      }
      await new Promise(res => setTimeout(res, 60));
      await upgradeAnalysis(a);
    }
  } finally {
    worker?.terminate();
    upgrading = false;
    for (const cb of [...upgradeSubs]) cb();
  }
}

async function loadAnalyses() {
  const map = new Map(((await idb('readonly', s => s.getAll()).catch(() => [])) || []).map(a => [a.id, a]));
  if (await server()) {
    try {
      const idx = await (await fetch('/analyses/index.json')).json();
      for (const it of idx) if (!map.has(it.id)) map.set(it.id, { ...it, summaryOnly: true });
    } catch {}
  }
  setTimeout(() => upgradeAll(map), 1500); // eerst de pagina laten verschijnen
  return map;
}

export async function allAnalyses() {
  mem ||= loadAnalyses();
  return [...(await mem).values()];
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

// Back-up: al je analyses, favorieten en trainingsvoortgang in één bestand (om te verhuizen naar een andere browser/computer)
export async function exportBackup() {
  return { app: 'schaakanalyse', version: 1, exported: new Date().toISOString(), user: setting('user'), training: setting('training'), daily: setting('daily'), puzzles: setting('puzzles'), analyses: await fullAnalyses(), live: savedGames(), favorites: await exportFavorites() };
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
  await importFavorites(data.favorites);
  if (data.training && !setting('training')) setSetting('training', data.training);
  if (data.daily && !setting('daily')) setSetting('daily', data.daily);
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
// fresh: chess.com zet een doorgeefserver (CDN) voor de API die een partijlijst soms nog minuten in de oude versie uitdeelt,
// ook als je om een nieuwe vraagt. Met een tijdstempel achter het adres komt het antwoord van chess.com zelf. Alleen
// gebruiken als iemand erop zit te wachten (openen, verversen, partij opzoeken), zodat we chess.com niet onnodig belasten.
const jsonCache = new Map(); // url -> { t, p }
function getJson(url, timeoutMs = 45000, fresh = false, maxAge = 60000) {
  const hit = jsonCache.get(url);
  if (hit && Date.now() - hit.t < maxAge && (hit.fresh || !fresh)) return hit.p;
  const p = (async () => {
    let r;
    // Eén keer opnieuw proberen bij een haperende verbinding (chess.com is soms traag); niet bij "niet gevonden".
    for (let attempt = 0; ; attempt++) {
      try {
        // no-cache: de browser mag een eerder antwoord alleen gebruiken als chess.com zegt dat het niet veranderd is
        // (ETag, kort 304-antwoord). Anders kan een nieuwe partij minutenlang uit de browsercache wegblijven.
        const direct = fresh && attempt === 0; // lukt dat niet, dan gewoon via de doorgeefserver
        r = await fetch(direct ? `${url}?t=${Math.floor(Date.now() / 15000)}` : url, { cache: direct ? 'no-store' : 'no-cache', ...(AbortSignal.timeout ? { signal: AbortSignal.timeout(timeoutMs) } : {}) });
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
  jsonCache.set(url, { t: Date.now(), p, fresh });
  p.catch(() => { if (jsonCache.get(url)?.p === p) jsonCache.delete(url); });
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
export async function archives(user, timeoutMs, fresh = false) {
  const url = archivesUrl(user);
  const j = await getJson(url, timeoutMs, fresh);
  const list = j.archives || [];
  cachePut({ url, t: Date.now(), archives: list });
  return list;
}
export async function monthGames(url, timeoutMs, fresh = false) {
  const hit = await cacheGet(url);
  if (hit?.closed) return hit.games;
  let j;
  try { j = await getJson(url, timeoutMs, fresh && !monthClosed(url)); } catch (e) {
    if (e.notFound) return []; // staat al in de lijst, maar bestaat nog niet: de andere maanden gewoon laten zien
    throw e;
  }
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

// De partijen van de laatste `months` maanden. list = maand-URL's van nieuw naar oud, get haalt de partijen van één maand.
// Rond de maandwisseling staat de nieuwe maand al in de lijst terwijl chess.com nieuwe partijen nog een paar uur bij de
// oude maand zet. Een vorige maand die nog niet voorbij is (monthClosed) komt er daarom extra bij. Staat er dan nog niets in
// (nog niet gespeeld deze maand), dan kijken we verder terug, hoogstens een half jaar.
async function latestGames(list, months, user, get) {
  let n = months + list.slice(1, 3).filter(url => !monthClosed(url)).length;
  const perMonth = await Promise.all(list.slice(0, n).map(get));
  let out = recordsOf(perMonth, user);
  for (const end = n + 6; !out.length && n < Math.min(end, list.length); n++) out = recordsOf([await get(list[n])], user);
  return out;
}

// Partijen van de laatste maanden (maanden tegelijk ophalen = sneller).
export async function recentGames(user, months = 1, timeoutMs = 45000, fresh = false) {
  // kopie omdraaien: archives() geeft de gedeelde (gecachte) lijst terug, reverse() zou die zelf omdraaien
  const list = [...(await archives(user, timeoutMs, fresh))].reverse();
  return latestGames(list, months, user, url => monthGames(url, timeoutMs, fresh));
}

// Dezelfde lijst uit de eigen kopie, zonder chess.com (kan iets verouderd zijn). null als er niets is.
export async function cachedRecentGames(user, months = 1) {
  const arch = await cacheGet(archivesUrl(user));
  if (!arch?.archives?.length) return null;
  const games = await latestGames([...arch.archives].reverse(), months, user, async url => (await cacheGet(url))?.games || []);
  return games.length ? games : null;
}

// Ratingverschil per partij (Map id -> verschil) voor deze partijen van één speler. Leest de maandarchieven van nieuw naar
// oud, tot ook van de oudste partij de vorige in hetzelfde tempo gevonden is (hoogstens een half jaar verder terug).
export async function ratingChangesFor(user, games) {
  const rated = games.filter(g => g.source === 'chess.com' && g.rated && g.playerColor);
  if (!user || !rated.length) return new Map();
  const monthOf = t => new Date(t * 1000).toISOString().slice(0, 7).replace('-', '/');
  const times = rated.map(g => g.endTime);
  const newest = Math.max(...times);
  // een dag marge: rond de maandwisseling kan een partij in het archief van de maand ernaast staan
  const from = monthOf(newest + 86400);
  const to = monthOf(Math.min(...times) - 86400);
  const fresh = Date.now() / 1000 - newest < 3600; // net gespeeld: niet de oude lijst van de doorgeefserver
  const list = [...(await archives(user, 45000, fresh))].reverse().filter(url => url.slice(-7) <= from);
  // per tempo de oudste partij die we willen weten; daarvóór moet er nog een gevonden worden
  const need = new Map();
  for (const g of rated) need.set(g.timeClass, Math.min(g.endTime, need.get(g.timeClass) ?? Infinity));
  const perMonth = [];
  let extra = 0;
  for (const url of list) {
    if (url.slice(-7) < to && ++extra > 6) break;
    const games = await monthGames(url, 45000, fresh);
    perMonth.push(games);
    for (const g of games) if (g.rated && g.rules === 'chess' && g.end_time < need.get(g.time_class)) need.delete(g.time_class);
    if (!need.size) break;
  }
  return ratingChanges(recordsOf(perMonth, user));
}

// Jouw afgelopen partijen tegen deze speler, uit het archief van díe speler (nieuwste eerst). Chess.com werkt de archieven
// per speler bij: een net gespeelde partij staat soms al bij je tegenstander terwijl hij in jouw lijst nog ontbreekt.
// isNew = staat nog niet in je eigen (bewaarde) lijst, terwijl die wel zo ver teruggaat.
export async function gamesAgainst(opponent, user = setting('user')) {
  const me = user.toLowerCase();
  const list = [...(await archives(opponent, 45000, true))].reverse().slice(0, 3);
  const out = [];
  for (const url of list) {
    if (out.length && monthClosed(url)) break; // rond de maandwisseling ook in de maand ervoor kijken
    const games = (await monthGames(url, 45000, true)).filter(g => [g.white.username, g.black.username].some(n => n?.toLowerCase() === me));
    out.push(...recordsOf([games], user));
  }
  const own = await cachedRecentGames(user).catch(() => null);
  const have = new Set(own?.map(g => g.id));
  return out.filter(g => g.plies > 0).sort((a, b) => b.endTime - a.endTime)
    .map(g => ({ ...g, isNew: !!own && !have.has(g.id) && g.endTime > own.at(-1).endTime }));
}

// ---------- gevonden potjes ----------
// Bij je tegenstander gevonden, terwijl chess.com ze nog niet in jouw lijst heeft. We bewaren ze zelf: dan staan ze meteen tussen je
// partijen en in de cloud, die ze ook uitrekent als je de app sluit (sync/calc.js).
const FOUND_MAX = 40;
const readFound = () => JSON.parse(localStorage.getItem('sa.found') || '[]');
export const foundGames = (user = setting('user')) => readFound().filter(g => colorOf(g, user));
// Ook gebruikt voor wat uit de cloud komt. true = er zat iets nieuws bij
export function keepFound(list) {
  const old = readFound();
  const have = new Set(old.map(g => g.id));
  const add = list.filter(g => g?.id && g.pgn && !have.has(g.id));
  if (!add.length) return false;
  try { localStorage.setItem('sa.found', JSON.stringify([...add, ...old].sort((a, b) => b.endTime - a.endTime).slice(0, FOUND_MAX))); } catch (e) { console.warn('Gevonden potje bewaren', e); return false; }
  return true;
}
// Alleen potjes van jou die in je eigen lijst ontbreken
export async function addFound(list) {
  const user = setting('user');
  const own = await cachedRecentGames(user, 2).catch(() => null);
  const have = new Set(own?.map(g => g.id));
  const since = own?.at(-1).endTime ?? Date.now() / 1000 - 30 * 86400;
  const add = list.filter(g => colorOf(g, user) && !have.has(g.id) && g.endTime > since).map(({ isNew, ...g }) => g);
  if (keepFound(add)) changed(true);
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
    try { list = [...(await archives(u, 45000, true))].reverse().slice(0, 12); } catch { continue; }
    for (const url of list) {
      const games = await monthGames(url, 45000, true);
      const g = games.find(x => (x.url || '').endsWith('/' + numId) || gameId(x) === 'cc-' + numId);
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
