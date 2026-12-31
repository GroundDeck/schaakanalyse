// "Wat doet deze zet?" Herkent de ideeën achter een zet uit de stelling zelf (penning, vork, centrum, pionnenketen,
// ontwikkelen, een dreiging tegenhouden …) en zegt erbij welke pijlen en velden dat op het bord laten zien.
// De teksten zijn stukjes zin die na "Deze zet …" passen. Werkt in Node en browser.
//
// Een idee = { key, w, clause, lesson?, basic?, arrows: [{ orig, dest }], squares: [[veld, soort]] }
//   w = hoe belangrijk (60+ is tactiek of een echte dreiging), lesson = de regel erachter,
//   basic = een algemene les, die hoeft maar één keer per partij; soort = 'target' (doel/gevaar) of 'own' (eigen stukken).
// voice = { me, neutral }: me = de zet is van "je"; neutral = niemand is "je" (live bord).
import { Chess } from '../vendor/chess.js';
import { PIECE_VALUE, PIECE_NAME, PIECE_PLURAL, material } from './game.js';
import { seeCapture, attackTargets, hanging, flipTurn } from './exchange.js';
import { allLineTactics } from './tactics.js';

const de = t => (t === 'n' ? 'het ' : 'de ') + PIECE_NAME[t];
const dat = t => (t === 'n' ? 'dat ' : 'die ') + PIECE_NAME[t];
const hem = t => (t === 'n' ? 'het' : 'hem');
const COLOR = { w: 'wit', b: 'zwart' };
const other = c => (c === 'w' ? 'b' : 'w');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const CENTER = ['d4', 'e4', 'd5', 'e5'];
const fileOf = sq => sq.charCodeAt(0) - 97;
const rankFor = (sq, c) => (c === 'w' ? +sq[1] : 9 - sq[1]); // rij gezien vanuit de speler (1 = eigen achterste rij)
const sqAt = (f, r) => (f >= 0 && f < 8 && r >= 1 && r <= 8 ? String.fromCharCode(97 + f) + r : null);
const HOME = { n: ['b', 'g'], b: ['c', 'f'] };
const isHome = (p, sq, c) => rankFor(sq, c) === 1 && !!HOME[p]?.includes(sq[0]);
export const joinNl = xs => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} en ${xs[xs.length - 1]}`);

function names({ me = true, neutral = false }, c) {
  return {
    mine: t => (me ? `je ${PIECE_NAME[t]}` : de(t)),
    theirs: t => (me ? de(t) : neutral ? `${de(t)} van ${COLOR[other(c)]}` : `je ${PIECE_NAME[t]}`),
    opp: me ? 'je tegenstander' : neutral ? COLOR[other(c)] : 'jij',
    my: me ? 'je' : 'de',
  };
}

const piecesOf = (chess, c) => chess.board().flat().filter(p => p && p.color === c);
// Velden die het stuk op `sq` bestrijkt en waar geen eigen stuk staat
function reach(chess, sq, c) {
  let n = 0;
  for (let f = 0; f < 8; f++) for (let r = 1; r <= 8; r++) {
    const s = sqAt(f, r);
    if (chess.get(s)?.color !== c && chess.attackers(s, c).includes(sq)) n++;
  }
  return n;
}
const undeveloped = (chess, c) => piecesOf(chess, c).filter(p => isHome(p.type, p.square, c)).length;

// Kan de kant aan zet direct mat geven? Geeft die zet terug. Onthouden per stelling: de stelling na een zet
// is ook de stelling vóór de volgende.
const mateMemo = new Map();
export function mateInOne(fen) {
  if (mateMemo.has(fen)) return mateMemo.get(fen);
  let found = null;
  try {
    const chess = new Chess(fen);
    for (const mv of chess.moves({ verbose: true })) if (mv.san.endsWith('#')) { found = mv; break; }
  } catch { /* ongeldige stelling */ }
  if (mateMemo.size > 400) mateMemo.clear();
  mateMemo.set(fen, found);
  return found;
}

function isPassed(chess, sq, c) {
  const f = fileOf(sq);
  return !piecesOf(chess, other(c)).some(p => p.type === 'p' && Math.abs(fileOf(p.square) - f) <= 1 && rankFor(p.square, c) > rankFor(sq, c));
}
// Kan een vijandelijke pion dit veld ooit aanvallen?
function pawnCanChase(chess, sq, c) {
  const f = fileOf(sq);
  return piecesOf(chess, other(c)).some(p => p.type === 'p' && Math.abs(fileOf(p.square) - f) === 1 && rankFor(p.square, c) > rankFor(sq, c));
}

/**
 * Alle ideeën van de zet `uci`, belangrijkste eerst.
 * opts: { me, neutral, prev (de zet ervoor), opening (false = eigen beginstelling: geen openingsregels) }
 */
export function moveIdeas(fen, uci, opts = {}) {
  let before, after, mv;
  try {
    before = new Chess(fen);
    after = new Chess(fen);
    mv = after.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch { return []; }
  const c = mv.color;
  const o = other(c);
  const { mine, theirs, opp, my } = names(opts, c);
  const prev = opts.prev || null;
  const fenAfter = after.fen();
  const to = mv.to;
  const type = mv.promotion || mv.piece;
  const moveNo = opts.opening === false ? 99 : parseInt(fen.split(' ')[5], 10) || 1;
  const mat = material(fen);
  const endgame = mat.wNP + mat.bNP <= 20;
  const ideas = [];
  const add = (key, w, clause, x = {}) => ideas.push({ key, w, clause, arrows: [], squares: [], ...x });
  if (after.isCheckmate()) { add('mate', 100, 'geeft schaakmat'); return ideas; }

  const check = after.inCheck();
  const capVal = mv.captured ? PIECE_VALUE[mv.captured] : 0;
  const lossTo = seeCapture(fenAfter, to) - capVal; // wat het gezette stuk netto kost als het geslagen wordt
  const safe = lossTo < 1;
  const inCheck = before.inCheck();

  // ---- slaan en promoveren ----
  if (mv.promotion) add('promote', 90, `promoveert de pion tot ${PIECE_NAME[mv.promotion]}`);
  if (mv.captured) {
    const recapturable = after.moves({ verbose: true }).some(x => x.to === to);
    const back = prev && prev.captured && prev.to === to;
    const sq = [[to, 'target']];
    if (back) add('recapture', 72, `slaat terug op ${to}`, { squares: sq });
    else if (!recapturable) add('win', 85, `slaat ${theirs(mv.captured)} gratis`, { squares: sq, lesson: `Niemand kan terugslaan op ${to}.` });
    else if (safe && seeCapture(fen, to) >= 2) add('win', 84, `slaat ${theirs(mv.captured)} en wint materiaal, ook na terugslaan`, { squares: sq });
    else if (safe && PIECE_VALUE[mv.piece] === capVal) {
      const lead = c === 'w' ? mat.w - mat.b : mat.b - mat.w;
      add('trade', 55, `ruilt ${mv.piece === mv.captured ? `een ${PIECE_NAME[mv.piece]}` : `${mine(mv.piece)}`} tegen ${mv.piece === mv.captured ? `een ${PIECE_NAME[mv.captured]}` : theirs(mv.captured)}`,
        { squares: sq, ...(lead >= 3 && mv.piece !== 'p' ? { lesson: 'Stukken ruilen is gunstig als je meer materiaal hebt: er blijft minder over om je te storen.', basic: true } : {}) });
    } else add('capture', 54, `slaat ${theirs(mv.captured)} op ${to}`, { squares: sq });
  }

  // ---- verdedigen ----
  if (inCheck) {
    if (mv.piece === 'k') add('escape', 66, `haalt ${mine('k')} uit het schaak`);
    else if (!mv.captured) add('block', 66, `houdt het schaak tegen met ${mine(mv.piece)} ertussen`, { squares: [[to, 'own']] });
    else add('capture-checker', 66, 'ruimt het stuk op dat schaak gaf');
  } else {
    const threat = mateInOne(flipTurn(fen));
    if (threat && !mateInOne(fenAfter)) {
      add('stops-mate', 88, `houdt mat tegen: ${opp} dreigde ${threat.san.replace('#', '')} met schaakmat`, { arrows: [{ orig: threat.from, dest: threat.to }], squares: [[threat.to, 'target']] });
    }
  }
  if (!check) {
    const hangB = hanging(fen, c);
    const hangA = hanging(fenAfter, c);
    const moved = hangB.find(h => h.square === mv.from);
    if (moved && !mv.captured && !hangA.find(h => h.square === to)) add('save', 74, `brengt ${mine(moved.type)} in veiligheid, want ${moved.type === 'n' ? 'dat' : 'die'} kon op ${mv.from} geslagen worden`);
    const kept = hangB.filter(h => h.square !== mv.from && !hangA.find(a => a.square === h.square) && after.get(h.square)?.color === c);
    if (kept.length) {
      const k = kept[0];
      const direct = after.attackers(k.square, c).includes(to);
      // sloeg de zet de aanvaller zelf, dan is dat het verhaal
      const removed = mv.captured && before.attackers(k.square, o).includes(to);
      add('protect', removed ? 40 : k.type === 'p' ? 58 : 73, `${direct ? 'dekt' : 'beschermt'} ${mine(k.type)} op ${k.square}, ${k.type === 'n' ? 'dat' : 'die'} anders geslagen kon worden`, { arrows: direct ? [{ orig: to, dest: k.square }] : [], squares: [[k.square, 'own']] });
    }
  }

  // ---- tactiek en dreigingen (alleen als het gezette stuk zelf niet zomaar verloren gaat) ----
  if (safe) {
    const targets = attackTargets(after, to, type, o);
    const old = new Set(allLineTactics(before, c).map(a => a.orig + a.dest));
    const lines = allLineTactics(after, c).filter(a => !old.has(a.orig + a.dest));
    const king = piecesOf(after, o).find(p => p.type === 'k').square;
    const checkers = check ? after.attackers(king, c) : [];
    let shown = new Set();
    if (targets.length >= 2) {
      const [a, b] = [...targets].sort((x, y) => (y.type === 'k') - (x.type === 'k') || PIECE_VALUE[y.type] - PIECE_VALUE[x.type]);
      add('fork', 86, a.type === 'k' ? `geeft schaak en valt tegelijk ${theirs(b.type)} op ${b.square} aan` : `valt ${a.type === b.type ? `${theirs(a.type).startsWith('je ') ? 'je twee' : 'beide'} ${PIECE_PLURAL[a.type]}` : `${theirs(a.type)} en ${theirs(b.type)}`} tegelijk aan`, {
        arrows: [a, b].map(t => ({ orig: to, dest: t.square })), squares: [a, b].map(t => [t.square, 'target']),
        lesson: `Dat is een vork: ${opp} ${opp === 'jij' ? 'kunt' : 'kan'} maar één van de twee redden.`, basic: true,
      });
      shown = new Set([a.square, b.square]);
    }
    if (checkers.some(s => s !== to)) {
      add('discovered', 83, 'geeft aftrekschaak: door deze zet komt de lijn naar de koning open', { arrows: checkers.map(s => ({ orig: s, dest: king })), squares: [[king, 'target']] });
      shown.add(king);
    }
    for (const l of lines) {
      const front = after.get(l.front);
      const back = after.get(l.dest);
      const by = after.get(l.orig);
      if (seeCapture(fenAfter, l.orig) >= 1 && l.orig !== to) continue;
      const canTakeBack = after.attackers(l.orig, o).includes(l.front);
      const arrows = [{ orig: l.orig, dest: l.dest, heads: [l.front] }];
      const squares = [[l.front, 'target']];
      if (l.kind === 'pin' && back.type === 'k') {
        add('pin', 80, `pent ${theirs(front.type)} op ${l.front} vast aan de koning`, { arrows, squares, lesson: front.type === 'n' ? 'Dat paard kan nu niet weg, want dan staat de koning schaak.' : `${cap(dat(front.type))} mag niet van die lijn af, want dan staat de koning schaak.` });
      } else if (l.kind === 'pin' && !canTakeBack && PIECE_VALUE[back.type] > PIECE_VALUE[by.type]) {
        add('pin', 70, `pent ${theirs(front.type)} op ${l.front} aan ${de(back.type)} erachter`, { arrows, squares, lesson: `Gaat ${dat(front.type)} weg, dan kan ${de(back.type)} geslagen worden.` });
      } else if (l.kind === 'skewer' && !canTakeBack) {
        add('skewer', 82, `valt ${theirs(front.type)} aan met ${de(back.type)} erachter`, { arrows, squares: [...squares, [l.dest, 'target']], lesson: `Gaat ${dat(front.type)} opzij, dan kan ${de(back.type)} geslagen worden. Dat heet een spies.` });
      } else continue;
      shown.add(l.front);
      break;
    }
    if (check && !ideas.some(i => i.key === 'discovered') && !(shown.has(king))) add('check', 56, 'geeft schaak', { arrows: checkers.map(s => ({ orig: s, dest: king })) });
    if (!check) {
      const mate = mateInOne(flipTurn(fenAfter));
      if (mate && !mateInOne(fen)) add('mate-threat', 87, `dreigt mat met ${mate.san.replace('#', '')}`, { arrows: [{ orig: mate.from, dest: mate.to }], squares: [[mate.to, 'target']] });
      const was = new Set(hanging(fen, o).map(h => h.square));
      const fresh = hanging(fenAfter, o).filter(h => !was.has(h.square) && !shown.has(h.square));
      if (fresh.length) {
        const t = fresh[0];
        const by = after.attackers(t.square, c);
        const from = by.includes(to) ? to : by[0];
        add('attack', t.type === 'p' ? 53 : 71, `valt ${theirs(t.type)} op ${t.square} aan`, {
          arrows: [{ orig: from, dest: t.square }], squares: [[t.square, 'target']],
          ...(mv.piece === 'p' && from === to && t.type !== 'p' ? { lesson: `Een pion is minder waard, dus ${dat(t.type)} moet weg.` } : {}),
        });
      }
    }
  }

  // ---- algemene ideeën ----
  if (mv.san.startsWith('O-O')) {
    add('castle', 68, `brengt ${mine('k')} in veiligheid en ${mine('r')} in het spel`, { lesson: 'Rokeren voordat het centrum opengaat is bijna altijd verstandig.', basic: true });
  }
  if ((mv.piece === 'n' || mv.piece === 'b') && isHome(mv.piece, mv.from, c) && moveNo <= 20) {
    add('develop', 50, `ontwikkelt ${mine(mv.piece)}`, { lesson: 'Breng in de opening eerst al je paarden en lopers in het spel.', basic: true });
  }
  if (moveNo <= 15 && safe && (mv.piece === 'n' || mv.piece === 'p' || mv.piece === 'b')) {
    const hits = CENTER.filter(s => after.attackers(s, c).includes(to) && !before.attackers(s, c).includes(mv.from));
    if (mv.piece === 'p' && CENTER.includes(to)) {
      add('center', 52, 'neemt ruimte in het centrum', { arrows: hits.map(s => ({ orig: to, dest: s })), squares: hits.map(s => [s, 'target']), lesson: 'Pionnen in het midden geven je stukken ruimte en houden de andere stukken op afstand.', basic: true });
    } else if (hits.length && !(mv.piece === 'p' && !['c', 'f'].includes(to[0]))) {
      const foe = hits.find(s => after.get(s)?.color === o);
      if (mv.piece === 'p' && foe) add('challenge', 51, `valt het centrum aan: de pion drukt op ${foe}`, { arrows: [{ orig: to, dest: foe }], squares: [[foe, 'target']] });
      else if (mv.piece !== 'p') add('control', 46, `houdt ${hits.length > 1 ? 'de centrumvelden' : 'centrumveld'} ${joinNl(hits)} in de gaten`, { arrows: hits.map(s => ({ orig: to, dest: s })), squares: hits.map(s => [s, 'target']) });
    }
  }
  if (mv.piece === 'b' && moveNo <= 15) {
    const weak = c === 'w' ? 'f7' : 'f2';
    if (after.attackers(weak, c).includes(to) && after.get(weak)?.type === 'p' && after.attackers(weak, o).length === 1 && after.get(after.attackers(weak, o)[0]).type === 'k') {
      add('weak-f', 49, `richt zich op ${weak}`, { arrows: [{ orig: to, dest: weak }], squares: [[weak, 'target']], lesson: `Dat is een zwak punt: alleen de koning dekt ${weak}.` });
    }
    if (['b2', 'g2', 'b7', 'g7'].includes(to) && rankFor(to, c) === 2) add('fianchetto', 48, `brengt ${mine('b')} naar de lange diagonaal`);
  }
  if (mv.piece === 'p') {
    const pawns = piecesOf(after, c).filter(p => p.type === 'p').map(p => p.square);
    const dir = c === 'w' ? 1 : -1;
    const step = (s, df, dr) => sqAt(fileOf(s) + df, +s[1] + dr);
    const ahead = [-1, 1].map(d => step(to, d, dir)).filter(s => pawns.includes(s));
    const behind = [-1, 1].map(d => step(to, d, -dir)).filter(s => pawns.includes(s));
    if (!mv.captured && ahead.length) {
      add('chain', 47, `dekt ${mine('p')} op ${ahead[0]}${behind.length ? ' in een pionnenketen' : ''}`, { squares: [ahead[0], to, ...(behind.length ? [behind[0]] : [])].map(s => [s, 'own']), lesson: 'Pionnen die elkaar dekken zijn moeilijk te slaan.', basic: true });
    }
    if (isPassed(after, to, c) && rankFor(to, c) >= 4 && !mv.promotion) {
      const left = 8 - rankFor(to, c);
      add('passed', endgame ? 62 : 44, mv.captured ? `krijgt een vrijpion op ${to}` : `duwt de vrijpion door: nog ${left} ${left === 1 ? 'veld' : 'velden'} tot promotie`, { squares: [[to, 'own']], lesson: 'Een vrijpion kan door geen enkele pion meer worden tegengehouden.', basic: true });
    }
    const freed = piecesOf(before, c).filter(p => (p.type === 'b' || p.type === 'q') && reach(after, p.square, c) - reach(before, p.square, c) >= 3);
    if (freed.length && moveNo <= 15) add('open', 45, `opent de weg voor ${joinNl(freed.map(p => mine(p.type)))}`, { arrows: [] });
    // gerokeerde koning een vluchtveld geven / een veld afpakken voor een stuk
    const king = piecesOf(after, c).find(p => p.type === 'k').square;
    const castled = rankFor(king, c) === 1 && ['g', 'h', 'b', 'c'].includes(king[0]);
    if (castled && rankFor(mv.from, c) === 2 && Math.abs(fileOf(mv.from) - fileOf(king)) <= 1) {
      const homeRow = [-1, 0, 1].map(d => sqAt(fileOf(king) + d, c === 'w' ? 2 : 7)).filter(Boolean);
      if (homeRow.every(s => before.get(s)?.color === c)) add('luft', 43, `geeft ${mine('k')} een vluchtveld`, { squares: [[mv.from, 'own']], lesson: 'Zo kun je niet meer mat gezet worden op de achterste rij.', basic: true });
    }
    if (['a', 'h'].includes(to[0]) && rankFor(to, c) === 3) {
      const g = sqAt(to[0] === 'h' ? 6 : 1, c === 'w' ? 4 : 5);
      const guest = before.attackers(g, o).map(s => before.get(s)).find(p => p.type === 'b' || p.type === 'n');
      if (!before.get(g) && guest) add('deny', 48, `houdt ${theirs(guest.type)} weg van ${g}`, { arrows: [{ orig: to, dest: g }], squares: [[g, 'target']] });
    }
  }
  if (mv.piece === 'r' || mv.san.startsWith('O-O')) {
    const rook = mv.piece === 'r' ? to : sqAt(mv.san.startsWith('O-O-O') ? 3 : 5, +to[1]);
    const pawns = after.board().flat().filter(p => p && p.type === 'p' && p.square[0] === rook[0]);
    if (mv.piece === 'r' && rankFor(to, c) === 7) add('seventh', 53, `dringt met ${mine('r')} door tot de zevende rij`, { lesson: 'Daar valt een toren pionnen aan en sluit hij de koning op.', basic: true });
    else if (!pawns.some(p => p.color === c) && !(mv.piece === 'r' && mv.from[0] === to[0])) {
      add('file', mv.piece === 'r' ? 50 : 42, `brengt ${mine('r')} naar de ${pawns.length ? 'halfopen' : 'open'} ${rook[0]}-lijn`, { lesson: 'Torens zijn het sterkst op lijnen zonder eigen pionnen.', basic: true, arrows: [{ orig: rook, dest: sqAt(fileOf(rook), c === 'w' ? 7 : 2) }].filter(a => a.orig !== a.dest) });
    }
  }
  if (mv.piece === 'n' && safe && rankFor(to, c) >= 4 && rankFor(to, c) <= 6 && 'cdef'.includes(to[0]) && !pawnCanChase(after, to, c)
    && after.attackers(to, c).some(s => after.get(s).type === 'p')) {
    add('outpost', 59, `brengt ${mine('n')} naar een steunpunt`, { squares: [[to, 'own']], lesson: `Een pion dekt het paard op ${to} en geen enkele pion kan het nog wegjagen.` });
  }
  if (mv.piece === 'k' && endgame && !inCheck) {
    const dist = s => Math.max(Math.abs(fileOf(s) - 3.5), Math.abs(+s[1] - 4.5));
    if (dist(to) < dist(mv.from)) add('king-active', 52, `brengt ${mine('k')} dichter bij het midden`, { lesson: 'In het eindspel is de koning een sterk stuk dat mee moet doen.', basic: true });
  }
  if (safe && ['b', 'r', 'q', 'n'].includes(mv.piece) && !ideas.some(i => i.key === 'develop' || i.w >= 60)) {
    const a = reach(before, mv.from, c);
    const b = reach(after, to, c);
    if (b - a >= 3) add('active', 41, `maakt ${mine(mv.piece)} actiever: ${hem(mv.piece) === 'het' ? 'het' : mv.piece === 'q' ? 'ze' : 'hij'} bestrijkt nu ${b} velden in plaats van ${a}`);
  }
  return ideas.sort((x, y) => y.w - x.w);
}

// Ideeën die hetzelfde zeggen niet naast elkaar zetten
const SAME = [['save', 'escape'], ['win', 'recapture', 'capture-checker'], ['center', 'challenge', 'control'], ['weak-f', 'control'], ['luft', 'deny'], ['protect', 'chain'], ['fork', 'attack'], ['castle', 'file'], ['active', 'file'], ['fianchetto', 'control']];
export function pickIdeas(ideas, max = 2) {
  const out = [];
  for (const i of ideas) {
    if (out.length >= max) break;
    if (out.some(p => SAME.some(g => g.includes(p.key) && g.includes(i.key)))) continue;
    // naast echte tactiek leidt "maakt je loper actiever" alleen maar af
    if (out.length && out[0].w >= 70 && i.w < 50) continue;
    out.push(i);
  }
  return out;
}

// "Deze zet ontwikkelt je paard en houdt de centrumvelden d4 en e5 in de gaten. <les>"
export function ideaSentence(picked, { lead = 'Deze zet', seen = null, lessons = true } = {}) {
  if (!picked.length) return '';
  // een zinsdeel met een komma of "en" erin achteraan: dan blijft de zin leesbaar
  const long = i => / en |, |: /.test(i.clause);
  const list = [...picked].sort((a, b) => long(a) - long(b));
  const lesson = lessons && picked.find(i => i.lesson && !(i.basic && seen?.has(i.key)));
  if (lesson) seen?.add(lesson.key);
  const after = (...is) => (lesson && is.includes(lesson) ? ` ${lesson.lesson}` : '');
  if (list.length === 2 && long(list[0])) {
    const [a, b] = picked; // twee zinnen: het belangrijkste eerst, met de les er direct achter
    return `${lead} ${a.clause}.${after(a)} Ook ${flip(b.clause)}.${after(b)}`;
  }
  return `${lead} ${list.map(i => i.clause).join(' en ')}.${after(...list)}`;
}
// "valt de loper aan" -> "valt de zet de loper aan" (na "Ook")
const flip = clause => clause.replace(/^(\S+)/, '$1 de zet');

// ---- wat is er mis met een zet die geen materiaal kost? ----
// Geeft { text, squares } of null: een openingsregel die de zet breekt.
export function moveConcern(fen, uci, opts = {}) {
  let before, after, mv;
  try {
    before = new Chess(fen);
    after = new Chess(fen);
    mv = after.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch { return null; }
  const c = mv.color;
  const { mine, my } = names(opts, c);
  const moveNo = opts.opening === false ? 99 : parseInt(fen.split(' ')[5], 10) || 1;
  const home = undeveloped(after, c);
  const homeSquares = () => piecesOf(after, c).filter(p => isHome(p.type, p.square, c)).map(p => [p.square, 'own']);
  if (before.inCheck()) return null;
  const mat = material(fen);
  if (mv.piece === 'k' && !mv.san.startsWith('O-O') && mat.queens && new RegExp(c === 'w' ? '[KQ]' : '[kq]').test(fen.split(' ')[2])) {
    return { text: `${cap(mine('k'))} heeft nu bewogen en mag dus niet meer rokeren.`, squares: [[mv.to, 'target']] };
  }
  if (mv.captured) return null;
  if (mv.piece === 'n' && 'ah'.includes(mv.to[0])) {
    const n = [...Array(64)].filter((_, i) => { const s = sqAt(i % 8, (i >> 3) + 1); return after.attackers(s, c).includes(mv.to); }).length;
    return { text: `Een paard aan de rand doet weinig: op ${mv.to} bestrijkt het maar ${n} velden, in het midden zijn dat er 8.`, squares: [[mv.to, 'target']] };
  }
  if (moveNo <= 7 && mv.piece === 'q') return { text: `${cap(mine('q'))} komt vroeg naar buiten. Ze kan worden aangevallen, en elke keer dat ze weg moet kost dat tijd.`, squares: [[mv.to, 'target']] };
  if (moveNo <= 12 && (mv.piece === 'n' || mv.piece === 'b') && !isHome(mv.piece, mv.from, c) && home >= 2 && !hanging(fen, c).some(h => h.square === mv.from)) {
    return { text: `Dit stuk was al in het spel, terwijl er nog ${home} paarden of lopers op hun beginveld staan.`, squares: homeSquares() };
  }
  if (mv.piece === 'p') {
    const shut = piecesOf(before, c).find(p => p.type === 'b' && reach(before, p.square, c) >= 2 && after.get(p.square)?.type === 'b' && reach(after, p.square, c) === 0);
    if (shut) return { text: `Deze pion sluit ${mine('b')} op ${shut.square} op.`, squares: [[shut.square, 'target']] };
    const king = piecesOf(after, c).find(p => p.type === 'k').square;
    if (mat.queens && rankFor(king, c) === 1 && rankFor(mv.from, c) === 2 && Math.abs(fileOf(king) - fileOf(mv.from)) <= 1 && 'fgabch'.includes(mv.from[0]) && !(mv.from[0] === 'c' && king[0] === 'd')) {
      return { text: `Dit verzwakt de pionnen voor ${my} koning, en die beschermen hem juist.`, squares: [[king, 'target'], [mv.to, 'own']] };
    }
    if (moveNo <= 12 && home >= 3 && 'ah'.includes(mv.from[0])) return { text: `Een pionzet aan de rand, terwijl er nog ${home} paarden of lopers op hun beginveld staan.`, squares: homeSquares() };
  }
  return null;
}
