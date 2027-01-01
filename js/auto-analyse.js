// Analyseren op de achtergrond: één rij voor de hele app (startpagina, training, automatisch).
// - "Alle X analyseren": alle engines tegelijk (snel).
// - Automatisch: nieuwe afgelopen partijen, met maar 2 engines, zodat je computer niet volloopt.
// De rij blijft doorlopen als je naar een andere pagina gaat (zolang de app open staat).
import * as store from './store.js';
import { borrowEngines, returnEngines, poolSize } from './engine-web.js';
import { analyseGameRecord } from '../lib/analyse-game.js';
import { PRACTICE_EVENT } from './practice.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));

const queue = [];
const listeners = new Set();
let running = false;
let current = null; // { rec, k, n }
let done = 0;
let total = 0;
let full = false; // true = alle engines, false = rustig (2 engines)
let stopFlag = false;
let paused = 0;
let lastError = null;
let emitT = 0;
let urgent = null; // id van de partij die voorrang kreeg (komt vooraan, ook na sorteren)
let jump = false;  // true = huidige partij onderbreken voor de partij met voorrang
let engines = [];  // geleende engines (gedeeld met de reviewpagina, zie engine-web.js)

// Afgelopen partij die de moeite waard is (geen afgebroken partij van 2 zetten, geen oefenpartij)
export function isAnalysable(g) {
  return !!g.pgn && (g.plies || 0) >= 6 && ['win', 'loss', 'draw'].includes(g.outcome) && !g.pgn.includes(PRACTICE_EVENT);
}

export function state() {
  return {
    running, done, total, queued: queue.length, full, error: lastError,
    current: current ? { id: current.rec.id, opponent: current.rec.opponent, k: current.k, n: current.n } : null,
    ids: new Set([...queue.map(r => r.id), ...(current ? [current.rec.id] : [])]),
  };
}
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(extra = {}) {
  const s = { ...state(), ...extra };
  for (const fn of [...listeners]) { try { fn(s); } catch (e) { console.warn(e); } }
}
function emitSoon() {
  const now = performance.now();
  if (now - emitT > 400) { emitT = now; emit(); }
}

// records: partij-records (zoals store.recentGames ze geeft). De rij loopt altijd van nieuw naar oud. Geeft het aantal nieuw toegevoegde terug.
export function enqueue(records, { fast = false } = {}) {
  const have = state().ids;
  let added = 0;
  for (const r of records) {
    if (!r?.id || have.has(r.id) || !isAnalysable(r)) continue;
    queue.push(r);
    have.add(r.id);
    added++;
  }
  total += added;
  // nieuwste partij eerst, ook als er al een rij liep (je wilt je laatste partij het snelst zien)
  queue.sort((a, b) => (b.id === urgent) - (a.id === urgent) || (b.endTime || 0) - (a.endTime || 0));
  if (fast) full = true;
  if (added && !running) run();
  emit();
  return added;
}

// "Nu analyseren": deze partij meteen. Loopt er al een andere, dan wordt die onderbroken
// en daarna als eerste weer opgepakt (opnieuw vanaf het begin); daarna gaat de rij gewoon verder.
export function prioritize(rec) {
  if (!rec?.id || !isAnalysable(rec) || current?.rec.id === rec.id) return;
  const i = queue.findIndex(r => r.id === rec.id);
  if (i >= 0) queue.splice(i, 1); else total++;
  queue.unshift(rec);
  urgent = rec.id;
  full = true; // je wacht erop: alle engines
  if (!running) run();
  else if (current) { jump = true; abortCurrent(); }
  emit();
}

export function stop() {
  queue.length = 0;
  urgent = null;
  stopFlag = true;
  abortCurrent();
  emit();
}
// De stelling waar de engines nu aan rekenen afbreken, zodat de rij meteen reageert (niet pas na de tijdslimiet).
// Alleen als de rij zelf aan het rekenen is: tijdens een pauze rekent de reviewpagina op dezelfde engines.
function abortCurrent() {
  if (current && paused === 0) engines.forEach(e => e.stop());
}
export function remove(id) {
  const i = queue.findIndex(r => r.id === id);
  if (i >= 0) { queue.splice(i, 1); total = Math.max(0, total - 1); emit(); }
}
// Even pauzeren (bijv. terwijl de reviewpagina zelf een partij analyseert): de partij die bezig was, komt vooraan terug.
export function pause() { abortCurrent(); paused++; }
export function resume() { paused = Math.max(0, paused - 1); }

async function run() {
  running = true;
  stopFlag = false;
  lastError = null;
  engines = [];
  let poolFull = null;
  try {
    const openings = await store.openings();
    while (queue.length && !stopFlag) {
      while (paused > 0 && !stopFlag) await sleep(400);
      if (stopFlag) break;
      const rec = queue.shift();
      if (urgent && rec.id !== urgent && queue.some(r => r.id === urgent)) { // voorrang kwam er net tussen
        queue.splice(queue.findIndex(r => r.id === urgent) + 1, 0, rec);
        continue;
      }
      if (rec.id === urgent) urgent = null;
      if (await store.getAnalysis(rec.id)) { done++; emit(); continue; } // al geanalyseerd (bijv. via de reviewpagina)
      if (poolFull !== full) {
        if (engines.length) returnEngines();
        engines = [];
        engines = await borrowEngines(full ? poolSize() : Math.min(2, poolSize()));
        poolFull = full;
      }
      current = { rec, k: 0, n: (rec.plies || 40) + 1 };
      jump = false;
      emit();
      let a;
      try {
        a = await analyseGameRecord(engines, rec, {
          depth: Math.min(14, store.setting('depth') || 14), multipv: 2, movetime: 1500, openings,
          shouldStop: () => stopFlag || paused > 0 || jump,
          onProgress: (k, n) => { current.k = k; current.n = n; emitSoon(); },
        });
      } catch (e) {
        current = null;
        if (jump && !stopFlag) { jump = false; queue.splice(1, 0, rec); emit(); continue; } // na de partij met voorrang
        if (paused > 0 && !stopFlag) { queue.unshift(rec); continue; } // na de pauze opnieuw
        if (stopFlag) break;
        throw e;
      }
      await store.saveAnalysis(a);
      done++;
      current = null;
      emit({ saved: a });
    }
  } catch (e) {
    lastError = e.message;
    console.warn('Achtergrond-analyse', e);
  } finally {
    if (engines.length) returnEngines();
    engines = [];
    running = false;
    current = null;
    const finished = done;
    if (!queue.length) { done = 0; total = 0; full = false; }
    emit({ finished });
  }
}

// ---------- automatisch: nieuwe afgelopen partijen ----------
// Alleen partijen die zijn afgelopen nadat automatisch analyseren aan ging (oudere partijen: knop "Alle X analyseren").
let autoT = null;
let checking = false;
export async function autoCheck() {
  if (checking || !store.setting('autoAnalyse')) return;
  const user = store.setting('user');
  if (!user) return;
  let since = store.setting('autoSince');
  if (!since) { since = Math.floor(Date.now() / 1000) - 86400; store.setSetting('autoSince', since); }
  checking = true;
  try {
    const months = new Date().getDate() <= 2 ? 2 : 1; // net een nieuwe maand: ook de vorige bekijken
    const own = await store.recentGames(user, months, 45000);
    const listed = new Set(own.map(g => g.id));
    const games = [...own, ...store.foundGames(user).filter(g => !listed.has(g.id))].sort((a, b) => b.endTime - a.endTime);
    const have = new Set((await store.allAnalyses()).map(a => a.id));
    // games: nieuwste eerst. Met een limiet tellen alleen de laatste X partijen mee (ook als die al geanalyseerd zijn),
    // zodat er na veel spelen niet een lange rij oude partijen op de achtergrond gaat rekenen.
    const max = store.setting('autoMax') || 0;
    let fresh = games.filter(g => g.endTime >= since && isAnalysable(g));
    if (max > 0) fresh = fresh.slice(0, max);
    const todo = fresh.filter(g => !have.has(g.id));
    if (todo.length) enqueue(todo);
  } catch { /* chess.com even niet bereikbaar: volgende keer weer */ }
  finally { checking = false; }
}
export function startAuto() {
  clearInterval(autoT);
  autoCheck();
  autoT = setInterval(() => { if (document.visibilityState === 'visible') autoCheck(); }, 4 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') autoCheck(); });
}
