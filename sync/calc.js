// Berekent nieuwe potjes terwijl de app dicht is: kijkt elke paar minuten bij chess.com en rekent in kleine stukjes, want per keer
// mag dit maar zo'n 30 seconden rekentijd kosten. Het resultaat is hetzelfde als in de app (zelfde engine en lib/).
// Bewaard in dit object: 'job:<nieuwste eerst>:<speler>:<id>' = partij, 'cur' = waar we zijn, 'marks' = wat we al ophaalden.
import { DurableObject } from 'cloudflare:workers';
import openings from '../data/openings.json';
import { parseGame } from '../lib/game.js';
import { analyseBlock, finishAnalysis, positionBlocks } from '../lib/analyse-game.js';
import { createEngine } from './engine.js';
import { monthGames } from './games.js';
import { saveItems } from './save.js';

const EVERY = 5 * 60 * 1000;
const DAYS = 30; // niet verder terug dan dit
const DAY_MAX = 300; // potjes per dag, ruim binnen de gratis grens
const DEPTH = 14; // zoals in de app
const NODES = 800000; // in plaats van de tijdslimiet van de app
const TRIES = 5;

const month = d => `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
const good = g => g.pgn && g.plies >= 6 && ['win', 'loss', 'draw'].includes(g.outcome); // als isAnalysable in js/auto-analyse.js

async function pack(v) {
  const buf = new Uint8Array(await new Response(new Blob([JSON.stringify(v)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192));
  return `z:${btoa(s)}`;
}

export class Calc extends DurableObject {
  get kv() { return this.ctx.storage; }

  async wake() { if (await this.kv.getAlarm() === null) await this.kv.setAlarm(Date.now() + 1000); }

  // Gevonden potjes uit de app: niet wachten tot chess.com ze in de lijst zet
  async add(user, games) {
    await this.enqueue(user, games, 'app');
    this.added = true; // rekent hij net? Dan gaat hij hierna meteen door
    const at = await this.kv.getAlarm();
    if (at === null || at > Date.now() + 1000) await this.kv.setAlarm(Date.now() + 500);
  }

  async alarm() {
    // Vangnet: wordt dit halverwege afgebroken (te veel rekentijd), dan gaan we over een minuut verder
    await this.kv.setAlarm(Date.now() + 60000);
    await this.kv.sync();
    let wait = EVERY;
    try {
      const last = await this.kv.get('checked') || 0;
      if (Date.now() - last >= EVERY - 5000) {
        await this.kv.put('checked', Date.now());
        await this.check();
      }
      if (await this.work()) wait = 50;
    } catch (e) {
      console.error(e);
      this.engine = null;
      await this.report({ error: String(e.message).slice(0, 200), errorAt: new Date().toISOString() });
    }
    if (this.added) wait = Math.min(wait, 1000);
    this.added = false;
    await this.kv.setAlarm(Date.now() + wait);
  }

  // Hoe ver zijn we met de potjes van deze speler? { now: { id, opponent, k, n } | null, waiting: [id's] }
  async progress(user) {
    const jobs = [...await this.kv.list({ prefix: 'job:' })];
    const cur = await this.kv.get('cur');
    const [key, job] = jobs[0] || [];
    const day = await this.kv.get('day');
    const full = day?.day === new Date().toISOString().slice(0, 10) && day.n >= DAY_MAX && cur?.key !== key; // morgen verder
    const now = job?.user === user && !full
      ? { id: job.rec.id, opponent: job.rec.opponent, k: cur?.key === key ? cur.positions.filter(Boolean).length : 0, n: job.rec.plies + 1 } : null;
    return { now, waiting: jobs.filter(([, j]) => j.user === user && j.rec.id !== now?.id).map(([, j]) => j.rec.id) };
  }

  async report(more) {
    const s = { ...await this.kv.get('status'), ...more };
    await this.kv.put('status', s);
    await this.env.DB.prepare("INSERT INTO status (k, v) VALUES ('calc', ?1) ON CONFLICT (k) DO UPDATE SET v = ?1").bind(JSON.stringify(s)).run();
  }

  async known(user, ids) {
    const { results } = await this.env.DB.prepare("SELECT id FROM items WHERE user = ?1 AND kind = 'analysis' AND id IN (SELECT value FROM json_each(?2))").bind(user, JSON.stringify(ids)).all();
    return new Set(results.map(r => r.id));
  }

  // ---------- nieuwe potjes zoeken ----------
  async check() {
    const marks = await this.kv.get('marks') || {};
    const { results } = await this.env.DB.prepare('SELECT user FROM seq').all(); // wie de cloud heeft aangezet
    const allowed = this.env.USERS.split(',');
    const now = new Date();
    const before = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    let via = null;
    for (const { user } of results.filter(r => allowed.includes(r.user))) {
      const mine = marks[user] || {};
      const next = {};
      // rond de maandwisseling zet chess.com nieuwe partijen nog bij de vorige maand
      const months = [month(now), ...(now.getUTCDate() <= 2 || !mine[month(before)] ? [month(before)] : [])];
      if (mine[month(before)]) next[month(before)] = mine[month(before)];
      for (const m of months) {
        const { games, mark } = await monthGames(user, m, mine[m]);
        via = mark.via || via;
        if (games && !await this.enqueue(user, games, mark.via)) { await this.report({ ids: false }); continue; }
        next[m] = mark;
      }
      marks[user] = next;
    }
    await this.kv.put('marks', marks);
    await this.report({ at: now.toISOString(), via, users: results.length, waiting: (await this.kv.list({ prefix: 'job:' })).size, error: null });
  }

  async enqueue(user, games, via) {
    const have = await this.known(user, games.map(g => g.id));
    // Uit de PGN-lijst leiden we het nummer van een partij zelf af. Pas rekenen als dat klopt met wat de app bewaarde,
    // anders zou elk potje er dubbel in komen.
    if (via === 'pgn' && games.length) {
      if (have.size) await this.kv.put('idsOk', true);
      else if (!await this.kv.get('idsOk')) return false;
      await this.report({ ids: true });
    }
    const since = Date.now() / 1000 - DAYS * 86400;
    const skip = new Set(await this.kv.get('skip') || []);
    for (const g of games) {
      if (g.endTime < since || !good(g) || have.has(g.id) || skip.has(g.id)) continue;
      await this.kv.put(`job:${String(99999999999 - Math.floor(g.endTime)).padStart(11, '0')}:${user}:${g.id}`, { user, rec: g });
    }
    return true;
  }

  // ---------- rekenen: één blok stellingen per keer. true = er is nog meer te doen ----------
  async work() {
    const [[key, job] = []] = await this.kv.list({ prefix: 'job:', limit: 1 });
    if (!key) return false;
    let cur = await this.kv.get('cur');
    if (cur?.key !== key) {
      const day = new Date().toISOString().slice(0, 10);
      const count = await this.kv.get('day');
      const n = count?.day === day ? count.n : 0;
      if (n >= DAY_MAX) return false;
      if ((await this.known(job.user, [job.rec.id])).size) { await this.kv.delete(key); return true; } // intussen op een apparaat berekend
      await this.kv.put('day', { day, n: n + 1 });
      cur = { key, positions: [], tries: 0 };
    }
    if (cur.tries >= TRIES) {
      await this.kv.put('skip', [...(await this.kv.get('skip') || []), job.rec.id].slice(-200));
      await this.kv.delete([key, 'cur']);
      await this.report({ skipped: (await this.kv.get('skip')).length });
      return true;
    }
    cur.tries++;
    await this.kv.put('cur', cur);
    await this.kv.sync();
    const game = parseGame(job.rec.pgn);
    const n = game.moves.length;
    const todo = positionBlocks(n, Infinity).find(b => b.some(i => !cur.positions[i]));
    if (todo) {
      this.engine ||= await createEngine();
      // ging het vorige keer mis, dan kleinere stukjes
      await analyseBlock(this.engine, game, todo.filter(i => !cur.positions[i]).slice(0, cur.tries > 1 ? 2 : 8), cur.positions, { depth: DEPTH, multipv: 2, nodes: NODES });
      await this.kv.put('cur', { ...cur, name: this.engine.name, tries: 0 });
      return true;
    }
    const a = finishAnalysis(job.rec, game, cur.positions, { name: cur.name, depth: DEPTH, multipv: 2, nodes: NODES, cloud: true }, openings);
    await saveItems(this.env.DB, job.user, 'cloud', [{ kind: 'analysis', id: a.id, t: Date.parse(a.analysedAt), gone: 0, data: await pack(a), base: null }]);
    await this.kv.delete([key, 'cur']);
    const s = await this.kv.get('status');
    await this.report({ made: (s?.made || 0) + 1, madeAt: a.analysedAt, waiting: Math.max(0, (s?.waiting || 1) - 1) });
    return true;
  }
}
