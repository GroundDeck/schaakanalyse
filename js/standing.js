// De stand naast het bord bij een oefening: wie staat er beter? Vult de evaluatiebalk voor de stelling die nu te zien is.
// Wat de oefening zelf al laat uitrekenen (learn) wordt hergebruikt; de rest rekent de engine na als hij niets anders te doen heeft.
import { Chess } from '../vendor/chess.js';
import { lineEval } from '../lib/review.js';
import { paintEvalBar, uciMove } from './board-ui.js';

const ENOUGH = 12; // vanaf deze diepte hoeft een stelling niet opnieuw

// Mat, pat of te weinig stukken: dan is er niets te rekenen
function finished(fen) {
  const c = new Chess(fen);
  if (c.isCheckmate()) return { mate: 0, winner: c.turn() === 'w' ? 'b' : 'w' };
  return c.isStalemate() || c.isInsufficientMaterial() ? { cp: 0, draw: true } : null;
}

export class Standing {
  constructor(bar, live) {
    this.bar = bar;
    this.live = live;
    this.known = new Map(); // fen -> { ev, depth }
    this.reset();
  }

  // Nieuwe oefening: de stand van de vorige zegt niets meer
  reset() {
    this.fen = null;
    this.ev = null;
    this.paint();
  }
  paint() { paintEvalBar(this.bar, this.ev, this.orientation); }

  show(fen, orientation) {
    this.orientation = orientation;
    this.live.onResult = (...a) => this.learn(...a);
    if (fen !== this.fen) {
      this.fen = fen;
      const end = finished(fen);
      if (end) this.known.set(fen, { ev: end, depth: Infinity });
      const k = this.known.get(fen);
      this.ev = k?.ev || this.ev; // nog niet bekend: even de vorige stand laten staan, dat knippert niet
      if (k?.depth >= ENOUGH) this.live.stopQuiet();
      else this.live.quiet(fen, { depth: 18, movetime: 700 });
    }
    this.paint();
  }

  // Uitkomst van de engine voor een stelling. Is hij klaar, dan zijn de stellingen in de beste reeks ook bekend.
  learn(fen, res, done = true) {
    const l = res?.lines?.[0];
    if (!l || (l.cp === undefined && l.mate === undefined)) return;
    this.keep(fen, lineEval(l), res.depth);
    if (!done || !l.pv) return;
    const c = new Chess(fen);
    const ev = lineEval(l);
    for (const [i, u] of l.pv.entries()) {
      // wie mat geeft is na elke eigen zet een zet dichterbij
      if (ev.mate && (ev.mate > 0) === (c.turn() === 'w')) ev.mate -= Math.sign(ev.mate);
      try { c.move(uciMove(u)); } catch { return; }
      if (ev.mate === 0 || c.isGameOver()) return; // het einde ziet show() zelf
      this.keep(c.fen(), { ...ev }, res.depth - i - 1);
    }
  }
  keep(fen, ev, depth = 0) {
    const old = this.known.get(fen);
    // een gevonden mat blijft staan, tenzij het sneller kan
    if (old?.ev.mate !== undefined ? ev.mate === undefined || Math.abs(ev.mate) > Math.abs(old.ev.mate) : old?.depth > depth && ev.mate === undefined) return;
    this.known.set(fen, { ev, depth });
    if (fen !== this.fen) return;
    this.ev = ev;
    this.paint();
  }
}
