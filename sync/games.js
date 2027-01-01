// Afgelopen partijen van een speler uit de openbare archieven van chess.com, als partij-records zoals de app ze maakt.
import { toRecord, plyCount } from '../lib/chesscom.js';

const API = 'https://api.chess.com/pub/player';
const ask = (url, etag) => fetch(url, { headers: { 'User-Agent': 'mijn-schaakanalyse', ...(etag ? { 'If-None-Match': etag } : {}) }, signal: AbortSignal.timeout(30000) });

const HOW = [[/checkmate/, 'checkmated'], [/resign/, 'resigned'], [/abandon/, 'abandoned'], [/on time/, 'timeout'], [/timeout vs/, 'timevsinsufficient'],
  [/stalemate/, 'stalemate'], [/repetition/, 'repetition'], [/insufficient/, 'insufficient'], [/50/, '50move'], [/agree/, 'agreed']];
// Eén partij uit de PGN-lijst omzetten naar de vorm van de gewone lijst
export function fromPgn(pgn) {
  const h = {};
  for (const m of pgn.matchAll(/^\[(\w+)\s+"([^"]*)"\]/gm)) h[m[1]] = m[2];
  const end = Date.parse(`${(h.EndDate || h.UTCDate || '').replaceAll('.', '-')}T${(h.EndTime || '').slice(0, 8)}Z`);
  const draw = h.Result === '1/2-1/2';
  if (!h.Link || !h.White || !h.Black || !end || !(draw || ['1-0', '0-1'].includes(h.Result)) || (h.Variant && h.Variant !== 'Standard')) return null;
  const how = HOW.find(([re]) => re.test((h.Termination || '').replace(/^.* won/, '')))?.[1] || (draw ? 'agreed' : 'lose');
  const [base, inc] = (h.TimeControl || '').split('+').map(Number);
  const total = base + 40 * (inc || 0);
  const side = (name, elo, won) => ({ username: name, rating: Number(elo) || undefined, result: draw ? how : won ? 'win' : how });
  return {
    url: h.Link, uuid: h.Link.split('/').pop(), end_time: end / 1000, time_control: h.TimeControl, rules: 'chess', pgn,
    time_class: (h.TimeControl || '').includes('/') ? 'daily' : total < 180 ? 'bullet' : total < 600 ? 'blitz' : 'rapid',
    white: side(h.White, h.WhiteElo, h.Result === '1-0'), black: side(h.Black, h.BlackElo, h.Result === '0-1'),
  };
}

// Alle partijen van een maand ('2027/01'). null = niets veranderd sinds etag.
// De gewone lijst heeft de voorkeur; laat chess.com die hier niet toe (403), dan de PGN-lijst.
export async function monthGames(user, month, mark = {}) {
  const url = `${API}/${encodeURIComponent(user)}/games/${month}`;
  let r = mark.via === 'pgn' ? null : await ask(url, mark.etag);
  let via = 'json';
  if (!r || r.status === 403) { via = 'pgn'; r = await ask(`${url}/pgn`, mark.etag); }
  const now = { via, etag: r.headers.get('ETag') };
  if (r.status === 304) return { games: null, mark };
  if (r.status === 404) return { games: [], mark: now };
  if (!r.ok) throw new Error(`chess.com gaf ${r.status}`);
  const list = via === 'json' ? (await r.json()).games || [] : (await r.text()).split(/\n\s*\n(?=\[Event )/).map(s => fromPgn(s.trim())).filter(Boolean);
  return { games: list.filter(g => g.rules === 'chess').map(g => ({ ...toRecord(g, user), plies: plyCount(g.pgn) })), mark: now };
}
