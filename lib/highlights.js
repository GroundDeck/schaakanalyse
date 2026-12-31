// Welke zetten verdienen een naam op het bord? Een vork, penning, spies, aftrekaanval, een gratis dame of toren, of mat in een paar zetten.
// Alleen als het ook echt werkt: in de beste verdediging volgens de engine moet de aanval materiaal opleveren.
// Kan de tegenstander alles redden, dan staat er niets. Werkt in Node en browser.
import { Chess } from '../vendor/chess.js';
import { PIECE_NAME, PIECE_VALUE } from './game.js';
import { attackTargets, seeCapture, settle, matDiff } from './exchange.js';
import { allLineTactics } from './tactics.js';

const BAD = ['inaccuracy', 'mistake', 'blunder', 'miss'];
const LINE = ['b', 'r', 'q'];
const pieces = (chess, c) => chess.board().flat().filter(p => p && p.color === c);

// move = zet uit game.moves, reply = de beste lijn voor de tegenstander erna (uci's), mate = zetten tot mat voor wie zette
// (of null), wasMate = was dat voor de zet ook al zo. Geeft { key, label, won, theirs? } of null;
// won = het soort stuk dat het oplevert, theirs = het label als de zet van je tegenstander is.
export function highlight(move, reply = [], { cls = '', mate = null, wasMate = false, prev = null } = {}) {
  if (BAD.includes(cls) || move.san.includes('#')) return null;
  const c = move.color;
  const o = c === 'w' ? 'b' : 'w';
  let before, after;
  try { before = new Chess(move.fenBefore); after = new Chess(move.fenAfter); } catch { return null; }

  // speel de beste verdediging uit: wat pakt deze speler dan, waar, en houdt hij er iets aan over?
  const end = settle(move.fenAfter, reply);
  const gain = matDiff(end.fen, c) - matDiff(move.fenAfter, c);
  const spot = new Map(pieces(after, o).map(p => [p.square, p.square])); // waar staat elk stuk van de ander nu -> waar stond het na de zet
  const took = [];
  for (const mv of end.moves) {
    if (mv.color === o) { const was = spot.get(mv.from); spot.delete(mv.from); if (was) spot.set(mv.to, was); } else if (mv.captured && spot.has(mv.to)) { took.push({ was: spot.get(mv.to), type: mv.captured, by: mv }); spot.delete(mv.to); }
  }
  const best = took.filter(t => t.type !== 'p').sort((a, b) => PIECE_VALUE[b.type] - PIECE_VALUE[a.type])[0];
  const lost = end.moves[0]?.to === move.to && end.moves[0]?.captured; // het stuk dat aanvalt wordt meteen geslagen
  const wins = gain >= 2 && best && !lost;

  const king = pieces(after, o).find(p => p.type === 'k').square;
  const checkers = after.inCheck() ? after.attackers(king, c) : [];
  const out = (key, label) => ({ key, label, won: wins ? best.type : null });
  const soon = mate !== null && mate > 0 && mate <= 5;

  if (wins) {
    const targets = attackTargets(after, move.to, move.promotion || move.piece, o);
    const hit = sq => targets.some(t => t.square === sq);
    if (checkers.length > 1) return out('double', 'Dubbelschaak');
    if (checkers.length && !checkers.includes(move.to)) return out('discovered', 'Aftrekschaak');
    // vork: twee doelen, en een daarvan gaat er echt af
    if (targets.length >= 2 && hit(best.was) && seeCapture(move.fenAfter, move.to) === 0) return out('fork', 'Vork');
    const old = new Set(allLineTactics(before, c).map(a => a.orig + a.dest));
    for (const l of allLineTactics(after, c)) {
      if (old.has(l.orig + l.dest) || ![l.front, l.dest].includes(best.was)) continue;
      return out(l.kind, l.kind === 'pin' ? 'Penning' : 'Spies');
    }
    // aftrekaanval: een ander stuk valt door deze zet iets aan, en dat gaat eraf
    for (const p of pieces(after, c)) {
      if (p.square === move.to || !LINE.includes(p.type)) continue;
      const now = attackTargets(after, p.square, p.type, o).some(t => t.square === best.was);
      if (now && before.get(p.square)?.type === p.type && !attackTargets(before, p.square, p.type, o).some(t => t.square === best.was)
        && !before.attackers(best.was, c).includes(p.square)) return out('discoveredAttack', 'Aftrekaanval');
    }
  }
  if (soon && !wasMate) return { key: 'mate', label: `Mat in ${mate}`, won: null };
  // een dame of toren pakken zonder dat het (genoeg) terugkost
  if (['q', 'r'].includes(move.captured) && !(prev?.captured && prev.to === move.to)) {
    const v = seeCapture(move.fenBefore, move.to);
    if (v >= PIECE_VALUE[move.captured] && gain > -2) return { key: 'free', label: `Gratis ${PIECE_NAME[move.captured]}`, theirs: `${PIECE_NAME[move.captured][0].toUpperCase()}${PIECE_NAME[move.captured].slice(1)} kwijt`, won: move.captured };
  }
  return null;
}

// Zet `ply` van een doorgerekende partij (1 = de eerste zet)
export function highlightAt(game, review, positions, ply) {
  const one = p => {
    const m = game.moves[p - 1];
    if (!m) return null;
    const mateFor = i => { const v = review.evals[i]?.mate; return v ? (m.color === 'w' ? v : -v) : null; };
    return highlight(m, positions[p]?.lines?.[0]?.pv || [], { cls: review.moves[p - 1].cls, mate: mateFor(p), wasMate: mateFor(p - 1) > 0, prev: game.moves[p - 2] });
  };
  const h = one(ply);
  // na "Vork, wint de toren" hoeft het pakken van die toren niet nog een keer genoemd te worden
  if (h?.key === 'free') { const before = one(ply - 2); if (before?.won === h.won) return null; }
  return h;
}

// "wint de toren" / "wint je toren" (mine = de zet is van jou)
export function wonText({ key, won: type }, mine = true) {
  if (!type || key === 'free') return '';
  return `wint ${mine ? (type === 'n' ? 'het' : 'de') : 'je'} ${PIECE_NAME[type]}`;
}
