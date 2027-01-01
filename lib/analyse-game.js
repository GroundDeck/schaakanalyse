// Analyseer alle stellingen van een partij met een UciEngine (Node of browser).
import { parseGame } from './game.js';
import { reviewGame, fenAt } from './review.js';
import { perspectiveFields } from './chesscom.js';

export const ANALYSIS_VERSION = 1;
// Gaat omhoog als de classificatie verandert: opgeslagen samenvattingen worden dan opnieuw berekend
// uit de bewaarde engine-lijnen (geen nieuwe analyse nodig). 2 = rating-afhankelijk + Lastig (dec 2026), 3 = + vaardigheden.
export const REVIEW_VERSION = 3;

// Opties voor reviewGame uit een partij-record: namen, ratings (rating-afhankelijke classificatie).
export function reviewOptions(rec, game, { openings = null, playerColor = rec.playerColor || null } = {}) {
  const num = v => (Number.isFinite(+v) && +v > 0 ? +v : null);
  return {
    openings, playerColor,
    names: { w: rec.white?.name, b: rec.black?.name },
    ratings: { w: num(rec.white?.rating) ?? num(game?.headers?.WhiteElo), b: num(rec.black?.rating) ?? num(game?.headers?.BlackElo) },
  };
}

// Samenvatting opnieuw berekenen als die met een oudere classificatie is gemaakt. Geeft null als dat niet hoeft.
export function refreshedReview(analysis, openings) {
  if (!analysis?.positions || !analysis.pgn || analysis.review?.v === REVIEW_VERSION) return null;
  const game = parseGame(analysis.pgn);
  return { ...analysis, review: compactReview(reviewGame(game, analysis.positions, reviewOptions(analysis, game, { openings }))) };
}

// Stellingen 0..n in aaneengesloten blokken (8 tot 16 stellingen, ongeveer één blok per engine).
export function positionBlocks(n, engineCount) {
  const size = Math.max(8, Math.min(16, Math.ceil((n + 1) / Math.max(1, engineCount))));
  const blocks = [];
  for (let s = 0; s <= n; s += size) {
    const b = [];
    for (let i = Math.min(n, s + size - 1); i >= s; i--) b.push(i); // van achter naar voren
    blocks.push(b);
  }
  return blocks;
}

// Eén blok stellingen doorrekenen (van achter naar voren) en in positions zetten. nodes = grens per stelling (voor sync/calc.js).
export async function analyseBlock(eng, game, block, positions, { depth = 14, multipv = 2, movetime = null, nodes = null, shouldStop = null, onDone = null } = {}) {
  await eng.newGame(); // elk blok begint met een lege hashtabel: zelfde uitkomst, welke engine het ook doet
  for (const i of block) {
    if (shouldStop?.()) throw new Error('gestopt');
    const st = game.states[i];
    if (st.checkmate || st.stalemate || st.insufficient || st.threefold) {
      positions[i] = { depth: 0, lines: [] };
    } else {
      const r = await eng.analyse(fenAt(game, i), { depth, multipv, movetime, nodes });
      positions[i] = {
        depth: r.depth,
        lines: r.lines.map(l => {
          const o = { uci: l.uci, pv: l.pv.slice(0, 12) };
          if (l.mate !== undefined) o.mate = l.mate; else o.cp = l.cp;
          return o;
        }),
      };
    }
    onDone?.();
  }
}

// engine mag één engine zijn of een lijst engines: met meerdere engines worden de stellingen
// tegelijk geanalyseerd. Elke engine pakt het volgende blok opeenvolgende stellingen en rekent dat
// van achter naar voren door, met zijn hashtabel van de vorige stelling erbij: wat hij na de zet al
// heeft uitgerekend, helpt bij de stelling ervoor. Gemeten (dec 2026): even goede beoordelingen als
// elke stelling los, met MultiPV 2 ongeveer 40% sneller dan de oude MultiPV 3.
// movetime (ms) = optionele tijdslimiet per stelling.
export async function analysePositions(engine, game, { depth = 14, multipv = 2, movetime = null, onProgress = null, shouldStop = null } = {}) {
  const engines = Array.isArray(engine) ? engine : [engine];
  const n = game.moves.length;
  const positions = new Array(n + 1);
  const blocks = positionBlocks(n, engines.length);
  let done = 0;
  const worker = async eng => {
    while (blocks.length) {
      await analyseBlock(eng, game, blocks.shift(), positions, { depth, multipv, movetime, shouldStop, onDone: () => onProgress?.(++done, n + 1) });
    }
  };
  await Promise.all(engines.map(worker));
  return positions;
}

// Compacte review voor in het JSON-bestand (leesbaar voor Claude in andere chats)
export function compactReview(review) {
  return {
    v: REVIEW_VERSION,
    opening: review.opening,
    summary: review.summary,
    keyMoments: review.keyMoments,
    moves: review.moves.map(m => ({
      ply: m.ply, n: m.moveNo, c: m.color, san: m.san, cls: m.cls, eval: m.evalAfterStr,
      loss: m.loss, best: m.bestSan, line: ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(m.cls) ? m.bestLineSan : undefined,
      text: m.brief, tags: m.tags.length ? m.tags : undefined, phase: m.phase, clock: m.clock ?? undefined,
    })),
  };
}

// Dezelfde analyse vanuit de andere kant bekijken (bijv. als de verkeerde gebruikersnaam was ingesteld).
// Geen engine nodig: de engine-lijnen blijven, alleen de teksten, uitslag en "jouw" nauwkeurigheid veranderen.
export function recordWithPerspective(rec, playerColor) {
  const pgnResult = /\[Result\s+"([^"]*)"\]/.exec(rec.pgn || '')?.[1] || null;
  const f = perspectiveFields(rec.white, rec.black, playerColor, pgnResult);
  if (rec.source === 'pgn' || f.how == null) { delete f.how; delete f.howNl; } // bij een geplakte PGN blijft de beschrijving van het einde staan
  return { ...rec, ...f };
}

export function withPerspective(analysis, playerColor, { openings = null } = {}) {
  const f = recordWithPerspective(analysis, playerColor);
  const game = parseGame(analysis.pgn);
  const review = reviewGame(game, analysis.positions, reviewOptions(analysis, game, { openings, playerColor: f.playerColor }));
  const out = { ...analysis, ...f, review: compactReview(review), perspectiveFixedAt: new Date().toISOString() };
  delete out.playerAccuracy; // oude samenvatting (van de lokale index) klopt niet meer
  delete out.summaryOnly;
  return out;
}

// Het partij-record (zonder engine-gegevens), om een partij opnieuw te analyseren
export function recordOf(analysis) {
  const { positions, review, engine, analysedAt, version, perspectiveFixedAt, summaryOnly, ...rec } = analysis;
  return rec;
}

export async function analyseGameRecord(engine, record, { depth = 14, multipv = 2, movetime = null, openings = null, onProgress = null, shouldStop = null } = {}) {
  const game = parseGame(record.pgn);
  const positions = await analysePositions(engine, game, { depth, multipv, movetime, onProgress, shouldStop });
  const first = Array.isArray(engine) ? engine[0] : engine;
  return finishAnalysis(record, game, positions, { name: first.name, depth, multipv, ...(movetime ? { movetime } : {}) }, openings);
}

// Het geheel dat we bewaren: de partij, de engine-lijnen en de beoordeling
export function finishAnalysis(record, game, positions, engine, openings) {
  const review = reviewGame(game, positions, reviewOptions(record, game, { openings }));
  return { version: ANALYSIS_VERSION, ...record, engine, analysedAt: new Date().toISOString(), positions, review: compactReview(review) };
}
