// Klein stilstaand bord (partijkaarten, voorbeeld): alleen velden en stukken, geen chessground.
// Zo kunnen er tientallen tegelijk op een pagina staan.
import { parseGame } from '../lib/game.js';
import { squarePos } from './board-ui.js';

const ROLE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export function miniBoardHtml(fen, { orientation = 'white', lastMove = [] } = {}) {
  let out = '';
  const at = sq => { const { col, row } = squarePos(sq, orientation); return `left:${col * 12.5}%;top:${row * 12.5}%`; };
  for (const sq of lastMove) out += `<i style="${at(sq)}"></i>`;
  fen.split(' ')[0].split('/').forEach((line, r) => {
    let file = 0;
    for (const ch of line) {
      if (/\d/.test(ch)) { file += +ch; continue; }
      const low = ch.toLowerCase();
      out += `<piece class="${ROLE[low]} ${ch === low ? 'black' : 'white'}" style="${at('abcdefgh'[file] + (8 - r))}"></piece>`;
      file++;
    }
  });
  return `<div class="cg-wrap">${out}</div>`;
}

// Eindstelling van een partij. PGN lezen kost een paar milliseconden, dus één keer per partij.
const ends = new Map();
export function endPosition(g) {
  if (!ends.has(g.id)) {
    let end = null;
    try {
      const m = parseGame(g.pgn).moves.at(-1);
      if (m) end = { fen: m.fenAfter, lastMove: [m.from, m.to] };
    } catch { /* onleesbare PGN: leeg bord */ }
    ends.set(g.id, end || { fen: '8/8/8/8/8/8/8/8 w - - 0 1', lastMove: [] });
  }
  return ends.get(g.id);
}

// Vul de vakken [data-mini] pas als ze (bijna) in beeld komen. gameOf(id) geeft de partij.
export function lazyMiniBoards(gameOf) {
  const io = new IntersectionObserver(list => {
    for (const e of list) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      const g = gameOf(e.target.dataset.mini);
      if (g) e.target.innerHTML = miniBoardHtml(endPosition(g).fen, { orientation: g.playerColor === 'b' ? 'black' : 'white', lastMove: endPosition(g).lastMove });
    }
  }, { rootMargin: '300px' });
  return io;
}
