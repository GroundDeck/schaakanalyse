// De computer als tegenstander. Tot en met ~1500 speelt hij als een mens van dat niveau (Maia, in een worker); daarboven Stockfish.
// Lukt het laden van Maia niet (geen internet, oude browser), dan kiest lib/bot.js een zet met Stockfish.
import { pickBotMove, pickHumanMove } from '../lib/bot.js';

const WAIT_MS = 6000; // zo lang mag het laden duren; daarna deze zet met Stockfish, en de volgende keer weer proberen
let worker = null;
let asked = 0;
const open = new Map();

function ask(human, fens) {
  worker ||= start();
  const id = ++asked;
  return new Promise((ok, no) => {
    const t = setTimeout(() => { open.delete(id); no(new Error('Maia duurt te lang')); }, WAIT_MS);
    open.set(id, d => { clearTimeout(t); open.delete(id); if (d.moves) ok(d.moves); else no(new Error(d.error)); });
    worker.postMessage({ id, net: human.net, heat: human.heat, cut: human.cut, fens: fens.slice(-60) });
  });
}
function start() {
  const w = new Worker(new URL('./human-worker.js', import.meta.url), { type: 'module' });
  w.onmessage = ({ data }) => open.get(data.id)?.(data);
  w.onerror = e => { e.preventDefault?.(); for (const f of [...open.values()]) f({ error: 'Maia start niet' }); worker = null; };
  return w;
}

// Alle stellingen van een partij tot nu toe, de oudste eerst. before = stellingen van vóór het begin van `chess`.
export function fensOf(chess, before = []) {
  const h = chess.history({ verbose: true });
  return [...before, ...(h.length ? [h[0].before, ...h.map(m => m.after)] : [chess.fen()])];
}

// engine = functie die (een Promise van) een Stockfish geeft. Geeft { uci, kind } of null als er geen zet is.
export async function opponentMove(engine, fens, level) {
  if (level.human) {
    try { return await pickHumanMove(ask, engine, fens, level); } catch (e) { console.warn('Menselijke zet mislukt, dan met Stockfish', e); }
  }
  return pickBotMove(await engine(), fens.at(-1), level);
}

// Alvast laden, bijvoorbeeld als iemand een niveau kiest
export function warmOpponent(level) { if (level.human) ask(level.human, ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1']).catch(() => {}); }
