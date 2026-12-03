// Chess.com Public API (geen login nodig) -> eigen partij-records.
export const API = 'https://api.chess.com/pub/player';

const DRAW = ['stalemate', 'insufficient', 'repetition', 'agreed', 'timevsinsufficient', '50move'];
export const RESULT_NL = {
  win: 'gewonnen', checkmated: 'schaakmat', resigned: 'opgave', timeout: 'tijd op', abandoned: 'verlaten',
  stalemate: 'pat', insufficient: 'te weinig materiaal', repetition: 'herhaling', agreed: 'remise afgesproken',
  timevsinsufficient: 'tijd op, maar te weinig materiaal', '50move': '50-zettenregel', lose: 'verloren',
};

export function gameId(g) {
  const m = /\/(\d+)(?:\?.*)?$/.exec(g.url || '');
  return 'cc-' + (m ? m[1] : (g.uuid || g.end_time));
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

export function plyCount(pgn) {
  const body = (pgn || '').replace(/^\s*\[[^\]]*\]\s*$/gm, '').replace(/\{[^}]*\}/g, '').replace(/\d+\.(\.\.)?/g, ' ');
  return body.split(/\s+/).filter(t => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t)).length;
}
