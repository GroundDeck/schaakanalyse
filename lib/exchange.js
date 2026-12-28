// Slagwisselingen en aanvallen: wat levert slaan op, wat hangt, wat wordt aangevallen? Werkt in Node en browser.
import { Chess } from '../vendor/chess.js';
import { PIECE_VALUE, material } from './game.js';

// Dezelfde stelling met de andere kant aan zet
export function flipTurn(fen) {
  const p = fen.split(' ');
  p[1] = p[1] === 'w' ? 'b' : 'w';
  p[3] = '-';
  return p.join(' ');
}

// Netto materiaalwinst voor de zijde-aan-zet door op `square` te slaan (static exchange evaluation).
export function seeCapture(fen, square) {
  let chess;
  try { chess = new Chess(fen); } catch { return 0; }
  const target = chess.get(square);
  if (!target) return 0;
  const swap = [];
  let onSquare = PIECE_VALUE[target.type] || 0;
  for (let n = 0; n < 16; n++) {
    // snel: alleen de zetten van stukken die het veld aanvallen (niet alle zetten van de stelling)
    const from = chess.attackers(square, chess.turn());
    if (!from.length) break;
    const caps = [];
    for (const f of from) {
      try { for (const mv of chess.moves({ square: f, verbose: true })) if (mv.to === square && mv.captured) caps.push(mv); } catch { /* ongeldige stelling */ }
    }
    if (!caps.length) break;
    caps.sort((a, b) => (a.piece === 'k' ? 100 : PIECE_VALUE[a.piece]) - (b.piece === 'k' ? 100 : PIECE_VALUE[b.piece]));
    const mv = caps[0];
    swap.push(onSquare);
    onSquare = mv.piece === 'k' ? 100 : PIECE_VALUE[mv.piece];
    chess.move(mv);
  }
  let score = 0;
  for (let k = swap.length - 1; k >= 0; k--) score = Math.max(0, swap[k] - score);
  return score;
}

// Stukken van `victim` die met winst geslagen kunnen worden (door de andere kleur).
// Onthouden per stelling: alle kandidaatzetten van één stelling vragen dit voor dezelfde FEN.
const hangMemo = new Map();
export function hanging(fen, victim) {
  const key = `${fen}|${victim}`;
  if (hangMemo.has(key)) return hangMemo.get(key);
  const f = fen.split(' ')[1] === victim ? flipTurn(fen) : fen;
  let chess;
  try { chess = new Chess(f); } catch { return []; }
  const attacker = victim === 'w' ? 'b' : 'w';
  const out = [];
  for (const row of chess.board()) for (const p of row) {
    if (!p || p.color !== victim || p.type === 'k') continue;
    if (!chess.attackers(p.square, attacker).length) continue; // niet aangevallen: kan niet hangen
    const v = seeCapture(f, p.square);
    if (v >= (p.type === 'p' ? 1 : 2)) out.push({ ...p, gain: v });
  }
  out.sort((a, b) => b.gain - a.gain);
  if (hangMemo.size > 400) hangMemo.clear();
  hangMemo.set(key, out);
  return out;
}

// Doelen die het stuk op `sq` aanvalt en die "echt" iets opleveren: de koning, een duurder stuk,
// of een onbeschermd stuk (minstens een licht stuk).
export function attackTargets(chess, sq, piece, victim) {
  const out = [];
  const own = victim === 'w' ? 'b' : 'w';
  const val = piece === 'k' ? 100 : PIECE_VALUE[piece];
  for (const row of chess.board()) for (const p of row) {
    if (!p || p.color !== victim || p.type === 'p') continue;
    if (!chess.attackers(p.square, own).includes(sq)) continue;
    const pv = p.type === 'k' ? 100 : PIECE_VALUE[p.type];
    const defended = chess.attackers(p.square, victim).length > 0;
    if (p.type === 'k' || pv > val || (!defended && pv >= 3)) out.push(p);
  }
  return out;
}

// Materiaalverschil vanuit `color`
export function matDiff(fen, color) {
  const m = material(fen);
  return color === 'w' ? m.w - m.b : m.b - m.w;
}

// Speel een PV af tot het materiaal "rustig" is (geen slagwisseling meer bezig). Max 10 halve zetten.
export function settle(fen, pv) {
  const chess = new Chess(fen);
  const played = [];
  for (let k = 0; k < Math.min(pv.length, 10); k++) {
    const u = pv[k];
    let mv;
    try { mv = chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; }
    played.push(mv);
    const next = pv[k + 1];
    if (played.length >= 2 && played.length % 2 === 0) {
      // stop als de volgende zet geen slag is
      if (!next) break;
      const tmp = new Chess(chess.fen());
      let nm;
      try { nm = tmp.move({ from: next.slice(0, 2), to: next.slice(2, 4), promotion: next[4] }); } catch { break; }
      if (!nm.captured && !nm.promotion) break;
    }
  }
  return { fen: chess.fen(), moves: played };
}
