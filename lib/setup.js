// Een stelling met de hand opzetten: mag deze stelling, en wie kan er nog rokeren?
import { Chess } from '../vendor/chess.js';

// "rnbq.../8/..." -> { a8: 'r', … }
function squares(boardFen) {
  const out = {};
  boardFen.split('/').forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) f += +ch;
      else out['abcdefgh'[f++] + (8 - r)] = ch;
    }
  });
  return out;
}

// Rokades die kunnen kloppen: koning en toren staan nog op hun beginveld
export function castlingPossible(boardFen) {
  const s = squares(boardFen);
  return [['K', 'e1', 'h1', 'KR'], ['Q', 'e1', 'a1', 'KR'], ['k', 'e8', 'h8', 'kr'], ['q', 'e8', 'a8', 'kr']]
    .filter(([, k, r, p]) => s[k] === p[0] && s[r] === p[1]).map(([c]) => c);
}

export function setupFen(boardFen, turn, rights) {
  const castling = castlingPossible(boardFen).filter(c => rights.includes(c)).join('') || '-';
  return `${boardFen} ${turn} ${castling} - 0 1`;
}

// Wat klopt er niet aan deze stelling? null = goed. (Een onmogelijke stelling laat de engine vastlopen.)
export function setupProblem(fen) {
  const [boardFen, turn] = fen.split(' ');
  const s = squares(boardFen);
  const all = Object.values(s);
  for (const [king, naam] of [['K', 'witte'], ['k', 'zwarte']]) {
    const n = all.filter(p => p === king).length;
    if (n !== 1) return n ? `Er staat meer dan één ${naam} koning op het bord.` : `Er staat nog geen ${naam} koning op het bord.`;
  }
  if (Object.entries(s).some(([sq, p]) => /p/i.test(p) && /[18]/.test(sq[1]))) return 'Een pion kan niet op de eerste of laatste rij staan.';
  for (const [test, pawn, naam] of [[/[A-Z]/, 'P', 'Wit'], [/[a-z]/, 'p', 'Zwart']]) {
    if (all.filter(p => p === pawn).length > 8) return `${naam} heeft meer dan 8 pionnen.`;
    if (all.filter(p => test.test(p)).length > 16) return `${naam} heeft meer dan 16 stukken.`;
  }
  let chess;
  try { chess = new Chess(fen); } catch { return 'Deze stelling kan niet.'; }
  const waiting = turn === 'w' ? 'k' : 'K';
  const kingSq = Object.keys(s).find(sq => s[sq] === waiting);
  if (chess.attackers(kingSq, turn).length) return `${turn === 'w' ? 'Zwart' : 'Wit'} staat schaak, maar ${turn === 'w' ? 'wit' : 'zwart'} is aan zet. Dat kan niet: klopt wie er aan zet is?`;
  if (chess.isGameOver()) return 'In deze stelling is de partij al afgelopen.';
  return null;
}
