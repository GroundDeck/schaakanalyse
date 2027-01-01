// Gedeelde UCI-wrapper voor Stockfish. Werkt in Node (child process) en in de browser (Web Worker).
// Gebruik: const eng = new UciEngine(cmd => worker.postMessage(cmd)); worker.onmessage = e => eng.receive(e.data);
// Alle scores worden teruggegeven vanuit WIT gezien (cp > 0 = wit staat beter, mate > 0 = wit geeft mat).

export class UciEngine {
  constructor(send) {
    this.send = send;
    this.listeners = [];
    this.queue = Promise.resolve();
    this.name = 'Stockfish';
  }

  receive(data) {
    const text = typeof data === 'string' ? data : String(data);
    for (const line of text.split('\n')) {
      const l = line.trim();
      if (!l) continue;
      for (const fn of [...this.listeners]) fn(l);
    }
  }

  waitFor(predicate) {
    return new Promise(resolve => {
      const fn = line => {
        if (predicate(line)) {
          this.listeners = this.listeners.filter(x => x !== fn);
          resolve(line);
        }
      };
      this.listeners.push(fn);
    });
  }

  async init(options = {}) {
    const idLine = this.waitFor(l => l.startsWith('id name'));
    const ok = this.waitFor(l => l === 'uciok');
    this.send('uci');
    const id = await Promise.race([idLine, ok]);
    if (id.startsWith('id name')) this.name = id.slice(8);
    await ok;
    for (const [k, v] of Object.entries({ Hash: 32, ...options })) this.send(`setoption name ${k} value ${v}`);
    await this.ready();
    return this;
  }

  async ready() {
    const p = this.waitFor(l => l === 'readyok');
    this.send('isready');
    await p;
  }

  // Via dezelfde rij als analyse(): een engine die nog een stelling afmaakt (gedeelde engines),
  // krijgt ucinewgame pas daarna, nooit midden in een zoektocht.
  newGame() {
    const job = this.queue.then(async () => {
      this.send('ucinewgame');
      await this.ready();
    });
    this.queue = job.catch(() => {});
    return job;
  }

  // Analyseer één stelling. Geeft { depth, bestmove, lines: [{ uci, pv: [uci...], cp | mate }] } (wit-perspectief).
  // depth + movetime samen: de engine stopt bij wat het eerst bereikt is (tijdslimiet per stelling).
  // options: extra UCI-opties die vlak voor deze zoekopdracht gezet worden (bijv. UCI_Elo).
  // onInfo(result) wordt tijdens het rekenen aangeroepen (voor live weergave).
  analyse(fen, { depth = 14, multipv = 2, movetime = null, nodes = null, onInfo = null, options = null } = {}) {
    const job = this.queue.then(() => this._analyse(fen, { depth, multipv, movetime, nodes, onInfo, options }));
    this.queue = job.catch(() => {});
    return job;
  }

  async _analyse(fen, { depth, multipv, movetime, nodes, onInfo, options }) {
    const whiteToMove = fen.split(' ')[1] === 'w';
    const sign = whiteToMove ? 1 : -1;
    const lines = [];
    let maxDepth = 0;
    const onLine = l => {
      if (!l.startsWith('info ') || !l.includes(' pv ')) return;
      const t = l.split(' ');
      const get = key => { const i = t.indexOf(key); return i >= 0 ? t[i + 1] : undefined; };
      const d = parseInt(get('depth'), 10);
      const mpv = parseInt(get('multipv') || '1', 10);
      const si = t.indexOf('score');
      if (si < 0) return;
      if (t[si + 3] === 'lowerbound' || t[si + 3] === 'upperbound') return;
      const type = t[si + 1];
      const val = parseInt(t[si + 2], 10);
      const pv = t.slice(t.indexOf('pv') + 1);
      const entry = { uci: pv[0], pv, depth: d };
      if (type === 'cp') entry.cp = val * sign; else entry.mate = val * sign;
      lines[mpv - 1] = entry;
      if (d > maxDepth) maxDepth = d;
      if (onInfo && mpv === 1) onInfo({ depth: d, lines: lines.filter(Boolean) });
    };
    this.listeners.push(onLine);
    const done = this.waitFor(l => l.startsWith('bestmove'));
    for (const [k, v] of Object.entries(options || {})) this.send(`setoption name ${k} value ${v}`);
    this.send(`setoption name MultiPV value ${multipv}`);
    this.send(`position fen ${fen}`);
    const limits = [depth ? `depth ${depth}` : '', movetime ? `movetime ${movetime}` : '', nodes ? `nodes ${nodes}` : ''].filter(Boolean).join(' ');
    this.send(`go ${limits || 'depth 14'}`);
    const best = await done;
    this.listeners = this.listeners.filter(x => x !== onLine);
    const bm = best.split(' ')[1];
    const result = lines.filter(Boolean);
    if (bm === '(none)' || !result.length) return { depth: 0, bestmove: null, lines: [] };
    return { depth: maxDepth, bestmove: bm, lines: result };
  }

  stop() { this.send('stop'); }
  quit() { this.send('quit'); }
}
