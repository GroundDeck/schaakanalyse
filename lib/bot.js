// Computer-tegenstander op ongeveer een bepaald niveau.
// Lage niveaus (~300 tot ~1100): Stockfish rekent de beste 8 zetten uit, en de computer kiest daar
// "menselijk" uit: meestal een goede zet, maar met een vaste kans op een onnauwkeurigheid, fout of blunder.
// De kansen zijn afgeleid van echte partijen op dat niveau (op ~300-400: ±7% blunders, ±5% fouten per zet).
// Hogere niveaus gebruiken de ingebouwde sterkteregeling van Stockfish (UCI_Elo, minimaal ±1320).
import { Chess } from '../vendor/chess.js';
import { winPct, lineEval } from './review.js';

export const BOT_LEVELS = [
  { id: 'l300', elo: 300, label: '~300', pB: 0.09, pM: 0.07, pI: 0.12, top: 0.45, depth: 8 },
  { id: 'l500', elo: 500, label: '~500', pB: 0.055, pM: 0.06, pI: 0.11, top: 0.55, depth: 9 },
  { id: 'l800', elo: 800, label: '~800', pB: 0.03, pM: 0.045, pI: 0.09, top: 0.65, depth: 10 },
  { id: 'l1100', elo: 1100, label: '~1100', pB: 0.015, pM: 0.03, pI: 0.07, top: 0.75, depth: 10 },
  { id: 'l1500', elo: 1500, label: '~1500', uciElo: 1500, movetime: 700 },
  { id: 'l2000', elo: 2000, label: '~2000', uciElo: 2000, movetime: 900 },
  { id: 'max', elo: 3200, label: 'Maximaal', depth: 16, movetime: 2500 },
];

export function levelById(id) { return BOT_LEVELS.find(l => l.id === id) || BOT_LEVELS[0]; }

// Niveau dat het dichtst bij een rating ligt (zonder "Maximaal").
export function levelForRating(rating) {
  const r = parseInt(rating, 10);
  if (!Number.isFinite(r)) return BOT_LEVELS[0];
  let best = BOT_LEVELS[0];
  for (const l of BOT_LEVELS) if (l.id !== 'max' && Math.abs(l.elo - r) < Math.abs(best.elo - r)) best = l;
  return best;
}

// Kies een zet voor de computer. Geeft { uci, kind } (kind: 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder' | 'engine').
export async function pickBotMove(engine, fen, level, rand = Math.random) {
  const chess = new Chess(fen);
  const legal = chess.moves({ verbose: true }).map(m => m.from + m.to + (m.promotion || ''));
  if (!legal.length) return null;
  if (legal.length === 1) return { uci: legal[0], kind: 'forced' };

  if (level.uciElo) {
    const r = await engine.analyse(fen, { depth: 0, movetime: level.movetime, multipv: 1, options: { UCI_LimitStrength: true, UCI_Elo: level.uciElo } });
    return { uci: r.bestmove || legal[0], kind: 'engine' };
  }
  if (level.id === 'max') {
    const r = await engine.analyse(fen, { depth: level.depth, movetime: level.movetime, multipv: 1, options: { UCI_LimitStrength: false } });
    return { uci: r.bestmove || legal[0], kind: 'engine' };
  }

  const r = await engine.analyse(fen, { depth: level.depth, multipv: 8, options: { UCI_LimitStrength: false } });
  const lines = r.lines.filter(l => legal.includes(l.uci));
  if (!lines.length) return { uci: legal[Math.floor(rand() * legal.length)], kind: 'random' };
  const white = fen.split(' ')[1] === 'w';
  const wp = l => { const w = winPct(lineEval(l)); return white ? w : 100 - w; };
  const bestWp = wp(lines[0]);
  const scored = lines.map(l => ({ uci: l.uci, loss: (bestWp - wp(l)) / 100 }));
  const pick = arr => arr[Math.floor(rand() * arr.length)];
  const roll = rand();

  if (roll < level.pB) {
    // blunder: een willekeurige zet die níet bij de goede zetten hoort (vaak een stuk weggeven)
    const okSet = new Set(scored.filter(s => s.loss < 0.1).map(s => s.uci));
    const bad = legal.filter(u => !okSet.has(u));
    if (bad.length) return { uci: pick(bad), kind: 'blunder' };
  }
  if (roll < level.pB + level.pM) {
    const mid = scored.filter(s => s.loss >= 0.08 && s.loss < 0.3);
    if (mid.length) return { uci: pick(mid).uci, kind: 'mistake' };
    const notTop = legal.filter(u => !scored.slice(0, 3).some(s => s.uci === u));
    if (notTop.length) return { uci: pick(notTop), kind: 'mistake' };
  }
  if (roll < level.pB + level.pM + level.pI) {
    const small = scored.filter(s => s.loss >= 0.03 && s.loss < 0.12);
    if (small.length) return { uci: pick(small).uci, kind: 'inaccuracy' };
    if (scored.length > 1) return { uci: scored[1].uci, kind: 'inaccuracy' };
  }
  const good = scored.filter(s => s.loss < 0.04);
  if (good.length > 1 && rand() > level.top) return { uci: pick(good.slice(1)).uci, kind: 'good' };
  return { uci: scored[0].uci, kind: 'best' };
}
