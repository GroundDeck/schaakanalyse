// "Waarom is deze zet goed?" - eenvoudige, regelgebaseerde uitleg per kandidaatzet (Nederlands, voor beginners).
// Werkt in Node en browser. Invoer: stelling (FEN), zet (UCI) en optioneel de engine-variant (pv) + score.
import { Chess } from '../vendor/chess.js';
import { PIECE_VALUE, PIECE_NAME, PIECE_PLURAL, material, pvToSan, formatLine } from './game.js';
import { seeCapture, flipTurn, hanging } from './exchange.js';
import { moveIdeas } from './move-ideas.js';
import { winPct, lineEval, CLS } from './review.js';

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
// ideeën die hieronder al met eigen regels zijn beschreven
const SAID = ['win', 'trade', 'capture', 'recapture', 'promote', 'castle', 'save', 'protect', 'fork', 'check', 'attack', 'capture-checker'];
const nm = t => PIECE_NAME[t];
const de = t => (t === 'n' ? 'het ' : 'de ') + nm(t);

function matDiff(fen, color) {
  const m = material(fen);
  return color === 'w' ? m.w - m.b : m.b - m.w;
}

function settleGain(fen, pv, color) {
  const chess = new Chess(fen);
  const start = matDiff(fen, color);
  let k = 0;
  for (; k < Math.min(pv.length, 8); k++) {
    try { chess.move({ from: pv[k].slice(0, 2), to: pv[k].slice(2, 4), promotion: pv[k][4] }); } catch { break; }
    if (k % 2 === 1) {
      const nx = pv[k + 1];
      if (!nx) break;
      const t = new Chess(chess.fen());
      let mv; try { mv = t.move({ from: nx.slice(0, 2), to: nx.slice(2, 4), promotion: nx[4] }); } catch { break; }
      if (!mv.captured && !mv.promotion) break;
    }
  }
  return matDiff(chess.fen(), color) - start;
}

/**
 * opening: false = een zelf opgezette stelling: zetnummer 1 is dan niet het begin van de partij.
 * Geeft { san, reasons: [string], main: string } terug.
 * opts: { pv, mate, cp } (engine-variant vanuit wit gezien)
 */
export function explainCandidate(fen, uci, opts = {}) {
  // opts.you === false: de zet is van de tegenstander -> "het paard" i.p.v. "je paard"
  const you = opts.you !== false;
  const je = t => (you ? 'je ' : (t === 'n' ? 'het ' : 'de ')) + nm(t);
  const jeT = you ? 'je tegenstander' : 'de tegenstander';
  const verlies = you ? 'verlies je materiaal' : 'gaat er materiaal verloren';
  const chess = new Chess(fen);
  const me = chess.turn();
  const opp = me === 'w' ? 'b' : 'w';
  let mv;
  try { mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return { san: uci, reasons: [], main: '' }; }
  const after = chess.fen();
  const reasons = [];

  // Mat
  if (chess.isCheckmate()) return { san: mv.san, reasons: ['Geeft schaakmat!'], main: 'Geeft schaakmat!' };
  const mateFor = opts.mate !== undefined && opts.mate !== null ? (opts.mate > 0 ? 'w' : 'b') : null;
  if (mateFor === me) reasons.push(`Leidt tot een gedwongen mat in ${Math.abs(opts.mate)}.`);
  if (chess.isStalemate()) reasons.push('Pas op: dit is pat (remise)!');

  // Slaan
  if (mv.captured) {
    const see = seeCapture(fen, mv.to);
    const v = PIECE_VALUE[mv.captured];
    const recapturable = new Chess(after).moves({ verbose: true }).some(x => x.to === mv.to && x.captured);
    if (!recapturable) reasons.push(`Slaat ${de(mv.captured)} gratis.`);
    else if (see >= 2) reasons.push(`Slaat ${de(mv.captured)} en wint materiaal, ook als ${jeT} terugslaat.`);
    else if (PIECE_VALUE[mv.piece] === v) reasons.push(`Ruilt ${je(mv.piece)} tegen ${de(mv.captured)}.`);
    else reasons.push(`Slaat ${de(mv.captured)}.`);
  }
  if (mv.promotion) reasons.push(`Promoveert tot ${nm(mv.promotion)}!`);
  if (mv.san.includes('O-O')) reasons.push(you ? 'Rokeert: je koning staat veilig en je toren komt in het spel.' : 'Rokeert: de koning staat veilig en de toren komt in het spel.');

  // In veiligheid brengen / dekken
  const hangBefore = hanging(fen, me);
  const hangAfter = hanging(after, me);
  const savedMoved = hangBefore.find(h => h.square === mv.from);
  if (savedMoved && !hangAfter.find(h => h.square === mv.to)) reasons.push(`Brengt ${je(savedMoved.type)} in veiligheid (die werd aangevallen).`);
  else {
    const covered = hangBefore.filter(h => h.square !== mv.from && !hangAfter.find(a => a.square === h.square));
    if (covered.length) reasons.push(`Dekt ${je(covered[0].type)} op ${covered[0].square}, die anders verloren ging.`);
  }
  // Zet die zelf iets laat hangen
  const capturedValue = mv.captured ? PIECE_VALUE[mv.captured] : 0;
  const newHang = hangAfter.filter(h => (h.square === mv.to ? h.gain - capturedValue >= 2 : !hangBefore.find(b => b.square === h.square) && h.gain >= 2));
  if (newHang.length && !reasons.some(r => r.startsWith('Leidt tot'))) {
    const h = newHang[0];
    reasons.push(`Let op: ${je(h.type)} op ${h.square} staat daarna niet goed gedekt.`);
  }

  // Aanvallen / vork / schaak
  const targets = [];
  const chk = new Chess(flipTurn(after));
  for (const row of chk.board()) for (const p of row) {
    if (!p || p.color !== opp || p.type === 'p') continue;
    if (chk.attackers(p.square, me).includes(mv.to)) targets.push(p);
  }
  const check = new Chess(after).inCheck();
  const theirHang = check ? [] : hanging(after, opp).filter(h => h.square !== mv.to);
  const valuable = targets.filter(t => t.type !== 'k' && (PIECE_VALUE[t.type] > PIECE_VALUE[mv.piece] || theirHang.find(h => h.square === t.square)));
  if (check && valuable.length) reasons.push(`Schaak én aanval op ${de(valuable[0].type)}: een vork!`);
  else if (valuable.length >= 2) reasons.push(`Vork: valt ${valuable[0].type === valuable[1].type ? `beide ${PIECE_PLURAL[valuable[0].type]}` : `${de(valuable[0].type)} en ${de(valuable[1].type)}`} tegelijk aan.`);
  else if (check) reasons.push('Geeft schaak.');
  else if (valuable.length) reasons.push(`Valt ${de(valuable[0].type)} op ${valuable[0].square} aan.`);
  else if (theirHang.length && !mv.captured) reasons.push(`Dreigt ${de(theirHang[0].type)} op ${theirHang[0].square} te winnen.`);

  // Materiaal winnen via de engine-variant
  if (opts.pv?.length && !reasons.some(r => r.startsWith('Slaat') || r.startsWith('Wint'))) {
    const g = settleGain(fen, opts.pv, me);
    if (g >= 2) reasons.push(`Wint materiaal in de variant: ${formatLine(fen, pvToSan(fen, opts.pv, 6))}.`);
  }

  // Weerlegging in de variant: materiaal kwijt of mat tegen
  if (mateFor === opp) {
    reasons.unshift(`Pas op: hierna kan ${jeT} mat geven in ${Math.abs(opts.mate)}.`);
  } else if (opts.pv?.length >= 2 && mateFor !== me) { // bij een gedwongen mat is weggegeven materiaal juist de bedoeling
    const g = settleGain(fen, opts.pv, me);
    if (g <= -2) {
      const line = formatLine(fen, pvToSan(fen, opts.pv, 6));
      for (let k = reasons.length - 1; k >= 0; k--) if (/^(Slaat|Wint|Dreigt)/.test(reasons[k])) reasons.splice(k, 1);
      reasons.unshift(mv.captured
        ? `Slaat ${de(mv.captured)}, maar dat is een valstrik: na ${line} ${verlies}.`
        : `Pas op: na ${line} ${verlies}.`);
    }
  }

  // Verder: de ideeën uit de stelling (ontwikkelen, centrum, penning, pionnenketen …), voor zover nog niet gezegd
  const warned = reasons.some(r => /^(Pas op|Let op)/.test(r));
  if (!warned && reasons.length < 2) {
    const ideas = moveIdeas(fen, uci, { me: you, opening: opts.opening });
    const extra = ideas.find(i => (reasons.length ? !SAID.includes(i.key) : i.key !== 'mate'));
    if (extra) reasons.push(`${cap(extra.clause)}.`);
  }
  if (!reasons.length) {
    if (mv.piece === 'k') reasons.push(`Verplaatst ${je('k')} naar ${mv.to}.`);
    else reasons.push(`Rustige zet: ${je(mv.piece)} gaat naar ${mv.to}, zonder directe dreiging.`);
  }
  return { san: mv.san, reasons, main: reasons[0] };
}

// Classificeer een alternatief t.o.v. de beste variant (zelfde zoekopdracht = eerlijk vergelijken)
export function candidateClass(bestLine, line, color) {
  const pov = wp => (color === 'w' ? wp : 100 - wp);
  const loss = Math.max(0, pov(winPct(lineEval(bestLine))) - pov(winPct(lineEval(line)))) / 100;
  if (line.uci === bestLine.uci) return { cls: 'best', loss: 0 };
  if (loss < 0.02) return { cls: 'excellent', loss };
  if (loss < 0.05) return { cls: 'good', loss };
  if (loss < 0.10) return { cls: 'inaccuracy', loss };
  if (loss < 0.20) return { cls: 'mistake', loss };
  return { cls: 'blunder', loss };
}

export { CLS };
