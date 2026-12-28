// Vergelijkende uitleg: waarom werkt een offer, en waarom was een andere zet nét iets beter?
// Werkt in Node en browser. Teksten in de vorm van review.js: voice = { me, neutral, opening }, who = naam van de speler.
import { Chess } from '../vendor/chess.js';
import { PIECE_VALUE, PIECE_NAME, pvToSan, formatLine } from './game.js';
import { seeCapture, hanging, matDiff, settle } from './exchange.js';
import { moveIdeas, pickIdeas, ideaSentence, joinNl } from './move-ideas.js';

const de = t => (t === 'n' ? 'het ' : 'de ') + PIECE_NAME[t];
const COLOR = { w: 'wit', b: 'zwart' };
const other = c => (c === 'w' ? 'b' : 'w');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const uciOf = mv => mv.from + mv.to + (mv.promotion || '');
const tryMove = (chess, uci) => { try { return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return null; } };
const mateIn = (l, c) => (l?.mate != null && l.mate !== 0 && (c === 'w') === (l.mate > 0) ? Math.abs(l.mate) : null);

// Kan `chess` (aan zet) in hoogstens n zetten mat geven met alleen maar schaakjes? Geeft de zetten (SAN) of null.
function matingChecks(chess, n) {
  for (const mv of chess.moves({ verbose: true }).filter(x => /[+#]$/.test(x.san))) {
    chess.move(mv);
    let line = chess.isCheckmate() ? [mv.san] : null;
    if (!line && n > 1) {
      let longest = [];
      for (const r of chess.moves({ verbose: true })) {
        chess.move(r);
        const rest = matingChecks(chess, n - 1);
        chess.undo();
        if (!rest) { longest = null; break; }
        if (rest.length + 1 > longest.length) longest = [r.san, ...rest];
      }
      if (longest?.length) line = [mv.san, ...longest];
    }
    chess.undo();
    if (line) return line;
  }
  return null;
}

// Materiaal voor c op het laatste rustige moment van de variant (niet midden in een ruil)
export function balanceAfter(fen, pv, c) {
  const chess = new Chess(fen);
  const moves = [];
  for (const u of pv) { const mv = tryMove(chess, u); if (!mv) break; moves.push(mv); }
  for (let k = moves.length - 1; k >= 1; k--) if (!moves[k].captured && !moves[k].promotion) return { value: matDiff(moves[k].after, c), moves: moves.slice(0, k + 1) };
  return { value: matDiff(settle(fen, pv).fen, c), moves };
}

// Welke stukken geeft de zet weg? Het gezette stuk zelf en/of een stuk dat nu ineens geslagen kan worden; duurste eerst.
function giftsOf(m, c) {
  const out = [];
  const paid = m.captured ? PIECE_VALUE[m.captured] : 0;
  if (m.piece !== 'p' && m.piece !== 'k' && seeCapture(m.fenAfter, m.to) - paid >= 1) out.push({ type: m.promotion || m.piece, square: m.to });
  if (!new Chess(m.fenAfter).inCheck()) {
    const was = new Map(hanging(m.fenBefore, c).map(x => [x.square, x.gain]));
    const fresh = hanging(m.fenAfter, c).filter(x => x.type !== 'p' && x.square !== m.to && x.gain > (was.get(x.square) || 0) + 1);
    if (fresh.length) out.push({ type: fresh[0].type, square: fresh[0].square });
  }
  return out.sort((a, b) => PIECE_VALUE[b.type] - PIECE_VALUE[a.type]);
}

// Wat krijgt de aanvaller terug voor het materiaal? (als hij het niet terugwint)
function compensation(fenBefore, moves, c, { me, who }) {
  const o = other(c);
  const kingOf = fen => new Chess(fen).findPiece({ type: 'k', color: o })[0];
  const last = moves.at(-1)?.after || fenBefore;
  const checks = moves.filter(mv => mv.color === c && /[+#]/.test(mv.san)).length;
  const king = kingOf(last);
  const advanced = o === 'w' ? +king[1] : 9 - king[1];
  const theirKing = me ? 'de koning van je tegenstander' : `de koning van ${COLOR[o]}`;
  if (advanced >= 3) return `${theirKing} is naar ${king} gejaagd en staat daar onveilig`;
  if (checks >= 1 && king !== kingOf(fenBefore)) return `${theirKing} kan niet meer rustig achter zijn pionnen schuilen`;
  const home = side => new Chess(last).board().flat().filter(p => p && p.color === side && ((p.type === 'n' && 'bg'.includes(p.square[0])) || (p.type === 'b' && 'cf'.includes(p.square[0]))) && p.square[1] === (side === 'w' ? '1' : '8')).length;
  if (home(o) - home(c) >= 2) return `${me ? 'jij hebt' : `${who} heeft`} veel meer stukken in het spel`;
  return `${me ? 'je stukken staan' : `de stukken van ${who} staan`} zo actief dat ze dat goedmaken`;
}

/**
 * Waarom werkt dit offer? Geeft { gifts, text, take } terug; take = hoe het gaat als er geslagen wordt (UCI, vanaf de stelling na de zet), of null.
 * replies = de engine-lijnen na de zet.
 */
export function explainSacrifice(m, c, replies, { me = true, neutral = false, who = '' } = {}) {
  const o = other(c);
  const gifts = giftsOf(m, c);
  const parts = [];
  let accepted = null;
  const takes = how => (me ? `Slaat je tegenstander met ${how}, dan` : neutral ? `Slaat ${COLOR[o]} met ${how}, dan` : `Sla jij met ${how}, dan`);
  let said = false; // het materiaalverhaal hoeft maar één keer
  for (const g of gifts.slice(0, 2)) {
    const known = replies.find(l => l.uci.slice(2, 4) === g.square);
    const pos = new Chess(m.fenAfter);
    // staat slaan niet bij de beste antwoorden, dan het goedkoopste stuk dat kan slaan
    const take = known ? tryMove(pos, known.uci) : (() => {
      const all = pos.moves({ verbose: true }).filter(x => x.to === g.square && x.captured).sort((a, b) => PIECE_VALUE[a.piece] - PIECE_VALUE[b.piece]);
      return all.length ? pos.move(all[0]) : null;
    })();
    if (!take) continue;
    const afterTake = pos.fen();
    const engineMate = mateIn(known, c);
    const forced = engineMate && engineMate > 3 ? null : matingChecks(pos, engineMate || 2);
    const mateLine = forced || (engineMate ? pvToSan(afterTake, known.pv.slice(1), Math.min(7, engineMate * 2 - 1)) : null);
    if (mateLine?.length) {
      const n = engineMate || Math.ceil(forced.length / 2);
      const complete = mateLine.at(-1).endsWith('#');
      parts.push(`${takes(take.san)} is het mat in ${n}: ${formatLine(afterTake, mateLine)}${complete ? '' : ' …'}.`);
      if (!accepted) {
        const mating = new Chess(afterTake);
        accepted = [uciOf(take), ...mateLine.map(san => uciOf(mating.move(san)))];
      }
      continue;
    }
    if (!known && !said && !pos.isGameOver()) {
      // niet doorgerekend, want er zijn betere antwoorden: laat een schaakje zien dat dan klaarligt
      const shots = pos.moves({ verbose: true }).filter(x => x.san.endsWith('+') && seeCapture(x.after, x.to) <= (x.captured ? PIECE_VALUE[x.captured] - 1 : 0))
        .map(x => ({ san: x.san, idea: pickIdeas(moveIdeas(afterTake, uciOf(x), { me, neutral, prev: take }), 1)[0] })).filter(x => x.idea?.w >= 53).sort((a, b) => b.idea.w - a.idea.w);
      if (shots.length) {
        said = true;
        parts.push(`${takes(take.san)} ${me ? 'heb je' : `heeft ${who}`} bijvoorbeeld ${shots[0].san}: die zet ${shots[0].idea.clause}${/schaak/.test(shots[0].idea.clause) ? '' : ' met schaak'}.`);
      }
    }
    if (!known || !known.pv[1] || said) continue;
    said = true;
    accepted ||= known.pv;
    const next = tryMove(pos, known.pv[1]);
    if (!next) continue;
    const idea = pickIdeas(moveIdeas(afterTake, known.pv[1], { me, neutral, prev: take }).filter(x => x.w >= 53), 1)[0];
    parts.push(`${takes(take.san)} volgt ${next.san}${idea ? `: die zet ${idea.clause}` : ''}.`);
    const end = balanceAfter(m.fenAfter, known.pv, c);
    const gain = end.value - matDiff(m.fenBefore, c);
    const S = me ? 'je' : who;
    if (gain >= 1) parts.push(`Zo ${me ? 'krijg' : 'krijgt'} ${S} uiteindelijk meer terug dan ${me ? 'je' : 'het offer'} ${me ? 'gaf' : 'kostte'}.`);
    else if (gain === 0) parts.push(`Zo ${me ? 'win' : 'wint'} ${S} het materiaal terug.`);
    else parts.push(`${cap(S)} ${me ? 'hebt' : 'heeft'} dan minder materiaal, maar ${compensation(m.fenBefore, end.moves, c, { me, who })}.`);
  }
  const best = replies[0];
  if (gifts.length && best && !gifts.some(g => g.square === best.uci.slice(2, 4))) {
    const san = pvToSan(m.fenAfter, [best.uci], 1)[0];
    if (san) parts.push(me ? `Je tegenstander kan het offer beter niet aannemen; ${san} is het beste antwoord.` : neutral ? `${cap(COLOR[o])} kan het offer beter niet aannemen; ${san} is het beste antwoord.` : `Neem het offer liever niet aan; ${san} is je beste antwoord.`);
  }
  return { gifts, text: parts.join(' '), take: accepted };
}

// "je dame op d1 en je paard op e5"
export const giftText = (gifts, me) => joinNl(gifts.slice(0, 2).map(g => `${me ? `je ${PIECE_NAME[g.type]}` : de(g.type)} op ${g.square}`));

const REPLY_KEYS = ['attack', 'fork', 'pin', 'skewer', 'discovered', 'mate-threat', 'win', 'check'];

/**
 * Waarom was `best` beter dan de gespeelde zet, als die zelf ook goed was? Zoekt het verschil: wat de beste zet doet en de
 * gespeelde niet, wat de andere kant nu wel kan, of welk plan erachter zit. Geeft altijd een tekst.
 * reply = de beste engine-lijn na de gespeelde zet; evals = [na de beste zet, na de gespeelde zet] als tekst.
 */
export function whyBetter({ m, c, best, reply, played, prev, evals, me = true, neutral = false, opening = true }) {
  const o = other(c);
  const voice = { me, neutral, opening };
  const foeVoice = { me: !me && !neutral, neutral, opening };
  const plain = i => (i.basic ? { ...i, lesson: null } : i); // geen algemene lessen in een vergelijking
  const parts = [];

  // 1. ideeën die alleen de beste zet heeft
  const same = new Set(played.map(i => i.clause));
  const own = moveIdeas(m.fenBefore, best.uci, { ...voice, prev }).filter(i => !same.has(i.clause)).map(plain);
  const picked = pickIdeas(own);
  if (picked.length) parts.push(ideaSentence(picked, { lead: 'Die zet' }));

  // 2. wat de andere kant na de gespeelde zet kan, en na de beste zet niet
  if ((picked[0]?.w || 0) < 60 && reply?.pv?.length) {
    const foe = pickIdeas(moveIdeas(m.fenAfter, reply.uci, { ...foeVoice, prev: m }).filter(i => i.w >= 56 && REPLY_KEYS.includes(i.key)), 1)[0];
    const after = new Chess(m.fenBefore);
    tryMove(after, best.uci);
    const still = foe && after.turn() === o && moveIdeas(after.fen(), reply.uci, foeVoice).some(i => i.clause === foe.clause);
    const san = pvToSan(m.fenAfter, [reply.uci], 1)[0];
    if (foe && !still && san) parts.push(`Na ${m.san} kan ${me ? 'je tegenstander' : neutral ? COLOR[o] : 'jij'} ${san} spelen, en die zet ${foe.clause}.`.replace('kan jij', 'kun jij'));
  }

  // 3. materiaal verderop in de varianten
  if (!parts.length && reply?.pv?.length) {
    const diff = balanceAfter(m.fenBefore, best.pv, c).value - balanceAfter(m.fenAfter, reply.pv, c).value;
    if (diff >= 1) parts.push(`Verderop ${me ? 'houd je' : 'blijft er'} dan ${diff === 1 ? 'een pion' : 'materiaal'} meer over.`);
  }

  // 4. het plan erachter: de eerstvolgende eigen zet in de variant
  if (!parts.length && best.pv?.length >= 3) {
    const chess = new Chess(m.fenBefore);
    if (tryMove(chess, best.pv[0]) && tryMove(chess, best.pv[1])) {
      const fen = chess.fen();
      const idea = pickIdeas(moveIdeas(fen, best.pv[2], voice), 1)[0];
      const next = tryMove(chess, best.pv[2]);
      if (idea && next) parts.push(`Het plan daarna is ${next.san}: die zet ${idea.clause}.`);
    }
  }

  // 5. geen duidelijke reden, of alleen een zwakke: zeg eerlijk hoe klein het verschil is
  if (!parts.length) parts.push(`Een duidelijke reden is er niet: het verschil is klein (${evals[0]} tegen ${evals[1]}).`);
  return parts.join(' ');
}
