// Openingstrainer: maakt van lib/repertoire.js speelbare lijnen, houdt bij wanneer je iets weer moet oefenen,
// en zoekt in je partijen op waar je van je eigen opening afweek. Zonder DOM (ook in Node).
import { Chess } from '../vendor/chess.js';
import { fenKey, START_FEN } from './game.js';
import { COURSES, TRAPS } from './repertoire.js';
import { sanTokens } from './opening-stats.js';

export const GAPS = [0, 1, 3, 7, 16, 35]; // dagen tot de volgende keer, per keer foutloos een stap verder
export const LEARNED = 2; // vanaf deze stap telt een lijn als geleerd (twee keer foutloos, op verschillende dagen)

// Zetten met uitleg uit een pgn-tekst, vanaf een stelling: [{ san, uci, from, to, before, fen, key, color, note }]
function parse(pgn, fen = START_FEN) {
  const chess = new Chess(fen);
  const out = [];
  for (const t of pgn.match(/\{[^}]*\}|\S+/g) || []) {
    if (t[0] === '{') { out[out.length - 1].note = t.slice(1, -1).trim(); continue; }
    const before = chess.fen();
    const mv = chess.move(t);
    out.push({ san: mv.san, uci: mv.from + mv.to + (mv.promotion || ''), from: mv.from, to: mv.to, before, fen: chess.fen(), key: fenKey(before), color: mv.color, note: '' });
  }
  return out;
}

let courses = null;
// Alle cursussen met hun lijnen. book: per stelling waarin jij aan zet bent de zet die bij deze opening hoort.
export function allCourses() {
  if (courses) return courses;
  courses = COURSES.map(c => {
    const lines = c.lines.map(l => ({ ...l, course: c.id, color: c.color, moves: parse(l.pgn) }));
    const book = new Map();
    const said = new Map(); // stelling + zet -> uitleg
    for (const l of lines) for (const m of l.moves) if (m.note && !said.has(m.key + m.san)) said.set(m.key + m.san, m.note);
    for (const l of lines) {
      for (const m of l.moves) {
        m.note ||= said.get(m.key + m.san) || (m.color === c.color ? c.basics?.[m.san] || '' : '');
        if (m.color !== c.color) continue;
        const e = book.get(m.key) || { san: m.san, uci: m.uci, note: m.note, lines: [], last: false };
        e.lines.push(l.id);
        if (m === l.moves.findLast(x => x.color === c.color)) e.last = true; // hier houdt een lijn op
        book.set(m.key, e);
      }
    }
    // vanaf welke zet is deze lijn anders dan alle andere? (de stelling erna is het kenmerk van de lijn)
    for (const l of lines) {
      let mark = 0;
      for (const x of lines) {
        if (x === l) continue;
        let i = 0;
        while (i < l.moves.length && i < x.moves.length && l.moves[i].san === x.moves[i].san) i++;
        mark = Math.max(mark, i);
      }
      l.mark = Math.min(mark, l.moves.length - 1);
    }
    return { ...c, lines, book };
  });
  return courses;
}
export const courseById = id => allCourses().find(c => c.id === id) || null;
export const lineById = id => { for (const c of allCourses()) { const l = c.lines.find(x => x.id === id); if (l) return l; } return null; };

let traps = null;
export function allTraps() {
  traps ||= TRAPS.map(t => {
    const lead = parse(t.lead);
    return { ...t, trap: true, leadMoves: lead, moves: parse(t.pgn, lead[lead.length - 1].fen) };
  });
  return traps;
}
export const trapById = id => allTraps().find(t => t.id === id) || null;

// ---------- voortgang ----------
const DAY = 86400000;
export const dayNo = (t = Date.now()) => { const d = new Date(t); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); };

// prog = { [id]: { box, due, n, last } }; clean = zonder fout of hint. Een fout zet je één stap terug, niet naar nul.
export function recordRun(prog, id, clean, today = dayNo()) {
  const old = prog?.[id] || { box: 0, due: today, n: 0 };
  // twee keer op een dag foutloos telt als één keer: anders is alles na een avond "geleerd"
  const again = old.last === today && old.box > 0 && clean;
  const box = clean ? (again ? old.box : Math.min(old.box + 1, GAPS.length - 1)) : Math.max(0, old.box - 1);
  return { ...prog, [id]: { box, due: today + (clean ? GAPS[box] : 0), n: old.n + 1, last: today } };
}
// 'new' | 'due' (nu weer aan de beurt) | 'ok'
export function stateOf(prog, id, today = dayNo()) {
  const p = prog?.[id];
  return !p ? 'new' : p.due <= today ? 'due' : 'ok';
}
export const isLearned = (prog, id) => (prog?.[id]?.box || 0) >= LEARNED;

// Hoe vaak speelden je tegenstanders het begin van een lijn? Alleen hun zetten tellen: zo telt een potje ook mee als jij zelf
// iets anders speelde. Geeft { w, b }: Map van "hun eerste zetten" -> aantal.
export function countReplies(games) {
  const out = { w: new Map(), b: new Map() };
  for (const g of games) {
    if (!out[g?.playerColor] || !g.pgn || /\[SetUp "1"\]|\[FEN "/.test(g.pgn)) continue;
    const m = out[g.playerColor];
    let k = '';
    sanTokens(g.pgn, 8).forEach((san, i) => {
      if ((i % 2 === 0) === (g.playerColor === 'w')) return;
      k += ` ${san}`;
      m.set(k, (m.get(k) || 0) + 1);
    });
  }
  return out;
}
const theirMoves = l => l.moves.slice(0, l.mark + 1).filter(m => m.color !== l.color).map(m => m.san);
// exact = alleen als het begin van de lijn in hooguit drie zetten van de ander te herkennen is (anders null)
export function seenIn(line, counts, exact = false) {
  if (!counts || line.trap) return exact ? null : 0;
  const theirs = theirMoves(line);
  if (exact && theirs.length > 3) return null;
  return counts[line.color].get(theirs.slice(0, 3).map(s => ` ${s}`).join('')) || 0;
}

// Welke lijn nu? Eerst wat weer aan de beurt is, dan iets nieuws: wat je het vaakst tegenkomt eerst.
// Zijn er al vijf lijnen onderweg, dan eerst die vasthouden. avoid = de lijn die je net had.
export function pickLine(lines, prog, { counts = null, avoid = null, today = dayNo(), rand = Math.random } = {}) {
  const pool = lines.filter(l => l.id !== avoid);
  const list = pool.length ? pool : lines;
  const weight = l => l.n + Math.min(10, seenIn(l, counts)) / 2;
  const due = list.filter(l => stateOf(prog, l.id, today) === 'due').sort((a, b) => prog[a.id].due - prog[b.id].due || weight(b) - weight(a));
  if (due.length) return due[0];
  const fresh = list.filter(l => stateOf(prog, l.id, today) === 'new').sort((a, b) => weight(b) - weight(a));
  if (fresh.length) return fresh[0];
  return list[Math.floor(rand() * list.length)] || null;
}

// ---------- je eigen partijen ----------
// Waar week je af van je opening? { who: 'me', ply, san, want, note, line } = jij speelde iets anders;
// { who: 'opp', ply, san } = de tegenstander deed iets wat niet in de trainer zit; null = niets te melden.
export function whereOff(pgn, color, maxPly = 24) {
  if (!pgn || /\[SetUp "1"\]|\[FEN "/.test(pgn)) return null;
  const sans = sanTokens(pgn, maxPly);
  if (sans.length < 4) return null;
  const course = courseById(color === 'w' ? 'london' : sans[0] === 'e4' ? 'e5' : 'd5');
  if (color === 'w' && sans[0] !== 'd4') return null; // een andere opening dan die in de trainer
  const chess = new Chess();
  let off = null; // voorlopig: komt de partij binnen een paar zetten terug in de trainer, dan was het alleen een andere volgorde
  let done = false;
  for (let i = 0; i < sans.length; i++) {
    const mine = chess.turn() === color;
    const e = mine ? course.book.get(fenKey(chess.fen())) : null;
    let mv;
    try { mv = chess.move(sans[i]); } catch { break; }
    if (!mine) continue;
    if (!e) {
      if (!off && !done && i > 0) off = { who: 'opp', ply: i, san: sans[i - 1] };
      continue;
    }
    if (off?.who === 'me' && i > off.ply + 6) break;
    off = null;
    if (mv.san !== e.san) off = { who: 'me', ply: i + 1, san: mv.san, want: e.san, note: e.note, line: e.lines[0] };
    else done = e.last;
  }
  return off && { ...off, course: course.id };
}
