// Beslist per camerabeeld wat er op het bord gebeurde: niets, een zet, twee zetten, een teruggenomen zet, of
// "weet ik niet zeker". Zonder DOM; js/live-camera.js levert de beelden en voert de uitkomst uit.
import { sure } from './board-vision.js';

const STILL = 0.006; // zoveel mag er bewegen tussen twee beelden om het bord stil te noemen (deel van het bord)
const SAME = 0.0025; // minder verschil dan dit: er is niets veranderd
const SETTLE = 3; // zoveel stille beelden voordat we kijken (hand is weg)
const ASK_AFTER = 8; // na zoveel stille beelden zonder zekere zet: vragen
const RECHECK = 6;

export class MoveTracker {
  constructor(watcher) {
    this.watcher = watcher;
    this.refs = new Map(); // stelling (FEN) -> beeld van het bord met die stelling
    this.rejected = new Map(); // stelling (FEN) -> zetten waarvan de gebruiker zei dat ze niet kloppen
    this.last = null;
    this.still = 0;
  }

  // Het bord staat nu op deze stelling (na een ingevoerde zet)
  mark(fen, frame = this.last) {
    this.refs.set(fen, frame);
    for (const k of this.refs.keys()) { if (this.refs.size <= 4) break; this.refs.delete(k); }
  }
  // zetten = "e2e4", of "e2e4 e7e5" als er twee tegelijk gelezen waren
  reject(fen, zetten) {
    if (!this.rejected.has(fen)) this.rejected.set(fen, new Set());
    this.rejected.get(fen).add(zetten);
    this.still = Math.min(this.still, SETTLE - 1); // meteen opnieuw kijken
  }

  // pos: { fen, prevFen, lastUci, over }. Geeft { state, action? }:
  // state 'moving' | 'same' | 'unclear'; action { type: 'moves', ucis, replace } | { type: 'undo' } | { type: 'ask', options }
  tick(frame, pos) {
    const w = this.watcher;
    const moved = this.last ? w.change(this.last, frame) : 1;
    this.last = frame;
    if (moved > STILL) { this.still = 0; return { state: 'moving' }; }
    this.still++;
    if (this.still < SETTLE) return { state: 'moving' };
    const ref = this.refs.get(pos.fen);
    if (!ref) { this.mark(pos.fen); return { state: 'same' }; }
    const diff = w.change(ref, frame);
    if (diff < SAME) {
      this.mark(pos.fen); // licht verandert langzaam: het voorbeeld schuift mee
      this.rejected.delete(pos.fen);
      return { state: 'same' };
    }
    if (this.still !== SETTLE && this.still !== ASK_AFTER && this.still % RECHECK) return { state: 'unclear', diff };

    const exclude = this.rejected.get(pos.fen) || new Set();
    const one = pos.over ? [] : w.explain(ref, frame, pos.fen, { exclude });
    const two = pos.over ? [] : w.explain(ref, frame, pos.fen, { exclude, two: true });
    const double = two[0] && two[0].score > 1.08 * Math.max(0, one[0]?.score ?? 0);
    if (!exclude.size) {
      if (double && sure(two[0])) return { state: 'same', action: { type: 'moves', ucis: two[0].ucis } };
      if (!double && sure(one[0])) return { state: 'same', action: { type: 'moves', ucis: one[0].ucis } };
    }
    // Past het beter bij de vorige stelling? Dan is de zet teruggenomen of alsnog anders gezet (of half gezien, zoals een rokade).
    const before = pos.prevFen && this.refs.get(pos.prevFen);
    if (before && !exclude.size) {
      if (w.change(before, frame) < SAME) return { state: 'same', action: { type: 'undo' } };
      const other = w.explain(before, frame, pos.prevFen, { exclude: this.rejected.get(pos.prevFen) })[0];
      if (sure(other) && other.ucis[0] !== pos.lastUci && other.covered > (one[0]?.covered ?? 0) + 0.15) {
        return { state: 'same', action: { type: 'moves', ucis: other.ucis, replace: true } };
      }
    }
    const options = [...(double ? [two[0]] : []), ...one].filter(m => m.score > 0 && m.fill >= 0.2).slice(0, 4);
    if (options.length && (exclude.size || this.still >= ASK_AFTER)) return { state: 'unclear', diff, action: { type: 'ask', options } };
    return { state: 'unclear', diff };
  }
}
