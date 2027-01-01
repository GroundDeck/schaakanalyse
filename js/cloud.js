// Je potjes, favorieten en voortgang op al je apparaten, via een kleine opslag bij Cloudflare (map sync/).
// Alles blijft ook gewoon in deze browser staan; zonder internet werkt de app door en haalt hij het later in.
// - analyses, favorieten, live partijen en keuzes: de laatste wijziging telt
// - gevonden potjes (nog niet in je lijst bij chess.com): staan er meteen, en de cloud rekent ze uit
// - voortgang (training, puzzels, openingen): wordt samengevoegd, zie lib/cloud-merge.js
import * as store from './store.js';
import { favorites, goneFavorites, importFavorites, dropFavorites, favAt } from './favorites.js';
import { savedGames, goneGames, takeGames, removeGame, liveAt } from './live-store.js';
import { applyTheme } from './theme.js';
import { colorOf } from '../lib/chesscom.js';
import { mergeDoc, sameJson, DOCS } from '../lib/cloud-merge.js';

const LIVE = 'https://schaakanalyse-sync.unisync-watcher.workers.dev';
const url = () => (store.IS_SERVER && localStorage.getItem('sa.cloudUrl')) || LIVE; // ander adres: alleen om lokaal te testen
const USERS = ['elmopog', 'so3332', 'so33322']; // zie ook USERS in sync/wrangler.toml: de server controleert het echt
const CHUNK = 250000; // tekens per verzoek
const me = () => store.setting('user').toLowerCase();

// account = { user, code, on }: op dit apparaat. base = { voortgang: { rev, data, sent } }: waar dit apparaat vanaf werkt.
const read = k => JSON.parse(localStorage.getItem(k) || 'null');
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const account = () => read('sa.cloud');
export const canUse = () => USERS.includes(me());
export const isOn = () => { const a = account(); return !!a?.on && a.user === me(); };

// ---------- stand ----------
let status = { busy: false, error: null, at: null, left: 0, calc: null }; // calc = het berekenen als de app dicht is (sync/calc.js)
const subs = new Set();
export function onStatus(cb) { subs.add(cb); return () => subs.delete(cb); }
export const state = () => ({ ...status, on: isOn() });
function set(s) { status = { ...status, ...s }; for (const cb of [...subs]) cb(state()); }
const newsSubs = new Set();
// cb() als er iets van een ander apparaat is binnengekomen
export function onNews(cb) { newsSubs.add(cb); return () => newsSubs.delete(cb); }

const docSubs = new Set();
// cb(onderdeel) op het moment dat voortgang is samengevoegd, voor een pagina die zijn eigen kopie in het geheugen heeft
export function onDoc(cb) { docSubs.add(cb); }

// ---------- wat staat er al in de cloud? { user, dev, since, known: { 'soort id': t } } ----------
// dev = herkenning van dit apparaat; staat hier, zodat alles opnieuw binnenkomt als de browser zijn gegevens kwijt is
let dbp = null;
const db = () => (dbp ||= new Promise((resolve, reject) => {
  const r = indexedDB.open('schaakanalyse-cloud', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
}));
async function kv(mode, fn) {
  const tx = (await db()).transaction('kv', mode);
  const req = fn(tx.objectStore('kv'));
  return new Promise((resolve, reject) => { tx.oncomplete = () => resolve(req.result); tx.onerror = tx.onabort = () => reject(tx.error); });
}
async function loadMarks(user) {
  const m = await kv('readonly', s => s.get('marks')).catch(() => null);
  return m?.user === user ? m : freshMarks(user);
}
const freshMarks = user => ({ user, dev: crypto.randomUUID(), since: 0, known: {} });
const saveMarks = m => kv('readwrite', s => s.put(m, 'marks')).catch(e => console.warn('Cloudstand bewaren', e));

// ---------- verzoeken ----------
const MESSAGE = {
  code: 'De code klopt niet.', user: 'Deze gebruikersnaam mag de cloud niet gebruiken.', wait: 'Te vaak een verkeerde code. Probeer het over een uur opnieuw.',
  setup: 'De cloud is nog niet klaar voor gebruik.',
};
async function call(acc, marks, query, items = null, path = 'items') {
  let r;
  const body = items && JSON.stringify(items);
  try {
    r = await fetch(`${url()}/${path}?user=${encodeURIComponent(acc.user)}&dev=${marks.dev}${query}`, {
      method: items ? 'POST' : 'GET', cache: 'no-store', headers: { Authorization: `Bearer ${encodeURIComponent(acc.code)}` },
      ...(items ? { body, keepalive: body.length < 50000 } : {}), // keepalive: gaat ook door als je de app net sluit
      ...(AbortSignal.timeout ? { signal: AbortSignal.timeout(30000) } : {}),
    });
  } catch { throw new Error('De cloud is nu niet bereikbaar. Je gegevens staan gewoon nog op dit apparaat.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(MESSAGE[j.error] || `De cloud gaf een fout (${r.status}).`), { code: j.error });
  return j;
}

// Hoe vol is de cloud? { used, limit, games, mine, perGame, left: nog zoveel potjes, month: jouw potjes in de laatste 30 dagen }
export async function usage() {
  const acc = account();
  const u = await call(acc, await loadMarks(acc.user), '', null, 'usage');
  const since = Date.now() / 1000 - 30 * 86400;
  const month = (await store.allAnalyses()).filter(a => a.endTime > since && a.source === 'chess.com' && colorOf(a, acc.user)).length;
  return { ...u, left: Math.max(0, Math.floor((u.limit - u.used) / u.perGame)), month };
}

// ---------- rekent de cloud aan potjes van jou? ----------
// { now: { id, opponent, k, n } | null, ids: Set van alles wat de cloud nog gaat doen }
const NO_WORK = { now: null, ids: new Set() };
let work = NO_WORK;
let workT = 0;
let idle = 0;
const workSubs = new Set();
export const working = () => (isOn() ? work : NO_WORK);
export function onWork(cb) { workSubs.add(cb); return () => workSubs.delete(cb); }
const visible = () => document.visibilityState === 'visible';
const watching = () => !!document.querySelector('.games-page, .settings-page');
// Zolang de app in beeld is: is er iets nieuws van een ander apparaat of uit de cloud, dan halen we het meteen op.
export async function followWork() {
  clearTimeout(workT);
  if (!isOn() || !visible()) return;
  const acc = account();
  let w = null;
  let marks;
  try { marks = await loadMarks(acc.user); w = await call(acc, marks, '', null, 'calc'); } catch { /* volgende keer beter */ }
  clearTimeout(workT);
  if (w && still(acc)) {
    const before = work;
    work = { now: w.now, ids: new Set([...(w.now ? [w.now.id] : []), ...w.waiting]) };
    for (const cb of [...workSubs]) cb();
    if (w.rev > marks.since || status.error || [...before.ids].some(id => !work.ids.has(id))) sync();
  }
  // niets te doen? Kort na het openen nog een paar keer kijken (de cloud zoekt dan net naar nieuwe potjes), daarna rustiger
  idle = work.ids.size ? 0 : idle + 1;
  workT = setTimeout(followWork, !watching() ? 30000 : work.now ? 6000 : idle > 3 ? 15000 : 8000);
}

// Ingepakt (gzip) is een analyse ongeveer vier keer zo klein
async function pack(v) {
  const text = JSON.stringify(v);
  if (typeof CompressionStream === 'undefined') return text;
  const buf = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192));
  return 'z:' + btoa(s);
}
async function unpack(s) {
  if (!s.startsWith('z:')) return JSON.parse(s);
  const bytes = Uint8Array.from(atob(s.slice(2)), c => c.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}

// ---------- wat staat er hier? [{ kind, id, t, gone?, value? }] ----------
const time = s => Date.parse(s) || 0;
const analysisAt = a => Math.max(time(a.analysedAt), time(a.perspectiveFixedAt), 1);
async function localItems(user) {
  const out = [];
  const mine = a => colorOf(a, user) || (a.source === 'pgn' && !USERS.some(u => colorOf(a, u)));
  for (const a of await store.fullAnalyses()) if (a.positions && a.pgn && mine(a)) out.push({ kind: 'analysis', id: a.id, t: analysisAt(a), value: a });
  for (const g of store.foundGames(user)) out.push({ kind: 'game', id: g.id, t: Math.floor(g.endTime), value: g });
  for (const f of (await favorites()).values()) if (f.game.source === 'pgn' || colorOf(f.game, user)) out.push({ kind: 'fav', id: f.id, t: favAt(f), value: f });
  for (const [id, t] of Object.entries(goneFavorites())) out.push({ kind: 'fav', id, t, gone: 1 });
  for (const g of savedGames()) out.push({ kind: 'live', id: g.id, t: liveAt(g), value: g });
  for (const [id, t] of Object.entries(goneGames())) out.push({ kind: 'live', id, t, gone: 1 });
  const at = store.sharedAt();
  for (const k of store.SHARED) if (localStorage.getItem('sa.' + k) !== null) out.push({ kind: 'pref', id: k, t: at[k] || 1, value: store.setting(k) });
  return out;
}

// ---------- ophalen ----------
// Eerst bewaren, dan pas onthouden dat we het hebben: gaat er iets mis, dan halen we het de volgende keer gewoon opnieuw op
async function pull(acc, marks) {
  let news = false;
  for (let more = true; more;) {
    const r = await call(acc, marks, `&since=${marks.since}`);
    if (!still(acc)) return news;
    more = r.more;
    if (r.calc) set({ calc: r.calc });
    const got = { analysis: [], game: [], fav: [], live: [], pref: [], doc: [] };
    for (const x of r.items) {
      if (x.data === null && !x.gone) { marks.known[`${x.kind} ${x.id}`] = x.t; continue; } // van dit apparaat zelf
      try { got[x.kind]?.push({ ...x, value: x.gone ? null : await unpack(x.data) }); } catch (e) { console.warn('Uit de cloud lezen', x.id, e); }
    }
    const have = new Map((await store.allAnalyses()).map(a => [a.id, a]));
    const fresh = got.analysis.filter(x => x.value?.id === x.id && x.value.pgn && x.value.positions && !(have.has(x.id) && !have.get(x.id).summaryOnly && analysisAt(have.get(x.id)) >= x.t));
    if (!still(acc)) return news;
    if (fresh.length) await store.putAnalyses(fresh.map(x => x.value));
    store.keepFound(got.game.filter(x => x.value?.id === x.id).map(x => x.value));
    const favs = got.fav.filter(x => !x.gone).map(x => x.value);
    if (favs.length) await importFavorites(favs, true);
    if (got.fav.some(x => x.gone)) await dropFavorites(got.fav.filter(x => x.gone));
    takeGames(got.live.filter(x => !x.gone).map(x => x.value));
    for (const x of got.live) if (x.gone && savedGames().some(g => g.id === x.id && liveAt(g) < x.t)) removeGame(x.id, x.t);
    const at = store.sharedAt();
    for (const x of got.pref) {
      if (!store.SHARED.includes(x.id) || (at[x.id] || 1) > x.t) continue;
      localStorage.setItem('sa.' + x.id, JSON.stringify(x.value));
      at[x.id] = x.t;
    }
    if (got.pref.length) { localStorage.setItem('sa.sharedAt', JSON.stringify(at)); applyTheme(); }
    for (const x of got.doc) if (DOCS.includes(x.id)) takeDoc(x.id, x.value, x.rev);
    for (const x of r.items) { marks.known[`${x.kind} ${x.id}`] = x.t; marks.since = x.rev; }
    await saveMarks(marks);
    if (Object.values(got).some(l => l.length)) news = true;
    set({ left: more ? 1 : 0 });
  }
  return news;
}

// Voortgang uit de cloud samenvoegen met die van hier. Alles in één keer (zonder await), zodat er niets tussen kan komen.
function takeDoc(key, remote, rev) {
  const bases = read('sa.cloudBase') || {};
  const b = bases[key] || { rev: 0, data: null };
  // Was dit ons eigen bericht waarvan het antwoord nooit aankwam? Dan werkten we daar al vanaf.
  const base = b.sent !== undefined && sameJson(b.sent, remote) ? remote : b.data;
  const merged = mergeDoc(key, base, store.setting(key), remote);
  localStorage.setItem('sa.' + key, JSON.stringify(merged));
  write('sa.cloudBase', { ...bases, [key]: { rev, data: remote } });
  for (const cb of docSubs) cb(key);
}

// ---------- versturen ----------
async function push(acc, marks) {
  let again = false;
  const todo = (await localItems(acc.user)).filter(x => x.t > (marks.known[`${x.kind} ${x.id}`] ?? -1));
  const bases = read('sa.cloudBase') || {};
  for (const key of DOCS) {
    const value = store.setting(key);
    const b = bases[key] || { rev: 0, data: null };
    if (value != null && !sameJson(value, b.data)) todo.unshift({ kind: 'doc', id: key, t: Date.now(), base: b.rev, value });
  }
  for (let i = 0; i < todo.length;) {
    set({ left: todo.length - i });
    const batch = [];
    for (let size = 0; i < todo.length && batch.length < 40 && size < CHUNK; i++) {
      const { value, ...x } = todo[i];
      if (!x.gone) { x.data = await pack(value); size += x.data.length; }
      batch.push(x);
      if (x.kind === 'doc') { const all = read('sa.cloudBase') || {}; write('sa.cloudBase', { ...all, [x.id]: { rev: x.base, data: all[x.id]?.data ?? null, sent: value } }); }
    }
    if (!still(acc)) return false;
    const { saved } = await call(acc, marks, '', batch);
    if (!still(acc)) return false;
    const revs = new Map(saved.map(s => [`${s.kind} ${s.id}`, s.rev]));
    for (const x of batch) {
      const k = `${x.kind} ${x.id}`;
      if (x.kind !== 'doc') { marks.known[k] = Math.max(x.t, marks.known[k] ?? 0); continue; } // niet aangenomen = de cloud had al iets nieuwers
      if (!revs.has(k)) { again = true; continue; } // een ander apparaat was ons voor: eerst ophalen en samenvoegen
      const all = read('sa.cloudBase');
      write('sa.cloudBase', { ...all, [x.id]: { rev: revs.get(k), data: all[x.id].sent } });
    }
    await saveMarks(marks);
  }
  set({ left: 0 });
  return again;
}

// ---------- alles bij elkaar ----------
const still = acc => { const a = account(); return !!a?.on && a.user === acc.user && a.user === me(); };
let running = null;
let want = false;
let wantNow = false;
export function sync() {
  if (!isOn()) return Promise.resolve();
  if (running) { want = true; return running; }
  running = (async () => {
    set({ busy: true, error: null });
    let news = false;
    const round = async () => {
      const acc = account();
      const marks = await loadMarks(acc.user);
      for (let i = 0; i < 4; i++) {
        news = await pull(acc, marks) || news;
        if (!still(acc) || !await push(acc, marks)) break;
      }
    };
    try {
      // maar één tabblad tegelijk; de andere tabbladen krijgen het via de gedeelde opslag
      let got = false;
      const go = () => { got = true; return round(); };
      if (!navigator.locks) await round();
      else {
        // een tabblad dat de telefoon heeft stilgezet kan het slot vasthouden: daar wachten we niet eeuwig op
        const stop = new AbortController();
        const t = setTimeout(() => stop.abort(), 20000);
        try { await navigator.locks.request('schaakanalyse-cloud', { signal: stop.signal }, go); } catch (e) { if (got) throw e; await round(); } finally { clearTimeout(t); }
      }
      set({ busy: false, at: Date.now(), left: 0 });
    } catch (e) {
      console.warn('Cloud', e);
      set({ busy: false, error: e.message, code: e.code, left: 0 });
    }
    if (news) for (const cb of [...newsSubs]) cb();
    if (!work.ids.size) followWork();
  })().finally(() => { running = null; if (want) { const now = wantNow; want = wantNow = false; soon(now); } });
  return running;
}
// Even wachten op de cloud, maar nooit lang: dan gaan we zonder verder
export const settle = ms => (isOn() ? Promise.race([sync(), new Promise(r => setTimeout(r, ms))]) : Promise.resolve());

// Een potje gaat meteen; kleine dingen (keuzes, oefeningen) wachten even, zodat ze samen gaan
let soonT = 0;
let hurry = false;
function soon(now = false) {
  if (running) { want = true; wantNow ||= now; return; }
  hurry ||= now;
  clearTimeout(soonT);
  soonT = setTimeout(flush, hurry ? 50 : 4000);
}
function flush() { clearTimeout(soonT); soonT = 0; hurry = false; return sync(); }

// Aanzetten met de code. Gooit een fout met uitleg als het niet lukt.
export async function turnOn(code) {
  const user = me();
  const old = account();
  const acc = { user, code: code.trim(), on: true };
  const marks = freshMarks(user);
  await call(acc, marks, `&since=${Number.MAX_SAFE_INTEGER}`); // klopt de code?
  if (old && old.user !== user) {
    await flushOther(old);
    // Ander account op dit apparaat: wat hier staat is van de vorige en hoort niet bij deze. De voortgang begint bij wat er in
    // de cloud staat (die van de vorige blijft daar bewaard).
    for (const x of await localItems(user)) if (x.kind !== 'analysis') marks.known[`${x.kind} ${x.id}`] = x.t;
    await saveMarks(marks);
    write('sa.cloudBase', {});
    for (const key of DOCS) localStorage.removeItem('sa.' + key);
  }
  write('sa.cloud', acc);
  set({ error: null, code: null });
  await sync();
}
// Nog niet verstuurde voortgang van het vorige account eerst wegbrengen
async function flushOther(old) {
  const user = store.setting('user');
  await running;
  write('sa.user', old.user);
  write('sa.cloud', { ...old, on: true });
  try { await sync(); } finally { write('sa.user', user); write('sa.cloud', old); }
  const { error } = status;
  set({ error: null });
  if (error) throw new Error(`De voortgang van ${old.user} op dit apparaat kon niet eerst worden bewaard. ${error}`);
}
export function turnOff() { write('sa.cloud', { ...account(), on: false }); set({ error: null }); }

export function startCloud() {
  store.onChanged(now => { if (isOn()) soon(now); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { idle = 0; sync(); followWork(); } else if (soonT) flush(); });
  window.addEventListener('online', sync);
  window.addEventListener('hashchange', () => setTimeout(followWork, 300));
  setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 5 * 60 * 1000);
  return settle(8000);
}
