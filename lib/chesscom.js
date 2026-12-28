// Chess.com Public API (geen login nodig) -> eigen partij-records.
export const API = 'https://api.chess.com/pub/player';

export const DRAW = ['stalemate', 'insufficient', 'repetition', 'agreed', 'timevsinsufficient', '50move'];
export const RESULT_NL = {
  win: 'gewonnen', checkmated: 'schaakmat', resigned: 'opgave', timeout: 'tijd op', abandoned: 'verlaten',
  stalemate: 'pat', insufficient: 'te weinig materiaal', repetition: 'herhaling', agreed: 'remise afgesproken',
  timevsinsufficient: 'tijd op, maar te weinig materiaal', '50move': '50-zettenregel', lose: 'verloren',
};

export function gameId(g) {
  const m = /\/(\d+)(?:\?.*)?$/.exec(g.url || '');
  return 'cc-' + (m ? m[1] : (g.uuid || g.end_time));
}

// Uitslag vanuit één kant bekeken. white/black = { name, result } (result zoals chess.com: win, checkmated, …).
// Zonder result (geplakte PGN) wordt de uitslag uit de PGN-kop gehaald.
export function perspectiveFields(white, black, playerColor, pgnResult = null) {
  const pc = playerColor === 'w' || playerColor === 'b' ? playerColor : null;
  const me = pc === 'w' ? white : pc === 'b' ? black : null;
  const them = pc === 'w' ? black : pc === 'b' ? white : null;
  let outcome = null;
  let how = white?.result ?? null;
  if (me?.result) {
    outcome = me.result === 'win' ? 'win' : me.result === 'aborted' ? 'aborted' : DRAW.includes(me.result) ? 'draw' : 'loss';
    how = outcome === 'win' ? them.result : me.result;
  } else if (me && pgnResult && pgnResult !== '*') {
    outcome = pgnResult === '1/2-1/2' ? 'draw' : (pgnResult === '1-0') === (pc === 'w') ? 'win' : 'loss';
  }
  return { player: me?.name ? me.name.toLowerCase() : null, playerColor: pc, opponent: them?.name ?? null, outcome, how, howNl: RESULT_NL[how] || how };
}

// Welke kleur speelde deze gebruiker? (null als hij niet meedeed)
export function colorOf(rec, username) {
  const u = (username || '').toLowerCase();
  if (!u) return null;
  if ((rec.white?.name || '').toLowerCase() === u) return 'w';
  if ((rec.black?.name || '').toLowerCase() === u) return 'b';
  return null;
}

export function toRecord(g, username) {
  const user = (username || '').toLowerCase();
  const playerColor = g.white.username.toLowerCase() === user ? 'w' : g.black.username.toLowerCase() === user ? 'b' : null;
  const me = playerColor === 'w' ? g.white : playerColor === 'b' ? g.black : null;
  const them = playerColor === 'w' ? g.black : playerColor === 'b' ? g.white : null;
  let outcome = null;
  if (me) outcome = me.result === 'win' ? 'win' : me.result === 'aborted' ? 'aborted' : DRAW.includes(me.result) ? 'draw' : 'loss';
  const how = me ? (outcome === 'win' ? them.result : me.result) : g.white.result;
  return {
    id: gameId(g),
    source: 'chess.com',
    url: g.url,
    endTime: g.end_time,
    date: new Date(g.end_time * 1000).toISOString(),
    timeControl: g.time_control,
    timeClass: g.time_class,
    rated: g.rated,
    white: { name: g.white.username, rating: g.white.rating, result: g.white.result },
    black: { name: g.black.username, rating: g.black.rating, result: g.black.result },
    player: user || null,
    playerColor,
    opponent: them ? them.username : null,
    outcome,
    how,
    howNl: RESULT_NL[how] || how,
    pgn: g.pgn,
  };
}

// Hoeveel ging je rating omhoog of omlaag per partij? Chess.com geeft in de openbare archieven alleen je rating ná de partij;
// het verschil is dus met je vorige partij om de rating in hetzelfde tempo. records: aaneengesloten partijen van één speler,
// in elke volgorde. Geeft Map id -> verschil; partijen zonder bekende vorige partij staan er niet in.
export function ratingChanges(records) {
  const out = new Map();
  const last = new Map(); // tempo -> rating na de vorige partij
  for (const g of records.filter(r => r.rated && r.playerColor).sort((a, b) => a.endTime - b.endTime)) {
    const now = Number((g.playerColor === 'w' ? g.white : g.black)?.rating);
    if (!now) continue;
    const before = last.get(g.timeClass);
    last.set(g.timeClass, now);
    if (before === undefined) continue;
    const d = now - before;
    // Winst met minder punten of verlies met meer kan niet: dan paste chess.com je rating tussendoor aan (bijv. punten
    // terug na een valsspeler). Liever niets tonen dan een verkeerd getal.
    if ((g.outcome === 'win' && d < 0) || (g.outcome === 'loss' && d > 0)) continue;
    out.set(g.id, d);
  }
  return out;
}

export function plyCount(pgn) {
  const body = (pgn || '').replace(/^\s*\[[^\]]*\]\s*$/gm, '').replace(/\{[^}]*\}/g, '').replace(/\d+\.(\.\.)?/g, ' ');
  return body.split(/\s+/).filter(t => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t)).length;
}
