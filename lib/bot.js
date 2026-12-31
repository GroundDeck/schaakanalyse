// Computer-tegenstander op ongeveer een bepaald niveau.
// Tot en met ~1500 speelt hij als een mens: Maia (lib/maia.js) geeft elke zet de kans dat iemand hem speelt, en daar loten we uit.
//   Afgesteld op 753 stellingen uit echte rapidpartijen rond de 360: daar weegt een zet gemiddeld 5,3 procentpunt winstkans te licht
//   en is 6,9% een blunder; het net van 1100 met heat 1.45 geeft 5,4 en 7,2%. Heat 1 is het niveau waar het net van leerde
//   (1100 op Lichess, ongeveer 800 op chess.com). Vanaf 1500 kijkt Stockfish af en toe mee, want zonder rekenen blijft Maia daaronder.
// Hoger dan ~1500: de ingebouwde sterkteregeling van Stockfish (UCI_Elo).
// Is Maia er niet, dan kiest pickBotMove met Stockfish: meestal een goede zet, met een vaste kans (pB, pM, pI) op een fout.
import { Chess } from '../vendor/chess.js';
import { winPct, lineEval } from './review.js';

export const BOT_LEVELS = [
  { id: 'l300', elo: 300, label: '~300', pB: 0.09, pM: 0.07, pI: 0.12, top: 0.45, depth: 8, human: { net: 1100, heat: 1.5, cut: 0.01 } },
  { id: 'l500', elo: 500, label: '~500', pB: 0.055, pM: 0.06, pI: 0.11, top: 0.55, depth: 9, human: { net: 1100, heat: 1.25, cut: 0.01 } },
  { id: 'l800', elo: 800, label: '~800', pB: 0.03, pM: 0.045, pI: 0.09, top: 0.65, depth: 10, human: { net: 1100, heat: 1, cut: 0.01 } },
  { id: 'l1100', elo: 1100, label: '~1100', pB: 0.015, pM: 0.03, pI: 0.07, top: 0.75, depth: 10, human: { net: 1500, heat: 0.7, cut: 0.05 } },
  { id: 'l1500', elo: 1500, label: '~1500', uciElo: 1500, movetime: 700, human: { net: 1900, heat: 0.3, cut: 0.15, look: 0.35 } },
  { id: 'l2000', elo: 2000, label: '~2000', uciElo: 2000, movetime: 900 },
  { id: 'max', elo: 3200, label: 'Maximaal', depth: 16, movetime: 2500 },
];

// De keuzelijst: wie als een mens speelt en wie als computer. tip = tekst achter één niveau
export function levelOptions(selected, tip = {}) {
  const opt = l => `<option value="${l.id}" ${l.id === selected ? 'selected' : ''}>${l.label}${tip[l.id] || ''}</option>`;
  return `<optgroup label="Speelt als een mens">${BOT_LEVELS.filter(l => l.human).map(opt).join('')}</optgroup><optgroup label="Speelt als een computer">${BOT_LEVELS.filter(l => !l.human).map(opt).join('')}</optgroup>`;
}

export function levelById(id) { return BOT_LEVELS.find(l => l.id === id) || BOT_LEVELS[0]; }

// Niveau dat het dichtst bij een rating ligt (zonder "Maximaal").
export function levelForRating(rating) {
  const r = parseInt(rating, 10);
  if (!Number.isFinite(r)) return BOT_LEVELS[0];
  let best = BOT_LEVELS[0];
  for (const l of BOT_LEVELS) if (l.id !== 'max' && Math.abs(l.elo - r) < Math.abs(best.elo - r)) best = l;
  return best;
}

// Een zet zoals een mens van dit niveau. ask(human, fens) geeft [{ uci, p }] van Maia; engine() alleen nodig bij `look`:
// zo vaak kijkt de speler even goed, en laat hij zetten vallen die Stockfish meteen als fout ziet.
export async function pickHumanMove(ask, engine, fens, level, rand = Math.random) {
  let moves = await ask(level.human, fens);
  if (!moves.length) return null;
  if (level.human.look && moves.length > 1 && rand() < level.human.look) {
    const fen = fens.at(-1);
    const r = await (await engine()).analyse(fen, { depth: 8, multipv: 10, options: { UCI_LimitStrength: false } });
    const wp = l => { const w = winPct(lineEval(l)); return fen.split(' ')[1] === 'w' ? w : 100 - w; };
    if (r.lines.length) {
      const best = wp(r.lines[0]);
      const ok = moves.filter(m => { const l = r.lines.find(x => x.uci === m.uci); return l && best - wp(l) < 12; });
      moves = ok.length ? ok : [{ uci: r.lines[0].uci, p: 1 }];
    }
  }
  let roll = rand() * moves.reduce((t, m) => t + m.p, 0);
  return { uci: (moves.find(m => (roll -= m.p) < 0) || moves[0]).uci, kind: 'human' };
}

// Kies een zet voor de computer, met Stockfish. Geeft { uci, kind } (kind: 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder' | 'engine').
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
