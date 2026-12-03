// Openingen met je eigen resultaten: een "openingsboom" uit je partijen (per kleur), je openingen per familie,
// en zetten in de opening die je vaker fout speelt. Werkt in Node en browser.
import { Chess } from '../vendor/chess.js';
import { fenKey } from './game.js';

const BAD = ['inaccuracy', 'mistake', 'miss', 'blunder'];

// Eerste `max` zetten (SAN) uit een PGN, zonder de hele partij in te lezen (snel).
export function sanTokens(pgn, max = 20) {
  const body = pgn
    .replace(/^\s*\[[^\]]*\]\s*$/gm, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\([^()]*\)/g, ' ')
    .replace(/\$\d+/g, ' ');
  const out = [];
  for (const raw of body.split(/\s+/)) {
    if (!raw || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(raw)) continue;
    const t = raw.replace(/^\d+\.(\.\.)?/, '');
    if (!t || /^\d+\.*$/.test(t)) continue;
    out.push(t.replace(/[!?]+$/, ''));
    if (out.length >= max) break;
  }
  return out;
}

const familyOf = name => (name || '').split(':')[0].trim();
const blank = () => ({ n: 0, w: 0, d: 0, l: 0 });
function addResult(o, outcome) {
  o.n++;
  if (outcome === 'win') o.w++;
  else if (outcome === 'draw') o.d++;
  else o.l++;
}
export const score = o => (o.n ? Math.round((100 * (o.w + o.d / 2)) / o.n) : null);

// games: records of analyses met pgn, playerColor, outcome (+ optioneel review.moves en review.summary)
export function buildOpeningStats(games, openings, { maxPly = 20 } = {}) {
  const sides = { w: newSide(), b: newSide() };
  const seenIds = new Set();
  for (const g of games) {
    if (!g?.pgn || !['w', 'b'].includes(g.playerColor) || !['win', 'loss', 'draw'].includes(g.outcome)) continue;
    if (g.id && seenIds.has(g.id)) continue;
    if (g.id) seenIds.add(g.id);
    if (/\[SetUp "1"\]|\[FEN "/.test(g.pgn) || g.pgn.includes('Oefenpartij tegen de computer')) continue;
    const pc = g.playerColor;
    const side = sides[pc];
    side.games++;
    const chess = new Chess();
    const sans = sanTokens(g.pgn, maxPly);
    const rm = g.review?.moves || null;
    const visited = new Set();
    const path = [];
    let name = null;
    let famPath = null;
    let bookPlies = 0;
    let stillBook = !!rm;
    for (let i = 0; i < sans.length; i++) {
      const fen = chess.fen();
      const key = fenKey(fen);
      let mv;
      try { mv = chess.move(sans[i]); } catch { break; }
      if (!visited.has(key)) {
        visited.add(key);
        const node = side.nodes.get(key) || { key, fen, path: [...path], ...blank(), moves: new Map() };
        side.nodes.set(key, node);
        addResult(node, g.outcome);
        const ms = node.moves.get(mv.san) || { san: mv.san, uci: mv.from + mv.to + (mv.promotion || ''), ...blank(), cls: {}, mine: mv.color === pc, games: [] };
        node.moves.set(mv.san, ms);
        addResult(ms, g.outcome);
        if (ms.games.length < 30) ms.games.push({ id: g.id, ply: i + 1, outcome: g.outcome, date: g.date, opponent: g.opponent });
        const r = rm?.[i];
        if (r && r.san === mv.san && ms.mine && r.cls) ms.cls[r.cls] = (ms.cls[r.cls] || 0) + 1;
      }
      // fout van jou in de opening?
      const r = rm?.[i];
      if (r && r.san === mv.san && mv.color === pc && BAD.includes(r.cls) && r.best && r.best !== mv.san) {
        const mk = `${key}|${mv.san}`;
        const e = side.mistakes.get(mk) || { key, fen, path: [...path], san: mv.san, best: r.best, line: r.line || null, n: 0, loss: 0, cls: {}, name: name || null, moveNo: Math.floor(i / 2) + 1, color: mv.color, games: [] };
        e.n++;
        e.loss += r.loss || 0;
        e.cls[r.cls] = (e.cls[r.cls] || 0) + 1;
        if (e.games.length < 10) e.games.push({ id: g.id, ply: i + 1 });
        side.mistakes.set(mk, e);
      }
      if (stillBook && r?.cls === 'book') bookPlies = i + 1;
      else stillBook = false;
      path.push(mv.san);
      const named = openings?.[fenKey(chess.fen())];
      if (named) {
        if (!name || familyOf(named[1]) !== familyOf(name)) famPath = [...path];
        name = named[1];
      }
    }
    const fam = familyOf(name) || 'Onbekende opening';
    const f = side.families.get(fam) || { name: fam, ...blank(), path: famPath || path.slice(0, 2), variations: new Map(), book: 0, bookN: 0, acc: 0, accN: 0 };
    side.families.set(fam, f);
    addResult(f, g.outcome);
    if (famPath && famPath.length < f.path.length) f.path = famPath;
    const vName = name || fam;
    const v = f.variations.get(vName) || { name: vName, ...blank() };
    f.variations.set(vName, v);
    addResult(v, g.outcome);
    if (rm) { f.book += bookPlies; f.bookN++; }
    const acc = g.review?.summary?.[pc]?.phaseAcc?.opening ?? g.phaseAcc?.opening;
    if (typeof acc === 'number') { f.acc += acc; f.accN++; }
  }
  for (const c of ['w', 'b']) {
    const s = sides[c];
    s.familyList = [...s.families.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
    s.mistakeList = [...s.mistakes.values()].sort((a, b) => b.n - a.n || b.loss - a.loss);
  }
  return sides;
}

function newSide() {
  return { games: 0, nodes: new Map(), families: new Map(), mistakes: new Map(), familyList: [], mistakeList: [] };
}

// Meest voorkomende beoordeling van een zet (alleen jouw zetten in geanalyseerde partijen)
export function topCls(cls) {
  let best = null;
  let n = 0;
  for (const [k, v] of Object.entries(cls || {})) if (v > n) { best = k; n = v; }
  return best;
}
