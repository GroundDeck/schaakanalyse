// "Tactiekpijlen": welke aanvallen maakt een zet? Voor de oranje pijlen op het bord (zoals chess.com ze laat zien
// bij een vork, aftrekschaak of penning). Alleen bij echte tactiek, niet bij elke zet. Werkt in Node en browser.
import { Chess } from '../vendor/chess.js';
import { PIECE_VALUE } from './game.js';
import { attackTargets } from './exchange.js';

const value = t => (t === 'k' ? 100 : PIECE_VALUE[t]);
const DIRS = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
DIRS.q = [...DIRS.b, ...DIRS.r];
const sqOf = (f, r) => String.fromCharCode(97 + f) + (r + 1);

// Penningen / spiezen / x-ray door een lijnstuk (loper, toren, dame) van `color` op `sq`:
// eerste stuk van de tegenstander op de lijn, met daarachter een waardevoller stuk (of de koning).
function lineTactics(chess, sq, type, color) {
  const out = [];
  const f0 = sq.charCodeAt(0) - 97;
  const r0 = parseInt(sq[1], 10) - 1;
  for (const [df, dr] of DIRS[type] || []) {
    let first = null;
    for (let f = f0 + df, r = r0 + dr; f >= 0 && f < 8 && r >= 0 && r < 8; f += df, r += dr) {
      const s = sqOf(f, r);
      const p = chess.get(s);
      if (!p) continue;
      if (p.color === color) break;
      if (!first) { first = { sq: s, ...p }; continue; }
      // tweede stuk op de lijn: penning (achter staat iets duurders, of de koning) of spies (voor staat het duurdere stuk)
      if (first.type === 'p' || p.type === 'p') break;
      const front = value(first.type);
      const back = value(p.type);
      const kind = back > front ? 'pin' : front > back && (first.type === 'k' || front > value(type)) ? 'skewer' : null;
      if (kind) out.push({ orig: sq, dest: s, heads: [first.sq], kind, front: first.sq });
      break;
    }
  }
  return out;
}

export function allLineTactics(chess, color) {
  const out = [];
  for (const row of chess.board()) for (const p of row) {
    if (p && p.color === color && DIRS[p.type]) out.push(...lineTactics(chess, p.square, p.type, color));
  }
  return out;
}

// Pijlen voor de zet `uci` vanuit `fenBefore`. Leeg als er geen duidelijke tactiek is.
export function tacticArrows(fenBefore, uci) {
  let before, after, mv;
  try {
    before = new Chess(fenBefore);
    after = new Chess(fenBefore);
    mv = after.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch { return []; }
  if (after.isCheckmate()) return [];
  const c = mv.color;
  const opp = c === 'w' ? 'b' : 'w';
  const arrows = new Map(); // van+naar -> pijl
  const add = a => { if (!arrows.has(a.orig + a.dest)) arrows.set(a.orig + a.dest, a); };
  let discovered = false;

  // schaak (ook aftrekschaak: een ander stuk geeft schaak)
  if (after.inCheck()) {
    const king = after.board().flat().find(p => p && p.type === 'k' && p.color === opp)?.square;
    for (const a of after.attackers(king, c)) {
      add({ orig: a, dest: king, kind: 'check' });
      if (a !== mv.to) discovered = true;
    }
  }
  // het gezette stuk valt waardevolle doelen aan
  for (const t of attackTargets(after, mv.to, mv.piece, opp)) add({ orig: mv.to, dest: t.square, kind: 'attack' });
  // aftrekaanval: een ander stuk valt nu iets aan wat het eerst niet kon
  for (const row of after.board()) for (const p of row) {
    if (!p || p.color !== c || p.square === mv.to || !DIRS[p.type]) continue;
    const was = new Set(attackTargets(before, p.square, p.type, opp).map(t => t.square));
    for (const t of attackTargets(after, p.square, p.type, opp)) {
      if (!was.has(t.square)) { add({ orig: p.square, dest: t.square, kind: 'attack' }); discovered = true; }
    }
  }
  // nieuwe penningen en spiezen
  const oldLines = new Set(allLineTactics(before, c).map(a => a.orig + a.dest));
  const lines = allLineTactics(after, c).filter(a => !oldLines.has(a.orig + a.dest) || a.orig === mv.to);
  for (const l of lines) {
    // de pijl naar het voorste stuk wordt de doorlopende pijl (met een punt op beide stukken)
    for (const [k, a] of arrows) if (a.orig === l.orig && a.dest === l.front) arrows.delete(k);
    arrows.set(l.orig + l.dest, l);
  }

  const list = [...arrows.values()];
  const notable = list.length >= 2 || lines.length > 0 || discovered;
  return notable ? list.map(({ orig, dest, heads }) => (heads ? { orig, dest, heads } : { orig, dest })) : [];
}
