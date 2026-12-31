// Uitleg in hele zinnen bij een reeks zetten van een oefening: wat gebeurt er, waarom werkt het en wat levert het op?
// Werkt in Node en browser (geen DOM). "Je" is altijd de speler van de oefening (color).
import { Chess } from '../vendor/chess.js';
import { PIECE_VALUE, PIECE_NAME, PIECE_PLURAL } from './game.js';
import { seeCapture, pending, hanging } from './exchange.js';
import { moveIdeas, pickIdeas, joinNl } from './move-ideas.js';

const COLOR = { w: 'witte', b: 'zwarte' };
const other = c => (c === 'w' ? 'b' : 'w');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const de = t => (t === 'n' ? 'het ' : 'de ') + PIECE_NAME[t];
const een = t => `een ${PIECE_NAME[t]}`;
const COUNT = ['', '', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht'];
const uciOf = mv => mv.from + mv.to + (mv.promotion || '');
export const toMove = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const NEAR = [-1, 0, 1].flatMap(f => [-1, 0, 1].map(r => [f, r])).filter(([f, r]) => f || r);
const around = sq => NEAR.map(([f, r]) => [sq.charCodeAt(0) - 97 + f, +sq[1] + r])
  .filter(([f, r]) => f >= 0 && f < 8 && r >= 1 && r <= 8).map(([f, r]) => String.fromCharCode(97 + f) + r);

// "Je slaat met je toren de dame op d8 en geeft schaak."
export function moveSentence(mv, mine) {
  const who = mine ? 'Je' : 'Je tegenstander';
  const own = t => (mine ? `je ${PIECE_NAME[t]}` : de(t));
  const foe = t => (mine ? de(t) : `je ${PIECE_NAME[t]}`);
  let s;
  if (/^O-O-O/.test(mv.san)) s = `${who} rokeert lang`;
  else if (/^O-O/.test(mv.san)) s = `${who} rokeert kort`;
  else if (mv.captured) s = `${who} slaat met ${own(mv.piece)} ${foe(mv.captured)} op ${mv.to}`;
  else if (mv.piece === 'k') s = `${who} loopt met ${own('k')} naar ${mv.to}`;
  else s = `${who} ${mine ? 'zet' : 'speelt'} ${own(mv.piece)} naar ${mv.to}`;
  if (mv.promotion) s += `${mv.captured ? ', en de pion' : '. Die'} wordt ${een(mv.promotion)}`;
  if (mv.san.endsWith('#')) return `${s}: schaakmat!`;
  return `${s}${mv.san.endsWith('+') ? ' en geeft schaak' : ''}.`;
}

// Waarom is dit mat? Welke stukken bewaken de velden rond de koning. chess = de matstelling.
export function whyMate(chess, color) {
  const o = other(color);
  const king = chess.findPiece({ type: 'k', color: o })[0];
  const bare = new Chess(chess.fen(), { skipValidation: true });
  bare.remove(king); // een lijnstuk kijkt door de koning heen
  const mine = t => `je ${PIECE_NAME[t]}`;
  const checkers = chess.attackers(king, color);
  const guards = new Map();
  const own = [];
  for (const sq of around(king)) {
    if (chess.get(sq)?.color === o) { own.push(sq); continue; }
    // het stuk dat schaak geeft eerst, dan heeft de uitleg zo min mogelijk stukken nodig
    const by = bare.attackers(sq, color);
    if (!by.length) continue;
    const g = by.find(s => checkers.includes(s)) || by.find(s => guards.has(s)) || by[0];
    if (!guards.has(g)) guards.set(g, []);
    guards.get(g).push(sq);
  }
  // staan er twee dezelfde stukken bij, noem dan ook hun veld
  const types = [...new Set([...guards.keys(), ...checkers])].map(s => chess.get(s).type);
  const name = s => `${mine(chess.get(s).type)}${types.filter(t => t === chess.get(s).type).length > 1 ? ` op ${s}` : ''}`;
  const parts = [...guards].map(([s, list]) => {
    const free = list.filter(sq => !chess.get(sq));
    const covered = list.filter(sq => chess.get(sq));
    return [free.length ? `${name(s)} bewaakt ${joinNl(free)}` : '', covered.length ? `${name(s)} dekt ${joinNl(covered.map(sq => (checkers.includes(sq) ? name(sq) : mine(chess.get(sq).type))))}` : ''];
  }).flat().filter(Boolean);
  let text = `De ${COLOR[o]} koning staat schaak door ${joinNl(checkers.map(s => `${mine(chess.get(s).type)} op ${s}`))} en kan nergens heen.`;
  if (parts.length) text += ` ${cap(parts.join(', '))}.`;
  if (own.length) text += own.length === 1 ? ` Op ${own[0]} staat zijn eigen ${PIECE_NAME[chess.get(own[0]).type]} in de weg.` : ` Op ${joinNl(own)} staan zijn eigen stukken in de weg.`;
  return text;
}

// Waarom is dit schaak (of deze stille zet) nog geen mat? Noemt hoe de koning ontsnapt.
export function whyNotMate(chess, mv) {
  if (chess.isStalemate()) return `${mv.san} is pat: de koning staat niet schaak, maar kan ook nergens heen. Dat is remise.`;
  if (!chess.inCheck()) return `${mv.san} geeft geen schaak, en zonder schaak is het nooit mat.`;
  const all = chess.moves({ verbose: true });
  const takes = all.find(m => m.to === mv.to && m.captured);
  if (takes) return `${mv.san} geeft wel schaak, maar ${de(takes.piece)} kan ${de(mv.promotion || mv.piece)} op ${mv.to} gewoon slaan.`;
  const runs = [...new Set(all.filter(m => m.piece === 'k').map(m => m.to))];
  if (runs.length) return `${mv.san} geeft wel schaak, maar de koning kan nog weg naar ${joinNl(runs.slice(0, 3)).replace(/ en (\S+)$/, ' of $1')}.`;
  return `${mv.san} geeft wel schaak, maar je tegenstander kan er ${een(all[0].piece)} tussen zetten op ${all[0].to}.`;
}

// De zet waarmee de koning na een gemist mat ontsnapt (dezelfde als in whyNotMate), of null
export function escapeMove(chess, mv) {
  if (!chess.inCheck()) return null;
  const all = chess.moves({ verbose: true });
  const m = all.find(x => x.to === mv.to && x.captured) || all.find(x => x.piece === 'k') || all[0];
  return m ? uciOf(m) : null;
}

const list = pieces => {
  const n = {};
  for (const p of pieces) n[p] = (n[p] || 0) + 1;
  return joinNl(Object.entries(n).sort((a, b) => PIECE_VALUE[b[0]] - PIECE_VALUE[a[0]]).map(([t, k]) => (k === 1 ? een(t) : `${COUNT[k] || k} ${PIECE_PLURAL[t]}`)));
};

/**
 * Wat levert een reeks zetten op voor `color`? { mate, net (punten), won: [stukken], lost: [stukken], promoted, text }
 * engine = de reeks komt van de engine en kan midden in een ruil of dreiging stoppen: dan telt ook mee wat er dan nog zomaar te slaan valt (je hebt bijvoorbeeld net een vork gezet).
 */
export function lineResult(fen, ucis, color, { engine = false } = {}) {
  const chess = new Chess(fen);
  const moves = [];
  for (const u of ucis) { try { moves.push(chess.move(toMove(u))); } catch { break; } }
  const n = moves.length;
  if (n && chess.isCheckmate()) {
    const k = moves.filter(m => m.color === moves[n - 1].color).length;
    const me = moves[n - 1].color === color;
    return { mate: me ? k : -k, net: 0, won: [], lost: [], text: me ? 'Zo geef je schaakmat.' : 'Zo sta je schaakmat.' };
  }
  const won = moves.filter(m => m.color === color && m.captured).map(m => m.captured);
  const lost = moves.filter(m => m.color !== color && m.captured).map(m => m.captured);
  const last = moves[moves.length - 1];
  // de laatste zet kan nog worden teruggeslagen
  const retaken = !!last && (engine || last.color === color) && seeCapture(last.after, last.to) > 0;
  if (retaken) (last.color === color ? lost : won).push(last.promotion || last.piece);
  const pend = engine && last && !retaken ? pending(last.after, color).net : 0;
  const up = moves.filter(m => m.color === color && m.promotion).map(m => m.promotion);
  const down = moves.filter(m => m.color !== color && m.promotion).map(m => m.promotion);
  const sum = xs => xs.reduce((s, t) => s + PIECE_VALUE[t], 0);
  const net = sum(won) - sum(lost) + sum(up) - up.length - sum(down) + down.length + pend;
  // gelijke stukken tegen elkaar wegstrepen: dan blijft over wat het echt opleverde
  const w = [...won];
  const l = [];
  for (const t of lost) { const i = w.indexOf(t); if (i >= 0) w.splice(i, 1); else l.push(t); }
  let text = '';
  const both = Math.min(up.length, down.length);
  const got = [...(up.length > both ? [`${up.length === 1 ? 'een nieuwe' : 'nieuwe'} ${up.length === 1 ? PIECE_NAME[up[0]] : PIECE_PLURAL[up[0]]}`] : []), ...(w.length ? [list(w)] : [])];
  if (!w.length && !l.length && !up.length && !down.length) text = '';
  else if (net > 0 && both) text = `Jullie krijgen allebei een nieuwe dame${w.length ? `, maar jij wint ook ${list(w)}` : ''}.`;
  else if (net > 0) text = l.length ? `Je wint ${joinNl(got)} en geeft daar ${list(l)} voor: dat is voordelig.` : `Zo win je ${joinNl(got)}.`;
  else if (net < 0) {
    if (down.length > both) text = 'Zo krijgt je tegenstander een nieuwe dame.';
    else text = w.length ? `Je verliest ${list(l)} en krijgt daar maar ${list(w)} voor terug.` : `Zo verlies je ${list(l)}.`;
  }
  // wat er aan het eind nog hangt hoort bij het verhaal: anders lijkt een zet met een vork zomaar een stuk te kosten
  if (Math.abs(pend) >= 2) {
    const t = hanging(last.after, pend > 0 ? other(color) : color)[0];
    if (pend > 0) text = l.length && net - pend < 0 ? `Je verliest ${list(l)}${w.length ? ` voor ${list(w)}` : ''}, maar daarna val jij ${de(t.type)} op ${t.square} aan.` : `${text} Daarna val je ook ${de(t.type)} op ${t.square} aan.`.trim();
    else text = `${text} Daarna wordt je ${PIECE_NAME[t.type]} op ${t.square} ${text ? 'ook nog ' : ''}aangevallen.`.trim();
  }
  return { mate: 0, net, won: w, lost: l, promoted: up.length > 0, text };
}

// Waarom is een zet niet goed genoeg? ucis = de zet en hoe het volgens de engine verdergaat, mate = mat volgens de engine
// (voor jou positief). goal = lineResult van de goede oplossing, at = na hoeveel halve zetten je pas iets kwijt bent, eval = je
// houdt je stukken, maar de stelling wordt slechter.
export function whyWrong(fen, ucis, color, { mate = 0, goal = null, at = 0, eval: worse = false } = {}) {
  const [first, reply] = walkSteps(fen, ucis.slice(0, 2), color);
  if (!first) return '';
  if (mate > 0) return `${first.san} wint ook, maar het kan sneller${goal?.mate ? `: er is mat in ${goal.mate}` : ''}.`;
  const answer = reply ? `Na ${first.san}: ${reply.text.charAt(0).toLowerCase()}${reply.text.slice(1)}` : '';
  if (mate < 0) return reply?.san.includes('#') ? answer : `${answer} Daarna kan je tegenstander mat geven${mate < -1 ? ` in ${-mate}` : ''}.`;
  const r = lineResult(fen, ucis, color, { engine: true });
  if (r.net < 0 && r.text) return at > 4 && !r.text.includes('maar daarna') ? `${answer} Dat lijkt goed te gaan, maar na een paar zetten kom je toch tekort: ${r.text.charAt(0).toLowerCase()}${r.text.slice(1)}` : `${answer} ${r.text}`;
  if (goal?.mate) return `Na ${first.san} is er geen mat meer: ${reply ? `je tegenstander speelt ${reply.san} en ontsnapt` : 'de koning ontsnapt'}.`;
  if (goal && goal.net > r.net) return `${answer} ${r.net > 0 && r.text ? `${r.text} Maar er valt meer te winnen.` : 'Onder de streep verlies je niets, maar je wint ook niets. Er ligt iets beters klaar.'}`;
  return `${answer} ${worse ? 'Je houdt je stukken, maar je tegenstander staat daarna wel een stuk beter.' : 'Er is een sterkere zet.'}`;
}

// Een reeks van de engine inkorten tot een rustig moment, zodat hij niet midden in een ruil stopt. Hangt er dan nog een stuk
// (een vork, een dreiging), dan loopt hij door tot dat is afgehandeld, hooguit `far` halve zetten.
export function quietLine(fen, pv, max = 7, far = 15) {
  const chess = new Chess(fen);
  const all = [];
  for (const u of (pv || []).slice(0, Math.max(max, far))) { try { all.push(chess.move(toMove(u))); } catch { break; } }
  if (chess.isCheckmate()) return all.map(uciOf);
  const loud = m => m.captured || m.promotion || m.san.endsWith('+');
  const moves = all.slice(0, max);
  let n = moves.length;
  while (n > 1 && loud(moves[n - 1])) n--;
  if (n < 2) n = moves.length; // alleen slagen achter elkaar: dan liever de hele reeks
  const open = k => pending(all[k - 1].after, 'w').open;
  if (n && open(n)) for (let k = n + 1; k <= all.length; k++) {
    const m = all[k - 1];
    if (!m.promotion && !m.san.endsWith('+') && !(m.captured && seeCapture(m.after, m.to)) && !open(k)) { n = k; break; }
  }
  return all.slice(0, n).map(uciOf);
}

// Samenvatting na het oplossen: de eerste zet, het slot en de opbrengst, elk op een eigen regel (\n)
export function solvedText(steps, result) {
  if (!steps.length) return '';
  const first = steps[0].text.replace(/ Het plan: .*$/, '');
  if (result.mate > 0 && steps.length === 1) return first;
  if (result.mate > 0) return `${first}\nDaarna geeft ${steps.at(-1).san} mat. ${steps.at(-1).text.replace(/^[^!]*schaakmat! /, '')}`;
  return `${first}${result.text ? `\n${result.text}` : ''}`;
}

// Wat er bij de zet zelf al gezegd is, of niets toevoegt
const TOLD = ['mate', 'capture', 'check', 'promote', 'castle', 'recapture', 'capture-checker', 'win', 'trade', 'file', 'king-active', 'active'];

/**
 * De reeks zet voor zet: [{ fen, last: [van, naar], san, uci, mine, text, arrows, squares }].
 * box = eindspel tegen een kale koning: noem hoeveel velden die nog heeft.
 */
export function walkSteps(fen, ucis, color, { box = false } = {}) {
  const chess = new Chess(fen);
  const steps = [];
  let prev = null;
  const seen = new Set();
  const line = [];
  for (const u of ucis) { try { line.push(chess.move(toMove(u))); } catch { break; } }
  while (chess.undo()) { /* terug naar het begin */ }
  for (const [n, u] of ucis.slice(0, line.length).entries()) {
    const before = chess.fen();
    const legal = chess.moves().length;
    let mv;
    try { mv = chess.move(toMove(u)); } catch { break; }
    const mine = mv.color === color;
    const parts = [moveSentence(mv, mine)];
    const ideas = moveIdeas(before, uciOf(mv), { me: mine, prev, opening: false });
    let picked = [];
    if (chess.isCheckmate()) { if (mine) parts.push(whyMate(chess, color)); }
    else if (chess.isStalemate()) parts.push('Dat is pat, dus remise.');
    else if (legal === 1) parts.push(mine ? 'Dit is je enige zet.' : 'Dit is de enige zet die mag.');
    else {
      if (ideas.some(i => i.key === 'recapture')) parts[0] = parts[0].replace(' slaat ', ' slaat terug: ').replace(/slaat terug: (met .+)$/, 'slaat terug $1');
      else if (ideas.some(i => i.key === 'win' && i.lesson)) parts.push(`${mine ? 'Je tegenstander kan' : 'Jij kunt'} niet terugslaan.`);
      else if (ideas.some(i => i.key === 'win')) parts.push(mine ? 'Ook als de ander terugslaat, win je materiaal.' : 'Ook als je terugslaat, verlies je materiaal.');
      else if (ideas.some(i => i.key === 'trade')) parts.push('Dat is een ruil: daarna slaat de ander terug.');
      picked = pickIdeas(ideas.filter(i => !TOLD.includes(i.key) && i.w >= (box ? 80 : mv.captured ? 60 : 47)), 1);
      const i = picked[0];
      if (i) {
        const lesson = i.lesson && !(i.basic && seen.has(i.key)) ? ` ${i.lesson}` : '';
        seen.add(i.key);
        parts.push(`Die zet ${i.clause}.${lesson}`);
      } else if (box && mine) {
        const k = kingRoom(chess);
        if (k.length) parts.push(`De ${COLOR[other(color)]} koning ${chess.inCheck() ? 'moet weg en kan' : 'kan'} nog naar ${k.length > 4 ? `${k.length} velden` : joinNl(k)}.`);
      } else if (mine && line[n + 2] && (line[n + 2].captured || /[+#]$/.test(line[n + 2].san))) {
        parts.push(`Het plan: daarna ${line[n + 2].san}.`);
      }
    }
    steps.push({
      fen: chess.fen(), last: [mv.from, mv.to], san: mv.san, uci: uciOf(mv), mine, text: parts.join(' '),
      arrows: picked[0]?.arrows || [], squares: picked[0]?.squares || [],
    });
    prev = mv;
  }
  return steps;
}
const kingRoom = chess => [...new Set(chess.moves({ verbose: true }).filter(m => m.piece === 'k').map(m => m.to))].sort();

// Waar gaat een puzzel om? result = lineResult van de oplossing. Verklapt de zet niet.
export function goalText(result, moves) {
  if (result.mate > 0) return `geef mat in ${result.mate}`;
  const n = moves > 1 ? ` (${moves} zetten)` : '';
  if (result.promoted) return `haal een nieuwe dame${n}`;
  if (result.net >= 1) return `win ${result.net >= 9 && result.won.includes('q') ? 'de dame' : result.net >= 3 ? 'een stuk' : 'materiaal'}${n}`;
  return `vind de beste zet${n}`;
}
