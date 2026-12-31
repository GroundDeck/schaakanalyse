// Is een zet in een oefening goed genoeg? Niet alleen de zet van de engine telt: wie niets weggeeft en ongeveer evenveel overhoudt
// heeft de oefening ook gehaald. Werkt in Node en browser (geen DOM).
import { Chess } from '../vendor/chess.js';
import { lineEval, winPctFor } from './review.js';
import { PIECE_VALUE } from './game.js';
import { candidateClass } from './explain-move.js';
import { matDiff, pending } from './exchange.js';
import { lineResult, quietLine, toMove } from './walk.js';

export const LATE = 6; // valt het verlies pas na zoveel halve zetten van de reeks, dan zie je het op dit niveau niet aankomen

// Vanaf welke halve zet van deze reeks sta je blijvend minstens `cost` punten achter op het begin? 0 = nooit
export function lossPly(fen, ucis, color, cost = 2) {
  const chess = new Chess(fen);
  const start = matDiff(fen, color);
  let from = 0;
  for (const [i, u] of ucis.entries()) {
    try { chess.move(toMove(u)); } catch { break; }
    const net = matDiff(chess.fen(), color) - start + pending(chess.fen(), color).net;
    if (net > -cost) from = 0;
    else from ||= i + 1;
  }
  return from;
}

// Waarde van de stukken (geen pionnen) die je in deze reeks meer kwijtraakt dan je terugkrijgt
const pieces = r => ['won', 'lost'].map(k => r[k].reduce((n, t) => n + (t === 'p' ? 0 : PIECE_VALUE[t]), 0)).reduce((w, l) => l - w);

/**
 * best en line = { uci, pv, cp | mate } vanuit dezelfde stelling. goal: 'keep' = niets weggeven, 'win' = pakken wat er te halen valt.
 * Geeft { ok, near, why, best, drop, net, bestNet, at }: near = net niet goed genoeg, maar ook geen echte fout; drop = verschil in
 * winstkans naar je rating (0..1); net en bestNet = wat het aan stukken oplevert; at = na hoeveel halve zetten je blijvend iets kwijt bent.
 */
export function judgeMove({ fen, best, line, color, rating = null, goal = 'keep' }) {
  if (line.uci === best.uci) return { ok: true, near: false, why: 'best', best: true, drop: 0 };
  const pov = l => { const w = winPctFor(lineEval(l), rating); return (color === 'w' ? w : 100 - w) / 100; };
  const score = l => { const s = l.mate !== undefined ? (l.mate > 0 ? 10000 - l.mate : -10000 - l.mate) : l.cp; return color === 'w' ? s : -s; };
  const mate = l => (l.mate === undefined ? 0 : color === 'w' ? l.mate : -l.mate);
  const pv = l => quietLine(fen, l.pv?.length ? l.pv : [l.uci]);
  const drop = Math.max(0, pov(best) - pov(line));
  const mine = pv(line);
  const a = lineResult(fen, mine, color, { engine: true });
  const b = lineResult(fen, pv(best), color, { engine: true });
  const base = Math.min(0, b.net); // wat je hier hoe dan ook kwijt bent
  const at = lossPly(fen, mine, color, 1 - base);
  const res = (ok, why, near = false) => ({ ok, near, why, best: false, drop, net: a.net, bestNet: b.net, at });
  // de ander kan mat geven: alleen goed als dat toch al niet meer te stoppen was, of als je allang verloren stond
  if (mate(line) < 0 && !(mate(best) < 0 && mate(line) <= mate(best) + 1) && (mate(line) >= -3 || drop > 0.05)) return res(false, 'mate');
  const close = score(best) - score(line) <= (goal === 'win' ? 120 : 150);
  if (close || (goal !== 'win' && ['best', 'excellent', 'good'].includes(candidateClass(best, line, color).cls))) return res(true, 'eval');
  if (mate(best) > 0) return a.net >= 5 && pov(line) >= 0.85 ? res(true, 'win') : res(false, 'win');
  if (goal === 'win') return a.net >= Math.max(1, b.net - 1) && drop <= 0.15 ? res(true, 'win') : res(false, 'win');
  // ongeveer evenveel materiaal over als bij de beste zet, en geen stuk minder: dat is ook goed
  const kept = a.net >= base - 1 && pieces(a) < Math.max(0, pieces(b)) + 2;
  if (drop <= 0.13 && (kept || at > LATE)) return res(true, kept ? 'material' : 'late');
  // bijna goed: je geeft niet meteen iets weg, maar na een paar zetten kom je toch tekort of sta je slechter
  return res(false, kept ? 'eval' : 'material', drop <= 0.2 && a.net >= base - 2 && (kept || at === 0 || at > 4));
}

// Kost deze reeks (uit de partij) echt snel materiaal, vergeleken met de beste zet? Zo niet, dan is het geen oefening voor de blundercheck.
export function realLoss(fen, played, best, color) {
  const { net } = lineResult(fen, quietLine(fen, best), color, { engine: true });
  const base = net <= -2 ? net : 0; // was er al een stuk niet meer te redden?
  const line = quietLine(fen, played);
  const r = lineResult(fen, line, color, { engine: true });
  if (r.mate) return r.mate < 0;
  const at = lossPly(fen, line, color, 1 - base);
  return r.net <= base - 2 && at > 0 && at <= LATE;
}
