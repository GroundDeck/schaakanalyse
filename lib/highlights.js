// Welke zetten verdienen een naam op het bord? Een offer, vork, penning, spies, aftrekaanval, gevangen stuk, weggeslagen verdediger,
// een gratis dame of toren, mat in een paar zetten, de enige zet die mat voorkomt, en en passant.
// Alleen als het ook echt werkt: in de beste verdediging volgens de engine moet de aanval materiaal opleveren.
// Kan de tegenstander alles redden, dan staat er niets. Werkt in Node en browser.
import { Chess } from '../vendor/chess.js';
import { PIECE_NAME, PIECE_VALUE } from './game.js';
import { attackTargets, seeCapture, settle, matDiff, flipTurn } from './exchange.js';
import { allLineTactics } from './tactics.js';
import { explainSacrifice } from './compare.js';

const BAD = ['inaccuracy', 'mistake', 'blunder', 'miss'];
const LINE = ['b', 'r', 'q'];
const SAC = { q: 'Damesoffer', r: 'Torenoffer', b: 'Loperoffer', n: 'Paardoffer' };
const cap = s => s[0].toUpperCase() + s.slice(1);
const pieces = (chess, c) => chess.board().flat().filter(p => p && p.color === c);

// Kan het stuk van `victim` op `sq` nergens heen zonder verloren te gaan? fen = na de aanval, victim is aan zet.
function isTrapped(fen, sq) {
  const chess = new Chess(fen);
  const type = chess.get(sq).type;
  if (seeCapture(flipTurn(fen), sq) < 2) return false; // het wordt niet eens aangevallen
  for (const mv of chess.moves({ square: sq, verbose: true })) {
    const back = mv.captured ? PIECE_VALUE[mv.captured] : 0;
    chess.move(mv);
    const loss = seeCapture(chess.fen(), mv.to) - back;
    chess.undo();
    if (loss < Math.min(2, PIECE_VALUE[type] - 1)) return false;
  }
  return true;
}

// Slaat of verjaagt deze zet het stuk dat iets anders beschermde, en gaat dat er daarna af?
// line = de zetten na de beste verdediging. Geeft het soort stuk dat het oplevert.
function guardGone(move, before, line, o) {
  const c = move.color;
  const guard = move.captured ? move.to : line[0] && attackTargets(new Chess(move.fenAfter), move.to, move.piece, o).some(t => t.square === line[0].from) ? line[0].from : null;
  if (!guard || line[0]?.from === undefined) return null;
  const hit = line[1]; // meteen erna: het onbeschermde stuk slaan
  if (!hit || hit.color !== c || !hit.captured || hit.captured === 'p' || hit.to === move.to || line[0].to === hit.to) return null;
  if (!before.attackers(hit.to, o).includes(guard) || before.get(hit.to)?.color !== o) return null;
  if (!before.attackers(hit.to, c).length) return null; // werd nog niet aangevallen: dan was de verdediger niet het punt
  if (move.captured ? line[0].to !== move.to : line[0].captured) return null; // de ander slaat terug, of het verjaagde stuk loopt weg
  return seeCapture(move.fenBefore, hit.to) < 2 ? hit.captured : null; // kon je het al gratis pakken? dan is er niets weggehaald
}

// move = zet uit game.moves, reply = de beste lijn voor de tegenstander erna (uci's), mate = zetten tot mat voor wie zette
// (of null), wasMate = was dat voor de zet ook al zo. Geeft { key, label, won, theirs? } of null;
// won = het soort stuk dat het oplevert, theirs = het label als de zet van je tegenstander is, extra = tekst achter het label.
// replies = de lijnen na de zet, stopped = alle andere zetten gingen mat.
export function highlight(move, reply = [], { cls = '', mate = null, wasMate = false, prev = null, replies = [], stopped = false } = {}) {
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
  const out = (key, label, won = wins ? best.type : null) => ({ key, label, won });
  const soon = mate !== null && mate > 0 && mate <= 5;

  if (cls === 'brilliant') {
    const gift = explainSacrifice(move, c, replies)?.gifts?.filter(g => SAC[g.type]).sort((a, b) => PIECE_VALUE[b.type] - PIECE_VALUE[a.type])[0]?.type
      || (seeCapture(move.fenAfter, move.to) > 0 && SAC[move.piece] ? move.piece : null);
    return { key: 'sacrifice', label: SAC[gift] || 'Offer', won: wins && ['q', 'r'].includes(best.type) ? best.type : null, extra: soon ? `mat in ${mate}` : '' };
  }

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
  if (wins && !after.inCheck() && isTrapped(move.fenAfter, best.was) && seeCapture(move.fenBefore, best.was) < 2) {
    return { key: 'trapped', label: `${cap(PIECE_NAME[best.type])} gevangen`, won: null };
  }
  const guarded = matDiff(end.fen, c) - matDiff(move.fenBefore, c) >= 2 && guardGone(move, before, end.moves, o);
  if (guarded) return out('guard', 'Verdediger weg', guarded);
  if (soon && !wasMate) return { key: 'mate', label: `Mat in ${mate}`, won: null };
  // een dame of toren pakken zonder dat het (genoeg) terugkost
  if (['q', 'r'].includes(move.captured) && !(prev?.captured && prev.to === move.to)) {
    const v = seeCapture(move.fenBefore, move.to);
    if (v >= PIECE_VALUE[move.captured] && gain > -2) return { key: 'free', label: `Gratis ${PIECE_NAME[move.captured]}`, theirs: `${PIECE_NAME[move.captured][0].toUpperCase()}${PIECE_NAME[move.captured].slice(1)} kwijt`, won: move.captured };
  }
  if (stopped) return { key: 'saved', label: 'Mat gestopt', won: null };
  if (move.piece === 'p' && move.captured && !before.get(move.to)) return { key: 'enpassant', label: 'En passant', won: null };
  return null;
}

// Zet `ply` van een doorgerekende partij (1 = de eerste zet)
export function highlightAt(game, review, positions, ply) {
  const one = p => {
    const m = game.moves[p - 1];
    if (!m) return null;
    const mateFor = i => { const v = review.evals[i]?.mate; return v ? (m.color === 'w' ? v : -v) : null; };
    const lines = positions[p]?.lines || [];
    // de enige zet: alle andere lopen binnen drie zetten mat, en na deze sta je niet verloren
    const mated = l => l?.mate != null && (m.color === 'w' ? l.mate < 0 : l.mate > 0) && Math.abs(l.mate) <= 3;
    const [first, second] = positions[p - 1]?.lines || [];
    const ev = review.evals[p] || {};
    const cp = ev.mate != null ? mateFor(p) * 1000 : (m.color === 'w' ? 1 : -1) * (ev.cp || 0);
    const back = game.moves[p - 2];
    const stopped = first?.uci === m.uci && !(m.captured && back?.to === m.to) && !mated(first) && mated(second) && cp > -300;
    return highlight(m, lines[0]?.pv || [], { cls: review.moves[p - 1].cls, mate: mateFor(p), wasMate: mateFor(p - 1) > 0, prev: game.moves[p - 2], replies: lines, stopped });
  };
  const h = one(ply);
  // na "Vork, wint de toren" hoeft het pakken van die toren niet nog een keer genoemd te worden
  if (h?.key === 'free') { const before = one(ply - 2); if (before?.won === h.won) return null; }
  return h;
}

// Zet bij elke zet van een beoordeelde partij de naam (`tag`), of het een speciale zet is (`special`: alles behalve gewoon iets
// gratis pakken) en of hij goud wordt (`gold`): alleen je eigen speciale zetten, want een vork tegen je is geen feestje.
export function markSpecial(game, review, positions, me = null) {
  review.moves.forEach((m, i) => {
    let t = null;
    try { t = highlightAt(game, review, positions, i + 1); } catch (e) { console.warn('labeltje', e); }
    const mate = i === game.moves.length - 1 ? mateName(game.moves[i], i + 1) : null;
    if (mate) t = { key: 'matename', label: mate, won: null };
    m.tag = t;
    m.special = !!t && t.key !== 'free';
    m.gold = m.special && (!me || m.color === me);
  });
}

// "wint de toren" / "wint je toren" (mine = de zet is van jou)
export function wonText({ key, won: type, extra }, mine = true) {
  if (extra) return extra;
  if (!type || key === 'free') return '';
  return `wint ${mine ? (type === 'n' ? 'het' : 'de') : 'je'} ${PIECE_NAME[type]}`;
}

// Een mat met een eigen naam, voor het bordje aan het einde. move = de matzet, ply = de hoeveelste zet. null = gewoon schaakmat.
export function mateName(move, ply) {
  if (!move?.san.includes('#')) return null;
  const chess = new Chess(move.fenAfter || move.after);
  const o = chess.turn();
  const c = move.color;
  const { square: king } = pieces(chess, o).find(p => p.type === 'k');
  const file = king.charCodeAt(0) - 97;
  const rank = +king[1];
  const around = [];
  for (let f = file - 1; f <= file + 1; f++) for (let r = rank - 1; r <= rank + 1; r++) {
    if ((f !== file || r !== rank) && f >= 0 && f < 8 && r >= 1 && r <= 8) around.push('abcdefgh'[f] + r);
  }
  const own = sq => chess.get(sq)?.color === o;
  const checkers = chess.attackers(king, c);
  const type = checkers.length === 1 ? chess.get(checkers[0]).type : null;
  const home = o === 'w' ? 1 : 8;
  const step = o === 'w' ? 1 : -1;
  if (type === 'n' && around.every(own)) return 'Stikmat';
  if (type === 'q' && move.to === `f${home + step}` && king === `e${home}` && ply <= 14 && chess.attackers(move.to, c).some(sq => chess.get(sq).type === 'b')) return 'Herdersmat';
  if (type === 'q' && ply <= 6 && c === 'b' && move.to === 'h4') return 'Gekkenmat';
  if (checkers.length > 1) return 'Mat met dubbelschaak';
  const [chk] = checkers;
  const side = [[0, chk[0], 'a', 1], [0, chk[0], 'h', -1], [1, chk[1], '1', 1], [1, chk[1], '8', -1]].filter(([i, at, edge]) => at === edge && king[i] === edge);
  if (['r', 'q'].includes(type) && rank === home && +chk[1] === home) {
    const front = around.filter(sq => +sq[1] === home + step);
    if (front.every(sq => own(sq) || chess.attackers(sq, c).length) && front.filter(sq => own(sq) && chess.get(sq).type === 'p').length >= 2) return 'Mat op de onderste rij';
  }
  // trapje: het ene zware stuk geeft schaak op de rand, het andere houdt de lijn ernaast dicht
  if (['r', 'q'].includes(type)) for (const [i, , , dir] of side) {
    const next = String.fromCharCode(king.charCodeAt(i) + dir);
    if (pieces(chess, c).some(p => ['r', 'q'].includes(p.type) && p.square !== chk && p.square[i] === next) && !around.some(own)) return 'Trapjesmat';
  }
  if (move.promotion) return 'Mat met een promotie';
  if (type === 'p') return 'Mat met een pion';
  return null;
}
