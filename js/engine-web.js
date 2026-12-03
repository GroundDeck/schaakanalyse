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

// Live-analyse van één stelling, met annuleren als de stelling verandert.
export class LiveAnalyser {
  constructor() {
    this.enginePromise = null;
    this.token = 0;
    this.cache = new Map();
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
    const eng = await this.engine();
    eng.stop();
    await this.running;
    if (my !== this.token) return null; // inmiddels vervangen door een nieuwere stelling
    const job = eng.analyse(fen, {
      depth, multipv, movetime,
      onInfo: r => { if (my === this.token && r.depth >= 6) onUpdate?.(r, false); },
    });
    this.running = job.catch(() => {});
    const res = await job;
    if (my !== this.token) return null;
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
}
