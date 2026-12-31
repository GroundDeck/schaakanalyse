// Partij-review: zetclassificatie, nauwkeurigheid, fases en coach-uitleg (Nederlands).
// Werkt in Node en browser. Invoer: parseGame()-resultaat + engine-stellingen (zie analyse-game.js).
//
// Methode (zo dicht mogelijk bij chess.com, zie hun uitleg "How are moves classified?"):
//  - Elke stelling krijgt een winstkans (0-100%) uit de engine-score. Net als bij chess.com hangt die af van
//    de rating van de speler: een beginner zet een voordeel minder vaak om in winst, dus dezelfde engine-score
//    is voor een 400-speler minder "gewonnen" dan voor een 2000-speler (zie winPctFor).
//  - Verlies van een zet = daling in winstkans voor de speler ("expected points" lost).
//  - Drempels (chess.com): Beste = 0, Uitstekend <0.02, Goed <0.05, Onnauwkeurig <0.10, Fout <0.20, Blunder >=0.20.
//    Blunder telt alleen als je materiaal verliest of mat toestaat (anders: Fout), net als bij chess.com.
//  - Geweldig / Briljant / Lastig: zie classifySpecial. Voor lagere ratings ruimer, zoals chess.com zegt te doen.
//  - Nauwkeurigheid per zet en per partij: lichess-formule (gewogen + harmonisch gemiddelde), met de gewone
//    winstkans (niet rating-afhankelijk), zodat oude en nieuwe partijen vergelijkbaar blijven.
import { Chess } from '../vendor/chess.js';
import { PIECE_VALUE, PIECE_NAME, PIECE_PLURAL, START_FEN, material, pvToSan, formatLine, fenKey } from './game.js';
import { seeCapture, attackTargets, flipTurn, hanging, matDiff, settle } from './exchange.js';
import { skillStats } from './skills.js';
import { moveIdeas, ideaSentence, pickIdeas, moveConcern } from './move-ideas.js';
import { explainSacrifice, giftText, whyBetter, balanceAfter } from './compare.js';

export const CLS = {
  brilliant: { label: 'Briljant', short: '!!', color: '#26c2a3' },
  great: { label: 'Geweldig', short: '!', color: '#749bbf' },
  tricky: { label: 'Lastig', short: '!?', color: '#8f6bd8' },
  book: { label: 'Boek', short: 'B', color: '#d5a47d' },
  best: { label: 'Beste', short: '★', color: '#81b64c' },
  excellent: { label: 'Uitstekend', short: '✓✓', color: '#96bc4b' },
  good: { label: 'Goed', short: '✓', color: '#95af8a' },
  forced: { label: 'Gedwongen', short: '→', color: '#97af8b' },
  inaccuracy: { label: 'Onnauwkeurig', short: '?!', color: '#f7c045' },
  mistake: { label: 'Fout', short: '?', color: '#ffa459' },
  miss: { label: 'Gemist', short: '✗', color: '#ff7769' },
  blunder: { label: 'Blunder', short: '??', color: '#fa412d' },
};
// zelfde volgorde als het overzicht van chess.com
export const CLS_ORDER = ['brilliant', 'great', 'tricky', 'book', 'best', 'excellent', 'good', 'forced', 'inaccuracy', 'mistake', 'miss', 'blunder'];
export const BAD = ['inaccuracy', 'mistake', 'miss', 'blunder'];
// zetten die een eigen animatie en "belangrijk moment" krijgen
export const SPECIAL = ['brilliant', 'great', 'tricky'];

export const TAG_LABEL = {
  hangs_piece: 'Stuk laten hangen',
  loses_material: 'Materiaal verloren (tactiek)',
  allowed_mate: 'Mat toegestaan',
  missed_mate: 'Mat gemist',
  missed_material: 'Gratis materiaal laten liggen',
  stalemate_blunder: 'Pat gezet terwijl je won',
  repetition_while_winning: 'Herhaling terwijl je won',
  insufficient_while_winning: 'Remise door te weinig materiaal terwijl je won',
  fork: 'Vork toegestaan',
  delivered_mate: 'Mat gegeven',
};

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function winPct(ev) {
  if (!ev) return 50;
  if (ev.mate !== undefined && ev.mate !== null) {
    if (ev.mate === 0) return ev.winner === 'w' ? 100 : 0;
    return ev.mate > 0 ? 100 : 0;
  }
  const cp = clamp(ev.cp ?? 0, -1000, 1000);
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

// Rating-afhankelijke winstkans (voor de classificatie). Bij 1800+ gelijk aan winPct; lager wordt de curve
// vlakker: +3 is voor een 400-speler ongeveer 66% in plaats van 75%. Zonder rating: gewone winPct.
export function ratingFactor(rating) {
  const r = Number(rating);
  if (!Number.isFinite(r) || r <= 0) return 1;
  return clamp(0.6 + 0.4 * (r - 400) / 1400, 0.6, 1);
}
export function winPctFor(ev, rating) {
  if (!ev || (ev.mate !== undefined && ev.mate !== null)) return winPct(ev);
  const cp = clamp(ev.cp ?? 0, -1000, 1000);
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * ratingFactor(rating) * cp)) - 1);
}

export function moveAccuracy(wpBefore, wpAfter) {
  if (wpAfter >= wpBefore) return 100;
  const raw = 103.1668 * Math.exp(-0.04354 * (wpBefore - wpAfter)) - 3.1669 + 1;
  return clamp(raw, 0, 100);
}

export function fmtEval(ev) {
  if (!ev) return '';
  if (ev.mate === 0) return ev.winner === 'w' ? '1-0' : '0-1';
  if (ev.draw) return '½-½';
  if (ev.mate !== undefined && ev.mate !== null) return (ev.mate > 0 ? 'M' : '-M') + Math.abs(ev.mate);
  const v = (ev.cp ?? 0) / 100;
  return (v > 0 ? '+' : '') + v.toFixed(Math.abs(v) >= 10 ? 0 : 1);
}

export function lineEval(l) {
  return l.mate !== undefined && l.mate !== null ? { mate: l.mate } : { cp: l.cp };
}

export function fenAt(game, i) {
  return i === 0 ? (game.moves[0]?.fenBefore ?? game.startFen) : game.moves[i - 1].fenAfter;
}

export function positionEval(game, positions, i) {
  const st = game.states[i];
  const stm = fenAt(game, i).split(' ')[1];
  if (st.checkmate) return { mate: 0, winner: stm === 'w' ? 'b' : 'w' };
  if (st.stalemate || st.insufficient || st.threefold) return { cp: 0, draw: true };
  const l = positions[i]?.lines?.[0];
  return l ? lineEval(l) : { cp: 0 };
}

// ---------- materiaal / tactiek-hulpjes ----------

// Hoogste materiaalwinst die de tegenstander van `color` kan halen door een stuk van `color` te slaan.
function maxHanging(fen, color) {
  const f = fen.split(' ')[1] === color ? flipTurn(fen) : fen;
  let chess;
  try { chess = new Chess(f); } catch { return { value: 0 }; }
  let best = { value: 0 };
  const attacker = color === 'w' ? 'b' : 'w';
  for (const row of chess.board()) for (const sq of row) {
    if (!sq || sq.color !== color || sq.type === 'k' || sq.type === 'p') continue;
    if (!chess.attackers(sq.square, attacker).length) continue;
    const v = seeCapture(f, sq.square);
    if (v > best.value) best = { value: v, square: sq.square, type: sq.type };
  }
  return best;
}

function forkTargets(fenAfterOppMove, sq, victimColor) {
  const chess = new Chess(fenAfterOppMove);
  const targets = [];
  for (const row of chess.board()) for (const p of row) {
    if (!p || p.color !== victimColor) continue;
    if (p.type === 'p') continue;
    if (chess.attackers(p.square, victimColor === 'w' ? 'b' : 'w').includes(sq)) targets.push(p);
  }
  return targets;
}

// ---------- review ----------

// playerColor: 'w' | 'b' | null. Bij een bekende speler gaan de teksten over "je" voor jouw zetten en over
// de naam van de tegenstander (names[kleur]) voor diens zetten. Zonder speler: alles in de je-vorm.
// Is de zet een stukoffer? (voor Briljant en Lastig) Het gezette stuk kan met winst geslagen worden, of
// door de zet komt een ander stuk "hangen" dat eerst veilig stond.
// need = hoeveel materiaal je minstens weggeeft (2 = een stuk voor een pion; voor beginners 1, zoals een
// paard voor twee pionnen: chess.com rekent offers voor lagere ratings ruimer).
function isSacrifice(game, i, m, c, need = 2) {
  const capturedValue = m.captured ? PIECE_VALUE[m.captured] : 0;
  const seeTo = m.piece !== 'p' && m.piece !== 'k' ? seeCapture(m.fenAfter, m.to) : 0;
  if (seeTo - capturedValue >= need) return true;
  if (game.states[i].check) return false;
  const hangAfter = maxHanging(m.fenAfter, c);
  if (hangAfter.value < 3 || hangAfter.square === m.to) return false;
  const hangBefore = maxHanging(m.fenBefore, c);
  return hangAfter.value - capturedValue >= 2 && hangAfter.value > hangBefore.value + 1;
}

// Zelfde stukken terugslaan na een ruil (geen Geweldig/Lastig)
function simpleRecapture(game, i, m) {
  const prev = game.moves[i - 1];
  return !!(prev && prev.captured && prev.to === m.to && m.captured && PIECE_VALUE[m.captured] <= PIECE_VALUE[prev.captured] + 1);
}

// Welke dreiging maakt de zet? 'mate' (dreigt mat in 1), 'fork' (valt twee waardevolle doelen tegelijk aan) of null.
export function threatKind(fenBefore, uci) {
  let chess;
  try { chess = new Chess(fenBefore); } catch { return null; }
  let mv;
  try { mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return null; }
  const c = mv.color;
  const opp = c === 'w' ? 'b' : 'w';
  if (attackTargets(chess, mv.to, mv.piece, opp).length >= 2) return 'fork';
  if (chess.inCheck()) return null;
  let threat;
  try { threat = new Chess(flipTurn(chess.fen())); } catch { return null; }
  for (const t of threat.moves({ verbose: true })) {
    threat.move(t);
    const mate = threat.isCheckmate();
    threat.undo();
    if (mate) return 'mate';
  }
  return null;
}

const isRetreat = m => m.piece !== 'p' && !m.captured && (m.color === 'w' ? m.to[1] < m.from[1] : m.to[1] > m.from[1]);
const sameScore = (a, b) => (a.mate ?? null) === (b.mate ?? null) && (a.mate != null || a.cp === b.cp);

// Verliest deze zet materiaal of staat hij mat toe? (chess.com: anders is het geen Blunder maar een Fout)
function losesMaterialOrMate(m, c, evA, refut) {
  if (evA.mate !== undefined && evA.mate !== null && evA.mate !== 0 && (c === 'w' ? evA.mate < 0 : evA.mate > 0)) return true;
  if (!refut?.pv?.length) return true; // niet te controleren: laten staan
  const s = settle(m.fenAfter, refut.pv);
  return matDiff(m.fenBefore, c) - matDiff(s.fen, c) >= 2;
}

// playerColor: 'w' | 'b' | null. Bij een bekende speler gaan de teksten over "je" voor jouw zetten en over
// de naam van de tegenstander (names[kleur]) voor diens zetten. Zonder speler: alles in de je-vorm.
// neutral: niemand is "je" (meekijken bij twee anderen): alle teksten gaan over wit en zwart.
// ratings: { w, b } (chess.com-rating op het moment van de partij), voor de rating-afhankelijke classificatie.
export function reviewGame(game, positions, { openings = null, playerColor = null, names = null, ratings = null, neutral = false } = {}) {
  const n = game.moves.length;
  const evals = [];
  for (let i = 0; i <= n; i++) evals.push(positionEval(game, positions, i));
  const wps = evals.map(winPct);
  const moves = [];
  let inBook = !!openings;
  let opening = null;
  const seenLessons = new Set(); // algemene lessen ("ontwikkel eerst je stukken") één keer per partij

  for (let i = 0; i < n; i++) {
    const m = game.moves[i];
    const c = m.color;
    const opp = c === 'w' ? 'b' : 'w';
    const rating = ratings?.[c] ?? null;
    const rf = ratingFactor(rating); // 1 = sterk/onbekend, 0.6 = beginner
    const pov = wp => (c === 'w' ? wp : 100 - wp);
    const wpR = ev => pov(winPctFor(ev, rating)); // rating-afhankelijk, voor de classificatie
    const lines = positions[i]?.lines || [];
    const best = lines[0];
    const second = lines[1];
    const stAfter = game.states[i + 1];
    const drawAfter = stAfter.stalemate || stAfter.insufficient || stAfter.threefold;
    const final = stAfter.checkmate || drawAfter;

    // nauwkeurigheid: gewone winstkans (lichess)
    const wpBefore = pov(wps[i]);
    let wpAfter = pov(wps[i + 1]);
    const same = lines.find(l => l.uci === m.uci);
    if (same && !final) wpAfter = pov(winPct(lineEval(same)));
    const accuracy = moveAccuracy(wpBefore, wpAfter);

    // classificatie: verlies in "expected points" volgens de rating van de speler
    const evPlayed = same && !final ? lineEval(same) : evals[i + 1];
    const cBefore = wpR(evals[i]);
    const cAfter = wpR(evPlayed);
    const loss = Math.max(0, cBefore - cAfter) / 100;
    // Beste = de zet van de engine (of een zet met precies dezelfde score). Een kleine afwijking is Uitstekend.
    const isBest = stAfter.checkmate || (best ? best.uci === m.uci || (!!same && sameScore(same, best)) : loss === 0);

    let cls = null;
    if (inBook && openings && openings[fenKey(m.fenAfter)]) {
      cls = 'book';
      const o = openings[fenKey(m.fenAfter)];
      opening = { eco: o[0], name: o[1], ply: m.ply };
    } else inBook = false;

    if (!cls && game.states[i].legalMoves === 1) cls = 'forced';

    const prevCls = moves[i - 1]?.cls;
    let special = null; // extra gegevens voor de uitleg (Geweldig/Lastig)
    if (!cls) {
      const nearBest = isBest || loss < 0.02;
      const sac = !stAfter.checkmate && (nearBest || loss < 0.10) ? isSacrifice(game, i, m, c, rf < 0.85 ? 1 : 2) : false;
      // Briljant: (bijna) beste zet + stukoffer, je stond nog niet volledig gewonnen en staat er daarna niet slecht voor.
      // Uitzondering: een offer dat de enige snelle weg naar mat is (zoals een damesoffer met mat in 2).
      const mateOf = l => (l && l.mate != null && (c === 'w' ? l.mate > 0 : l.mate < 0) ? Math.abs(l.mate) : null);
      const onlyMate = isBest && mateOf(best) && !(mateOf(second) && mateOf(second) <= mateOf(best) + 1);
      if (nearBest && sac && (cBefore < 90 || onlyMate) && cAfter >= 50 - 5 * (1 - rf) / 0.4) cls = 'brilliant';
      else if (isBest) {
        cls = 'best';
        const st = game.states[i];
        const trivialCheckEscape = st.check && st.legalMoves <= 2;
        const freeCapture = m.captured && seeCapture(m.fenBefore, m.to) >= 2;
        const punishes = ['mistake', 'blunder', 'miss'].includes(prevCls);
        if (second && !stAfter.checkmate && !simpleRecapture(game, i, m) && !trivialCheckEscape && (!freeCapture || punishes)) {
          // Geweldig: de enige goede zet. De op-één-na-beste is duidelijk slechter én verandert de uitslag
          // (gewonnen -> gelijk, gelijk -> verloren). Voor beginners ruimer, zoals bij chess.com.
          const secondWp = wpR(lineEval(second));
          const cat = wp => (wp < 40 ? 0 : wp <= 60 ? 1 : 2);
          const need = 10 + 5 * (rf - 0.6) / 0.4; // 10 (beginner) .. 15 (1800+)
          if (cAfter - secondWp >= need && cat(cAfter) > cat(secondWp) && cAfter >= 40) {
            cls = 'great';
            special = { secondSan: pvToSan(m.fenBefore, [second.uci], 1)[0], secondEval: lineEval(second) };
          }
        }
      } else if (loss < 0.02) cls = 'excellent';
      else if (loss < 0.05) cls = 'good';
      else if (loss < 0.10) cls = 'inaccuracy';
      else if (loss < 0.20) cls = 'mistake';
      else cls = 'blunder';

      // Lastig: een Goede of Onnauwkeurige zet met een offer of dreiging (vork, mat) waar de tegenstander
      // precies het goede antwoord op moet vinden. Niet bij terugtrekken of gewoon terugslaan, en niet als de
      // beste zet zelf dezelfde soort dreiging was.
      if ((cls === 'good' || cls === 'inaccuracy') && !isRetreat(m) && !simpleRecapture(game, i, m)) {
        const kind = sac ? 'sacrifice' : threatKind(m.fenBefore, m.uci);
        const bestKind = kind && best && best.uci !== m.uci
          ? (kind === 'sacrifice' ? null : threatKind(m.fenBefore, best.uci)) : null;
        const reply = positions[i + 1]?.lines || [];
        if (kind && bestKind !== kind && reply.length >= 2) {
          const afterSecondReply = wpR(lineEval(reply[1]));
          if (afterSecondReply - cAfter >= 10 && afterSecondReply >= cBefore) {
            cls = 'tricky';
            special = { kind, answerSan: pvToSan(m.fenAfter, [reply[0].uci], 1)[0] };
          }
        }
      }

      // Blunder telt alleen als je materiaal verliest of mat toestaat
      if (cls === 'blunder' && !losesMaterialOrMate(m, c, evals[i + 1], positions[i + 1]?.lines?.[0])) cls = 'mistake';
    }

    // Gemist: tegenstander maakte net een fout en je profiteert niet
    if (['inaccuracy', 'mistake', 'blunder'].includes(cls) && i > 0 && loss >= 0.10) {
      if (['mistake', 'blunder'].includes(prevCls)) {
        const beforeOppError = wpR(evals[i - 1]);
        if (cBefore - beforeOppError >= 10 && cAfter >= beforeOppError - 5) cls = 'miss';
      }
    }
    // Mat-in-1/2 gemist telt altijd als Gemist (leermoment)
    const moverMate = best && best.mate !== undefined && (c === 'w' ? best.mate > 0 : best.mate < 0) ? Math.abs(best.mate) : null;
    const evA = evals[i + 1];
    const keepsMate = stAfter.checkmate || (evA.mate !== undefined && evA.mate !== 0 && (c === 'w' ? evA.mate > 0 : evA.mate < 0));
    if (moverMate && moverMate <= 2 && !keepsMate && !['blunder', 'mistake', 'miss'].includes(cls)) cls = 'miss';

    const bestSan = best ? pvToSan(m.fenBefore, [best.uci], 1)[0] : null;
    const bestLine = best ? pvToSan(m.fenBefore, best.pv, 8) : [];
    const me = !neutral && (!playerColor || c === playerColor);
    const who = names?.[c] || (c === 'w' ? 'wit' : 'zwart');
    const ctx = { special, game, positions, i, m, c, opp, best, bestSan, bestLine, wpBefore, wpAfter, loss, cls, evals, opening, moverMate, keepsMate, stAfter, me, who, neutral, seen: seenLessons };
    // Eerst snel: soorten fouten en een korte tekst (voor overzichten). De volledige uitleg met alle ideeën achter
    // de zet kost meer rekenwerk en wordt pas gemaakt als iemand hem leest (zie `text` hieronder).
    const out = x => (neutral ? neutralText(x, opp) : x);
    const quick = explain({ ...ctx, quick: true });
    const tags = quick.tags;
    let full = null;
    let follow = null;
    const story = () => (full ||= explain(ctx));

    moves.push({
      ply: m.ply, moveNo: m.moveNo, color: c, san: m.san, uci: m.uci, from: m.from, to: m.to,
      cls, loss: +loss.toFixed(4), accuracy: +accuracy.toFixed(1),
      wpBefore: +wpBefore.toFixed(1), wpAfter: +wpAfter.toFixed(1),
      evalAfter: evals[i + 1], evalAfterStr: fmtEval(evals[i + 1]),
      bestUci: best?.uci || null, bestSan, bestLineSan: bestLine.length ? formatLine(m.fenBefore, bestLine) : '',
      phase: phaseOf(m.fenBefore, m.ply, cls === 'book'),
      clock: m.clock, tags,
      ...chanceOf(ctx, tags),
      brief: out(quick.text), // korte tekst
      get text() { return out(story().text); }, // volledige uitleg
      get bestWhy() { return story().bestWhy || ''; }, // waarom de beste zet beter was (apart, zodat je hem kunt verbergen)
      get follow() { return (follow ||= followUps(ctx, story())); }, // reeksen vanaf de stelling na deze zet: [{ label, ucis }]
      get show() { return story().show; }, // pijlen, velden en vervolg die de uitleg op het bord laten zien
    });
  }

  const startColor = game.moves[0]?.color || 'w';
  const acc = gameAccuracy(moves, wps, startColor);
  const summary = { w: summarize(moves, 'w'), b: summarize(moves, 'b') };
  // wie stond gewonnen toen het eindspel begon? (voor "gewonnen eindspel ook gewonnen")
  const endAt = moves.findIndex(x => x.phase === 'endgame');
  if (endAt >= 0) summary.endLead = wps[endAt] >= 75 ? 'w' : wps[endAt] <= 25 ? 'b' : null;
  summary.w.accuracy = acc.w; summary.b.accuracy = acc.b;
  const keyMoments = moves.filter(x => ['blunder', 'mistake', 'miss', ...SPECIAL].includes(x.cls)).map(x => x.ply);

  return { moves, evals, wps, opening, summary, keyMoments };
}

function phaseOf(fen, ply, book) {
  const m = material(fen);
  if (m.wNP + m.bNP <= 20) return 'endgame';
  if (book || ply <= 20) return 'opening';
  return 'middlegame';
}

function summarize(moves, color) {
  const mine = moves.filter(m => m.color === color);
  const counts = Object.fromEntries(CLS_ORDER.map(k => [k, 0]));
  const tags = {};
  const phases = {};
  for (const m of mine) {
    counts[m.cls]++;
    for (const t of m.tags) tags[t] = (tags[t] || 0) + 1;
    (phases[m.phase] ||= []).push(m.accuracy);
  }
  const phaseAcc = Object.fromEntries(Object.entries(phases).map(([k, v]) => [k, +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)]));
  return { moves: mine.length, counts, tags, phaseAcc, skills: skillStats(moves, color) };
}

// Voor tactiek en strategie: was er een kans (mat of materiaalwinst die maar met één zet lukte), en is die gevonden?
// quiet = een rustige zet: niets te slaan, geen schaak en geen tactiek.
function chanceOf({ game, m, c, best, moverMate, positions, i, loss, cls, stAfter }, tags) {
  const quiet = !m.captured && !m.promotion && !/[+#]/.test(m.san) && !tags.length && !['book', 'forced'].includes(cls);
  if (!best || cls === 'book' || cls === 'forced') return { chance: null, quiet };
  const second = positions[i].lines[1];
  const pov = l => { const wp = winPct(lineEval(l)); return c === 'w' ? wp : 100 - wp; };
  let chance = !!moverMate && moverMate <= 3;
  if (!chance && second && pov(best) - pov(second) >= 8) chance = matDiff(settle(m.fenBefore, best.pv).fen, c) - matDiff(m.fenBefore, c) >= 2;
  if (!chance || (!moverMate && simpleRecapture(game, i, m))) return { chance: null, quiet };
  return { chance: stAfter.checkmate || best.uci === m.uci || loss < 0.02 ? 'found' : 'missed', quiet: false };
}

function std(xs) {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
}

function gameAccuracy(moves, wps, startColor) {
  const n = wps.length;
  if (n < 3) return { w: null, b: null };
  const ws = clamp(Math.floor(n / 10), 2, 8);
  const windows = [];
  for (let k = 0; k < Math.min(ws, n) - 2; k++) windows.push(wps.slice(0, ws));
  for (let k = 0; k + ws <= n; k++) windows.push(wps.slice(k, k + ws));
  const weights = windows.map(xs => clamp(std(xs), 0.5, 12));
  const per = { w: [], b: [] };
  moves.forEach((m, i) => per[m.color].push({ acc: m.accuracy, w: weights[i] ?? 1 }));
  const out = {};
  for (const col of ['w', 'b']) {
    const xs = per[col];
    if (!xs.length) { out[col] = null; continue; }
    const weighted = xs.reduce((a, x) => a + x.acc * x.w, 0) / xs.reduce((a, x) => a + x.w, 0);
    const harmonic = xs.length / xs.reduce((a, x) => a + 1 / Math.max(1, x.acc), 0);
    out[col] = +((weighted + harmonic) / 2).toFixed(1);
  }
  return out;
}

// ---------- uitleg ----------

const nm = t => PIECE_NAME[t] || t;
const de = t => (t === 'n' ? 'het ' : 'de ') + nm(t);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// Tekst over de tegenstander ("Kans voor jou: je kunt …") omzetten naar een tekst zonder "je".
// other = de kleur die in die tekst met "je" bedoeld wordt.
export function neutralText(text, other) {
  const who = other === 'w' ? 'wit' : 'zwart';
  const at = (offset, s) => (offset === 0 || /[.!?]\s$/.test(text.slice(0, offset)) ? cap(s) : s);
  const verb = { kunt: 'kan', hebt: 'heeft', staat: 'staat', gaf: 'gaf' };
  const type = Object.fromEntries(Object.entries(PIECE_NAME).map(([k, v]) => [v, k]));
  return text
    .replace(/\b[Jj](?:e|ij) (kunt|hebt|staat|gaf)\b/g, (m, v, o) => at(o, `${who} ${verb[v]}`))
    .replace(/\b[Jj]e (pion|paard|loper|toren|dame|koning)\b( op [a-h][1-8])?/g, (m, p, sq = '', o) => `${m[0] === 'J' ? cap(de(type[p])) : de(type[p])}${sq} van ${who}`)
    .replace(/\bje beste antwoord\b/g, 'het beste antwoord')
    .replace(/\bvoor jou\b/g, `voor ${who}`);
}

// Waarom kan dit stuk geslagen worden? ("en wordt door niets gedekt")
function hangReason(fenAfter, sq, c) {
  const chess = new Chess(fenAfter);
  const piece = chess.get(sq);
  if (!piece) return '';
  const atk = chess.attackers(sq, c === 'w' ? 'b' : 'w');
  const def = chess.attackers(sq, c);
  if (!def.length) return 'wordt door niets gedekt';
  const cheap = atk.map(a => chess.get(a)).filter(p => p.type !== 'k').sort((a, b) => PIECE_VALUE[a.type] - PIECE_VALUE[b.type])[0];
  if (cheap && PIECE_VALUE[cheap.type] < PIECE_VALUE[piece.type]) return `wordt aangevallen door een ${nm(cheap.type)}, en die is minder waard`;
  if (atk.length > def.length) return `wordt ${atk.length} keer aangevallen en maar ${def.length} keer gedekt`;
  return 'is niet goed genoeg gedekt';
}

// Hoe kwam het stuk op `sq` los te staan? De gezette man dekte het, of het werd al aangevallen.
function hangCause(m, sq, c, me) {
  const je = me ? 'je ' : '';
  if (new Chess(m.fenBefore).attackers(sq, c).includes(m.from) && !new Chess(m.fenAfter).attackers(sq, c).includes(m.to)) {
    return ` ${cap(me ? `je ${nm(m.piece)}` : de(m.piece))} dekte dat veld, en is nu weg.`;
  }
  return hanging(m.fenBefore, c).some(h => h.square === sq) ? ` Dat dreigde al vóór deze zet, dus ${je ? 'je had dat' : 'dat had'} eerst ${je ? 'moeten oplossen' : 'opgelost moeten worden'}.` : '';
}

// Balans van een slagwisseling: "een paard voor een pion". Gelijke stukken vallen tegen elkaar weg.
function netLoss(moves, c) {
  const lost = [];
  const won = [];
  for (const mv of moves) if (mv.captured) (mv.color === c ? won : lost).push(mv.captured);
  for (const p of [...lost]) {
    const k = won.indexOf(p);
    if (k >= 0) { won.splice(k, 1); lost.splice(lost.indexOf(p), 1); }
  }
  const words = list => Object.entries(list.reduce((a, p) => ({ ...a, [p]: (a[p] || 0) + 1 }), {}))
    .sort((a, b) => PIECE_VALUE[b[0]] - PIECE_VALUE[a[0]])
    .map(([p, n]) => (n === 1 ? `een ${nm(p)}` : `${n} ${{ p: 'pionnen', n: 'paarden', b: 'lopers', r: 'torens', q: 'dames' }[p]}`)).join(' en ');
  return lost.length ? { text: words(lost) + (won.length ? ` voor ${words(won)}` : ''), single: lost.length === 1 && !won.length } : null;
}

// Hoe gaat het na deze zet verder? Alleen als dat iets leert: een offer, een enige of lastige zet, een tactiek die nog
// uitgespeeld moet worden, of een fout die wordt afgestraft. Geeft [{ label, ucis }], vanaf de stelling na de zet.
const PLAY_OUT = ['fork', 'pin', 'skewer', 'discovered', 'mate-threat', 'attack'];
const PUNISHED = ['hangs_piece', 'loses_material', 'fork', 'allowed_mate'];
function followUps({ positions, i, m, c, cls, evals, stAfter, me, neutral }, { tags, sacTake, key }) {
  const pv = positions[i + 1]?.lines?.[0]?.pv;
  if (!pv?.length || stAfter.checkmate || ['book', 'forced'].includes(cls)) return [];
  // De reeks eindigt met een zet van wie het uitspeelt (odd = de tegenstander), en loopt bij mat door tot het einde
  const cut = (line, odd = 0) => {
    const chess = new Chess(m.fenAfter);
    const out = [];
    for (const u of line) {
      try { chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; }
      out.push(u);
    }
    if (chess.isCheckmate()) return out;
    const n = Math.min(out.length, 8 + odd);
    return out.slice(0, n - ((n + odd) % 2));
  };
  const rows = [];
  const add = (label, line, accepted = false) => { if (line.length >= 2) rows.push({ label, ucis: line, accepted }); };
  if (BAD.includes(cls)) {
    if (tags.some(t => PUNISHED.includes(t))) add(!me && !neutral ? 'Zo straf je het af' : 'Zo wordt het afgestraft', cut(pv, 1));
    return rows;
  }
  const main = me && !neutral ? 'Zo speel je het uit' : 'Zo gaat het verder';
  if (cls === 'brilliant') {
    const other = sacTake && sacTake[0] !== pv[0];
    add(main, cut(pv));
    if (other) add('Als het offer wordt aangenomen', cut(sacTake), true);
    return rows;
  }
  const ev = evals[i + 1];
  const mate = ev.mate != null && ev.mate !== 0 && (c === 'w') === (ev.mate > 0);
  if (['great', 'tricky'].includes(cls) || mate || (cls === 'best' && PLAY_OUT.includes(key)) || balanceAfter(m.fenAfter, pv, c).value - matDiff(m.fenAfter, c) >= 2) add(main, cut(pv));
  return rows;
}

function explain(ctx) {
  const out = explainMove(ctx);
  // Zonder eigen aanwijzingen: laat het belangrijkste idee van de zet zien, en hoe het verderging volgens de engine
  const { m, positions, i } = ctx;
  if (!out.show) out.show = { arrows: [], squares: [] };
  if (!out.show.line) out.show.line = [m.uci, ...(positions[i + 1]?.lines?.[0]?.pv || []).slice(0, 4)];
  return out;
}

function explainMove(ctx) {
  const { special = null, game, positions, i, m, c, opp, best, bestSan, bestLine, wpBefore, loss, cls, evals, opening, moverMate, keepsMate, stAfter, me = true, who = '', neutral = false, seen = null, quick = false } = ctx;
  // me = jouw zet (je-vorm); anders gaat de tekst over de tegenstander (`who`) en ben jij de "andere kant".
  const beter = me ? 'Beter was' : `Beter voor ${who} was`;
  const tags = [];
  const parts = [];
  const refut = positions[i + 1]?.lines?.[0];
  const evB = evals[i];
  const evA = evals[i + 1];
  const oppMateAfter = evA.mate !== undefined && evA.mate !== 0 && (c === 'w' ? evA.mate < 0 : evA.mate > 0) ? Math.abs(evA.mate) : null;
  const oppMateBefore = evB.mate !== undefined && evB.mate !== 0 && (c === 'w' ? evB.mate < 0 : evB.mate > 0);
  // ideeën achter de gespeelde zet, het antwoord erop en de beste zet
  const voice = { me, neutral, opening: game.startFen === START_FEN };
  const ideasOf = quick ? () => [] : moveIdeas;
  const ideas = ideasOf(m.fenBefore, m.uci, { ...voice, prev: game.moves[i - 1] });
  const marks = list => ({ arrows: (list[0]?.arrows || []).map(a => ({ ...a, brush: 'tactic' })), squares: list[0]?.squares || [] });
  const why = (max = 2) => {
    const picked = pickIdeas(ideas, max);
    return { text: ideaSentence(picked, { seen }), show: marks(picked) };
  };
  const bestLineStr = bestLine.length ? formatLine(m.fenBefore, bestLine.slice(0, 4)) : '';

  // Partij-einde
  if (stAfter.checkmate) { tags.push('delivered_mate'); return { text: me ? 'Schaakmat!' : `Schaakmat: ${who} wint.`, tags }; }
  if (stAfter.stalemate) {
    if (wpBefore >= 60) {
      tags.push('stalemate_blunder');
      if (!me) return { text: `Pat! Jij kunt geen enkele zet meer doen, maar je staat niet schaak: dat is remise. ${cap(who)} stond gewonnen (${fmtEval(evB)}), dus dat is geluk voor jou.${bestSan ? ` ${beter} ${bestSan}.` : ''}`, tags };
      return { text: `Pat! Je tegenstander kan geen enkele zet meer doen, maar staat niet schaak: dat is remise. Je stond gewonnen (${fmtEval(evB)}). Laat de andere koning altijd een vrij veld, of geef schaak.${bestSan ? ` Beter was ${bestSan}.` : ''}`, tags };
    }
    return { text: me ? 'Pat: remise. Je tegenstander heeft geen legale zetten maar staat niet schaak.' : 'Pat: remise. Jij hebt geen legale zetten, maar je staat niet schaak.', tags };
  }
  if (stAfter.threefold && wpBefore >= 65) {
    tags.push('repetition_while_winning');
    if (!me) return { text: `Drie keer dezelfde stelling = remise door herhaling, terwijl ${who} gewonnen stond (${fmtEval(evB)}). Geluk voor jou.`, tags };
    return { text: `Drie keer dezelfde stelling = remise door herhaling, terwijl je gewonnen stond (${fmtEval(evB)}). Probeer iets anders: ${bestSan || 'een andere zet'}.`, tags };
  }
  if (stAfter.insufficient && wpBefore >= 65) {
    tags.push('insufficient_while_winning');
    return { text: `Er is nu te weinig materiaal om mat te geven, dus remise, terwijl ${me ? 'je' : who} gewonnen stond (${fmtEval(evB)}).`, tags };
  }

  if (cls === 'book') {
    const w = why();
    return { text: `Theorie${opening ? `: ${opening.name}` : ''}. ${w.text}`.trim(), tags, show: w.show };
  }
  if (cls === 'forced') return { text: 'De enige legale zet.', tags };

  // Rode pijl + veld: het antwoord dat deze zet afstraft
  let show = null;
  let sacTake = null; // hoe het gaat als een offer wordt aangenomen
  let punish = null; // hoe lang het vervolg moet zijn om het te laten zien
  const danger = (uci, squares = []) => { show ||= { arrows: [{ orig: uci.slice(0, 2), dest: uci.slice(2, 4), brush: 'bad' }], squares: squares.map(x => [x, 'target']) }; };

  // Mat gemist
  if (moverMate && !keepsMate && (moverMate <= 3 || BAD.includes(cls))) {
    tags.push('missed_mate');
    if (me) parts.push(moverMate === 1 ? `Je kon direct mat geven met ${bestSan}!` : `Je miste een gedwongen mat in ${moverMate}: ${bestLineStr}.`);
    else parts.push(moverMate === 1 ? `${cap(who)} kon direct mat geven met ${bestSan}, maar zag het niet.` : `${cap(who)} miste een gedwongen mat in ${moverMate}: ${bestLineStr}.`);
  }
  // Mat toegestaan
  if (oppMateAfter && !oppMateBefore && wpBefore >= 10) {
    tags.push('allowed_mate');
    const line = refut ? pvToSan(m.fenAfter, refut.pv, oppMateAfter * 2 - 1) : [];
    if (refut) { danger(refut.uci, [refut.uci.slice(2, 4)]); punish = oppMateAfter * 2 - 1; }
    if (me) {
      parts.push(oppMateAfter === 1
        ? `Hierna kan je tegenstander direct mat geven met ${line[0] || '…'}.`
        : `Hierna heeft je tegenstander een gedwongen mat in ${oppMateAfter}: ${formatLine(m.fenAfter, line)}.`);
    } else {
      parts.push(oppMateAfter === 1
        ? `Kans voor jou: je kunt nu direct mat geven met ${line[0] || '…'}!`
        : `Kans voor jou: je hebt nu een gedwongen mat in ${oppMateAfter}: ${formatLine(m.fenAfter, line)}.`);
    }
  }

  // Materiaal verloren?
  if (!oppMateAfter && refut && BAD.includes(cls)) {
    const before = matDiff(m.fenBefore, c);
    const s = settle(m.fenAfter, refut.pv);
    const lost = before - matDiff(s.fen, c);
    if (lost >= 2) {
      const firstCap = s.moves.find(mv => mv.color === opp && mv.captured);
      const oppFirst = s.moves[0];
      const net = netLoss([...(m.captured ? [{ color: c, captured: m.captured }] : []), ...s.moves], c);
      if (oppFirst) { danger(refut.uci, firstCap === oppFirst ? [firstCap.to] : []); punish = s.moves.length; }
      const idea = ideas.find(x => ['attack', 'mate-threat', 'fork', 'pin', 'skewer'].includes(x.key));
      if (idea && !parts.length) parts.push(`Deze zet ${idea.clause}, maar er is een probleem.`);
      if (firstCap && firstCap === oppFirst && firstCap.to === m.to && firstCap.captured === m.piece) {
        tags.push('hangs_piece');
        parts.push(me
          ? `Je ${nm(m.piece)} op ${m.to} ${hangReason(m.fenAfter, m.to, c)}: ${oppFirst.san} slaat ${it(m.piece)}.`
          : `Kans voor jou: ${de(m.piece)} van ${who} op ${m.to} ${hangReason(m.fenAfter, m.to, c)}. Je kunt ${it(m.piece)} slaan met ${oppFirst.san}.`);
      } else if (firstCap && firstCap === oppFirst) {
        tags.push(PIECE_VALUE[firstCap.captured] >= 3 ? 'hangs_piece' : 'loses_material');
        parts.push(me
          ? `Hierdoor kan je tegenstander je ${nm(firstCap.captured)} op ${firstCap.to} slaan (${oppFirst.san}).${hangCause(m, firstCap.to, c, me)}`
          : `Kans voor jou: je kunt nu ${de(firstCap.captured)} van ${who} op ${firstCap.to} slaan (${oppFirst.san}).${hangCause(m, firstCap.to, c, me)}`);
      } else if (oppFirst) {
        const targets = forkTargets(oppFirst.after, oppFirst.to, c);
        if (targets.length >= 2) {
          const both = targets[0].type === targets[1].type && PIECE_PLURAL[targets[0].type];
          tags.push('fork');
          show.squares = targets.slice(0, 2).map(t => [t.square, 'target']);
          show.arrows.push(...targets.slice(0, 2).map(t => ({ orig: oppFirst.to, dest: t.square, brush: 'tactic' })));
          parts.push(me
            ? `Je tegenstander kan nu een vork spelen: ${oppFirst.san} valt ${both ? `je twee ${both}` : `je ${targets.slice(0, 2).map(t => nm(t.type)).join(' en ')}`} tegelijk aan.`
            : `Kans voor jou: een vork! ${oppFirst.san} valt ${both ? `de twee ${both}` : targets.slice(0, 2).map(t => de(t.type)).join(' en ')} van ${who} tegelijk aan.`);
        } else {
          tags.push('loses_material');
          parts.push(me
            ? `Je tegenstander wint materiaal: ${formatLine(m.fenAfter, s.moves.map(x => x.san).slice(0, 6))}.`
            : `Kans voor jou: je kunt materiaal winnen met ${formatLine(m.fenAfter, s.moves.map(x => x.san).slice(0, 6))}.`);
        }
      }
      if (net && !net.single) parts.push(me ? `Dat kost je ${net.text}.` : `Dat kost ${who} ${net.text}.`);
    } else if (lost === 1 && s.moves[0] && before - matDiff(playOut(m.fenAfter, refut.pv), c) >= 1) {
      const pawnLine = formatLine(m.fenAfter, s.moves.map(x => x.san).slice(0, 4));
      danger(refut.uci, s.moves[0].captured ? [s.moves[0].to] : []);
      punish = s.moves.length;
      parts.push(me ? `Dit kost je een pion: ${pawnLine}.` : `Kans voor jou: je kunt een pion winnen met ${pawnLine}.`);
    }
  }

  // Materiaal laten liggen?
  if (best && best.uci !== m.uci && BAD.includes(cls) && !tags.includes('missed_mate')) {
    const before = matDiff(m.fenBefore, c);
    const sb = settle(m.fenBefore, best.pv);
    const gainBest = matDiff(sb.fen, c) - before;
    let gainPlayed = matDiff(m.fenAfter, c) - before;
    if (refut) gainPlayed = matDiff(settle(m.fenAfter, refut.pv).fen, c) - before;
    if (gainBest >= 2 && gainBest - gainPlayed >= 2) {
      tags.push('missed_material');
      const first = sb.moves[0];
      const line = formatLine(m.fenBefore, sb.moves.map(x => x.san).slice(0, 6));
      if (first?.captured && seeCapture(m.fenBefore, first.to) >= PIECE_VALUE[first.captured]) {
        parts.push(me
          ? `${cap(de(first.captured))} op ${first.to} stond onbeschermd: met ${bestSan} sla je ${it(first.captured)} gratis.`
          : `Je ${nm(first.captured)} op ${first.to} stond onbeschermd: ${who} kon ${it(first.captured)} gratis slaan met ${bestSan}, maar deed het niet. Gelukkig voor jou!`);
      } else if (first?.captured) {
        parts.push(me ? `Met ${bestSan} kon je materiaal winnen (${line}).` : `Met ${bestSan} kon ${who} materiaal winnen (${line}).`);
      } else {
        parts.push(me ? `Met ${bestLineStr} kon je materiaal winnen.` : `Met ${bestLineStr} kon ${who} materiaal winnen.`);
      }
    }
  }

  // Waarom was de beste zet beter? (apart van de tekst: de lezer kan de beste zet verbergen)
  let bestWhy = '';
  const showsBest = best && best.uci !== m.uci && (BAD.includes(cls) || cls === 'good');
  if (!quick && showsBest && !tags.includes('missed_mate') && (!tags.includes('missed_material') || !new Chess(m.fenBefore).get(best.uci.slice(2, 4)))) {
    const picked = pickIdeas(ideasOf(m.fenBefore, best.uci, { ...voice, prev: game.moves[i - 1] }).filter(x => !tags.includes('missed_material') || x.w >= 70));
    bestWhy = ideaSentence(picked, { lead: 'Die zet', seen });
    if (best.mate != null && (c === 'w' ? best.mate > 0 : best.mate < 0)) bestWhy = `Die zet leidt tot een gedwongen mat in ${Math.abs(best.mate)}.`;
    else if (tags.some(t => ['hangs_piece', 'loses_material', 'fork'].includes(t)) && !picked.some(p => ['save', 'protect'].includes(p.key))
      && matDiff(settle(m.fenBefore, best.pv).fen, c) >= matDiff(m.fenBefore, c)) bestWhy = `${bestWhy} Zo ${me ? 'verlies je' : `verliest ${who}`} geen materiaal.`.trim();
  }
  // Was de gespeelde zet zelf ook goed (of vonden we hierboven niets), leg dan uit waar het verschil zit
  const closeCall = ['excellent', 'good', 'tricky'].includes(cls);
  if (!quick && best && best.uci !== m.uci && !moverMate && (closeCall || (showsBest && !bestWhy && !tags.includes('missed_material')))) {
    bestWhy = whyBetter({ m, c, best, reply: refut, played: ideas, prev: game.moves[i - 1], evals: [fmtEval(evB), fmtEval(evA)], ...voice });
  }

  const missLead = me ? 'Je tegenstander gaf je net een kans, maar die laat je liggen.' : `Jij gaf ${who} net een kans, maar ${who} laat die liggen.`;
  // Wat kan de andere kant nu doen? (bij een fout zonder direct materiaalverlies)
  const replyText = (min) => {
    if (!refut?.pv?.length) return '';
    const picked = pickIdeas(ideasOf(m.fenAfter, refut.uci, { me: !me && !neutral, neutral, prev: m }).filter(x => x.w >= min), 1);
    if (!picked.length && min > 0) return '';
    const says = ideaSentence(picked, { lead: 'Die zet', seen });
    danger(refut.uci, (picked[0]?.squares || []).map(x => x[0]));
    const san = formatLine(m.fenAfter, pvToSan(m.fenAfter, refut.pv, 1));
    return (me ? `Je tegenstander kan nu ${san} spelen. ${says}` : `Kans voor jou: je beste antwoord is ${san}. ${says}`).trim();
  };
  const concern = () => {
    const x = quick ? null : moveConcern(m.fenBefore, m.uci, voice);
    if (x) show ||= { arrows: [], squares: x.squares };
    return x?.text || '';
  };
  const say = (...xs) => parts.push(...xs.filter(Boolean));
  if (!parts.length) {
    switch (cls) {
      case 'brilliant': {
        const sac = quick ? null : explainSacrifice(m, c, positions[i + 1]?.lines || [], { me, neutral, who });
        const gift = sac?.gifts.length ? sac.gifts : seeCapture(m.fenAfter, m.to) > 0 ? [{ type: m.piece, square: m.to }] : [];
        say(gift.length ? (me ? `Briljant! Je offert ${giftText(gift, true)}.` : `Briljant van ${who}: een offer van ${giftText(gift, false)}.`)
          : (me ? 'Briljant! Je offert materiaal en dat werkt.' : `Briljant van ${who}: een offer dat werkt.`), sac?.text);
        const w = why(1);
        // wat de zet zelf al doet, als dat meer is dan "slaat de pion"
        if (!sac?.text || (pickIdeas(ideas, 1)[0]?.w || 0) >= 70) say(w.text);
        const mate = evA.mate != null && evA.mate !== 0 && (c === 'w' ? evA.mate > 0 : evA.mate < 0);
        if (mate && !sac?.text.includes('mat in')) say(`Het leidt tot een gedwongen mat in ${Math.abs(evA.mate)}.`);
        const second = positions[i].lines[1];
        const pov = ev => (c === 'w' ? winPct(ev) : 100 - winPct(ev));
        if (!quick && !mate && second && pov(evA) - pov(lineEval(second)) >= 8) say(`De op één na beste zet (${pvToSan(m.fenBefore, [second.uci], 1)[0]}) gaf maar ${fmtEval(lineEval(second))}.`);
        sacTake = sac?.take || null;
        show = sacTake ? { ...w.show, line: [m.uci, ...sacTake.slice(0, 8)] } : w.show;
        punish = 6;
        break;
      }
      case 'great': {
        const w = why();
        say(me ? 'Geweldig: de enige goede zet in deze stelling.' : `Geweldig van ${who}: de enige goede zet in deze stelling.`, w.text,
          special?.secondSan && `De op één na beste zet (${special.secondSan}) gaf maar ${fmtEval(special.secondEval)}.`);
        show = w.show;
        break;
      }
      case 'tricky': {
        const w = why(1);
        const what = { sacrifice: 'een offer', fork: 'een dubbele aanval', mate: 'een matdreiging' }[special?.kind] || 'een dreiging';
        const ans = special?.answerSan ? ` (${special.answerSan})` : '';
        say(me
          ? `Lastig voor je tegenstander: ${what}, en alleen het juiste antwoord${ans} houdt het goed.`
          : `Lastig van ${who}: ${what}, en alleen het juiste antwoord${ans} houdt het goed voor jou.`, w.text, `Objectief was ${bestSan} iets sterker.`);
        show = w.show;
        break;
      }
      case 'best': case 'excellent': case 'good': {
        const w = why();
        const label = { best: 'De beste zet', excellent: 'Uitstekend', good: 'Goede zet' }[cls] + (me ? '' : ` van ${who}`);
        const tail = cls === 'best' || !bestSan ? '' : cls === 'excellent' ? `${bestSan} was net iets beter.` : `Nog sterker was ${bestSan}.`;
        say(`${label}.`, w.text || (quick ? '' : quietText(m, me)), loss >= 0.03 && concern(), tail);
        show = w.show;
        break;
      }
      case 'inaccuracy':
        say(me ? 'Niet de beste keuze.' : `Niet de beste keuze van ${who}.`, concern() || replyText(56) || whyNot(ideas), `${beter} ${bestSan}.`);
        break;
      case 'mistake':
        say(me ? 'Een fout.' : `Een fout van ${who}.`, concern(), replyText(me ? 45 : 0), `${beter} ${bestLineStr || bestSan}.`);
        break;
      case 'miss':
        say(missLead, replyText(56), `${beter} ${bestLineStr || bestSan}.`);
        break;
      case 'blunder':
        say(me ? `Blunder: je stelling gaat van ${fmtEval(evB)} naar ${fmtEval(evA)}.` : `Blunder van ${who}: de stelling gaat van ${fmtEval(evB)} naar ${fmtEval(evA)}.`, replyText(me ? 45 : 0), `${beter} ${bestLineStr || bestSan}.`);
        break;
    }
  } else {
    // Fout van de tegenstander: zeg ook wát jouw kans is (je beste antwoord)
    if (!me && ['blunder', 'mistake'].includes(cls) && !parts.some(p => p.includes('Kans voor jou'))) say(replyText(0));
    if (BAD.includes(cls) && bestSan && !parts.some(p => p.includes(bestSan))) parts.push(`${beter} ${bestSan}.`);
  }
  if (cls === 'miss' && !parts[0].startsWith(missLead)) parts.unshift(me ? 'Gemiste kans.' : `Gemiste kans van ${who}.`);
  const line = refut ? [m.uci, ...refut.pv.slice(0, Math.max(2, Math.min(punish ?? 4, 9)))] : [m.uci];
  return { text: parts.join(' '), tags, bestWhy, sacTake, key: ideas[0]?.w >= 70 ? ideas[0].key : null, show: { arrows: [], squares: [], line, ...show } };
}

const it = t => ({ n: 'het', q: 'haar' }[t] || 'hem');
// Stelling na de hele variant
function playOut(fen, pv) {
  const chess = new Chess(fen);
  for (const u of pv) try { chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; }
  return chess.fen();
}
// Een onnauwkeurige zet zonder duidelijk nadeel: wat hij wel doet, maar niet genoeg
function whyNot(ideas) {
  const [i] = pickIdeas(ideas, 1);
  return i ? `Deze zet ${i.clause}, maar er was iets sterkers.` : '';
}
// Een goede zet zonder herkenbaar plan
const quietText = (m, me) => (m.piece === 'k' ? '' : `Een rustige zet: ${me ? `je ${nm(m.piece)}` : de(m.piece)} staat goed op ${m.to} en er gaat niets verloren.`);
