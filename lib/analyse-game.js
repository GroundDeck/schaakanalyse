// Analyseer alle stellingen van een partij met een UciEngine (Node of browser).
import { parseGame } from './game.js';
import { reviewGame, fenAt } from './review.js';

export const ANALYSIS_VERSION = 1;

// engine mag één engine zijn of een lijst engines: met meerdere engines worden de stellingen
// tegelijk geanalyseerd (elke engine pakt de volgende stelling uit de rij). Zelfde resultaat, sneller.
// movetime (ms) = optionele tijdslimiet per stelling.
export async function analysePositions(engine, game, { depth = 14, multipv = 2, movetime = null, onProgress = null, shouldStop = null } = {}) {
  const engines = Array.isArray(engine) ? engine : [engine];
  await Promise.all(engines.map(e => e.newGame()));
  const n = game.moves.length;
  const positions = new Array(n + 1);
  let next = 0;
  let done = 0;
  const worker = async eng => {
    while (next <= n) {
      const i = next++;
      if (shouldStop?.()) throw new Error('gestopt');
      const st = game.states[i];
      if (st.checkmate || st.stalemate || st.insufficient || st.threefold) {
        positions[i] = { depth: 0, lines: [] };
      } else {
        const r = await eng.analyse(fenAt(game, i), { depth, multipv, movetime });
        positions[i] = {
          depth: r.depth,
          lines: r.lines.map(l => {
            const o = { uci: l.uci, pv: l.pv.slice(0, 12) };
            if (l.mate !== undefined) o.mate = l.mate; else o.cp = l.cp;
            return o;
          }),
        };
      }
      onProgress?.(++done, n + 1);
    }
  };
  await Promise.all(engines.map(worker));
  return positions;
}

// Compacte review voor in het JSON-bestand (leesbaar voor Claude in andere chats)
export function compactReview(review) {
  return {
    opening: review.opening,
    summary: review.summary,
    keyMoments: review.keyMoments,
    moves: review.moves.map(m => ({
      ply: m.ply, n: m.moveNo, c: m.color, san: m.san, cls: m.cls, eval: m.evalAfterStr,
      loss: m.loss, best: m.bestSan, line: ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(m.cls) ? m.bestLineSan : undefined,
      text: m.text, tags: m.tags.length ? m.tags : undefined, phase: m.phase, clock: m.clock ?? undefined,
    })),
  };
}

export async function analyseGameRecord(engine, record, { depth = 14, multipv = 2, movetime = null, openings = null, onProgress = null, shouldStop = null } = {}) {
  const game = parseGame(record.pgn);
  const positions = await analysePositions(engine, game, { depth, multipv, movetime, onProgress, shouldStop });
  const review = reviewGame(game, positions, { openings, playerColor: record.playerColor || null, names: { w: record.white?.name, b: record.black?.name } });
  const first = Array.isArray(engine) ? engine[0] : engine;
  return {
    version: ANALYSIS_VERSION,
    ...record,
    engine: { name: first.name, depth, multipv, ...(movetime ? { movetime } : {}) },
    analysedAt: new Date().toISOString(),
    positions,
    review: compactReview(review),
  };
}
