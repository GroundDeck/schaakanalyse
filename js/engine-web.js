// Stockfish 19 lite in een Web Worker (werkt op een gewone webpagina én in de extensie).
import { UciEngine } from '../lib/uci.js';

export async function createEngine(options = {}) {
  const url = new URL('../vendor/stockfish/stockfish-19-lite-single.js', import.meta.url);
  const worker = new Worker(url);
  const engine = new UciEngine(cmd => worker.postMessage(cmd));
  worker.onmessage = e => { if (typeof e.data === 'string') engine.receive(e.data); };
  worker.onerror = e => console.error('Engine-fout', e);
  engine.worker = worker;
  engine.terminate = () => worker.terminate();
  await engine.init({ Hash: 32, ...options });
  return engine;
}

// Hoeveel engines tegelijk voor een volledige partij-analyse: één per processorkern,
// maar één kern vrij houden voor de rest van de computer, en maximaal 6.
export function poolSize() {
  const cores = navigator.hardwareConcurrency || 4;
  return Math.max(1, Math.min(6, cores - 1));
}

// Meerdere engines tegelijk starten (elk in een eigen Web Worker, kleinere hashtabel per engine).
export async function createEnginePool(n = poolSize()) {
  const results = await Promise.allSettled(Array.from({ length: n }, () => createEngine({ Hash: 16 })));
  const ok = results.filter(r => r.status === 'fulfilled').map(r => r.value);
  if (!ok.length) throw results[0].reason;
  return ok;
}

// Gedeelde engines voor hele partijen (de analyse-rij en de reviewpagina). Opstarten kost tijd en geheugen,
// dus wie engines nodig heeft leent ze hier en geeft ze daarna terug. Een minuut zonder gebruik: afsluiten.
const IDLE_MS = 60000;
const shared = { engines: [], adding: null, users: 0, idleT: null };

export async function borrowEngines(n = poolSize()) {
  shared.users++;
  clearTimeout(shared.idleT);
  try {
    while (shared.engines.length < n) {
      const before = shared.engines.length;
      shared.adding ||= createEnginePool(n - before)
        .then(list => { shared.engines.push(...list); })
        .finally(() => { shared.adding = null; });
      await shared.adding;
      if (shared.engines.length === before) break; // geen extra engine bij te maken: verder met wat er is
    }
  } catch (e) {
    if (!shared.engines.length) { returnEngines(); throw e; }
    // een deel startte niet: verder met de engines die er al zijn
  }
  return shared.engines.slice(0, n);
}

// stop = lopende zoektochten afbreken (bijv. als de pagina wordt verlaten)
export function returnEngines({ stop = false } = {}) {
  if (stop) shared.engines.forEach(e => e.stop());
  shared.users = Math.max(0, shared.users - 1);
  if (shared.users) return;
  clearTimeout(shared.idleT);
  shared.idleT = setTimeout(() => {
    if (shared.users) return;
    shared.engines.forEach(e => e.terminate());
    shared.engines = [];
  }, IDLE_MS);
}

// Live-analyse van één stelling, met annuleren als de stelling verandert.
export class LiveAnalyser {
  constructor() {
    this.enginePromise = null;
    this.token = 0;
    this.cache = new Map();
    this.busy = 0; // gewone opdrachten die nu lopen of wachten
    this.waiting = []; // rekenwerk tussendoor (quiet) dat op een vrije engine wacht
    this.quietToken = 0;
    this.onResult = null; // (fen, uitkomst, klaar): kijkt mee met alles wat er uitgerekend wordt
  }
  engine() {
    this.enginePromise ||= createEngine();
    return this.enginePromise;
  }
  async analyse(fen, { depth = 16, multipv = 5, movetime = null, onUpdate }) {
    const key = `${fen}|${multipv}`;
    const cached = this.cache.get(key);
    if (cached && cached.depth >= depth) { onUpdate?.(cached, true); return cached; }
    const my = ++this.token;
    this.busy++;
    let res;
    try {
      const eng = await this.engine();
      eng.stop();
      await this.running;
      if (my !== this.token) return null; // inmiddels vervangen door een nieuwere stelling
      const job = eng.analyse(fen, {
        depth, multipv, movetime,
        onInfo: r => { if (my === this.token && r.depth >= 6) { onUpdate?.(r, false); this.onResult?.(fen, r, false); } },
      });
      this.running = job.catch(() => {});
      res = await job;
    } finally {
      if (!--this.busy) this.waiting.splice(0).forEach(go => go());
    }
    if (my !== this.token) return null;
    this.onResult?.(fen, res, true);
    // een met tijdslimiet afgebroken analyse telt als "diep genoeg" voor deze diepte
    if (movetime && res.depth < depth) res.depth = depth;
    this.cache.set(key, res);
    onUpdate?.(res, true);
    return res;
  }
  cancel() {
    this.token++;
    this.enginePromise?.then(e => e.stop());
  }

  // Tussendoor een stelling bekijken, zonder een gewone opdracht in de weg te zitten: die gaat altijd voor.
  // Alleen de laatste telt. De uitkomst gaat naar onResult, niet in de cache: daarvoor is hij niet grondig genoeg.
  async quiet(fen, { depth, movetime }) {
    const my = ++this.quietToken;
    const stale = () => my !== this.quietToken;
    if (this.quietBusy) this.enginePromise?.then(e => { if (!this.busy) e.stop(); });
    for (;;) {
      await new Promise(r => setTimeout(r, 40)); // snel doorbladeren: alleen rekenen waar je stilstaat
      if (this.busy) await new Promise(go => this.waiting.push(go));
      if (stale()) return;
      if (this.busy) continue;
      const eng = await this.engine();
      await this.running;
      if (stale()) return;
      if (this.busy) continue;
      this.quietBusy = true;
      const job = eng.analyse(fen, { depth, multipv: 1, movetime, onInfo: r => { if (!stale() && r.depth >= 8) this.onResult?.(fen, r, false); } });
      this.running = job.catch(() => {});
      const res = await job.finally(() => { this.quietBusy = false; });
      if (stale()) return;
      if (this.busy && res.depth < depth) continue; // afgebroken voor een gewone opdracht: daarna opnieuw
      this.onResult?.(fen, res, true);
      return;
    }
  }
  stopQuiet() { this.quietToken++; }
}
