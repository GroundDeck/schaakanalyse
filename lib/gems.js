// Jouw mooie zetten uit een bewaarde analyse, voor de verzameling "Briljante zetten".
// Dezelfde regels als op de analysepagina: soort zet uit de review, speciale zetten (vork, penning, ...) uit highlights.js.
import { parseGame } from './game.js';
import { positionEval } from './review.js';
import { highlightAt, mateName } from './highlights.js';

// Geeft [{ ply, key, label }] van de speciale zetten van de speler zelf
export function specialMoves(a) {
  const game = parseGame(a.pgn);
  const evals = a.positions.map((_, i) => positionEval(game, a.positions, i));
  const review = { moves: a.review.moves, evals };
  const out = [];
  for (const m of a.review.moves) {
    if (m.c !== a.playerColor) continue;
    const mate = m.ply === game.moves.length ? mateName(game.moves[m.ply - 1], m.ply) : null;
    if (mate) { out.push({ ply: m.ply, key: 'matename', label: mate }); continue; }
    let t = null;
    try { t = highlightAt(game, review, a.positions, m.ply); } catch (e) { console.warn('speciale zet', e); }
    if (t && t.key !== 'free') out.push({ ply: m.ply, key: t.key, label: t.label });
  }
  return out;
}
