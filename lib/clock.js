// Bedenktijd: hoe lang dacht iemand over een zet? Uit de klokstanden in de PGN van chess.com. Zonder DOM (ook in Node).

// "600" of "180+2" -> { base, inc } in seconden; null bij dagpartijen ("1/86400") of onbekend
export function parseControl(tc) {
  const m = /^(\d+)(?:\+(\d+))?$/.exec(tc || '');
  return m ? { base: +m[1], inc: +(m[2] || 0) } : null;
}

// Seconden per zet (null = onbekend). moves = game.moves met `clock` = wat er na de zet nog op de klok stond.
export function moveTimes(moves, timeControl) {
  const tc = parseControl(timeControl);
  if (!tc) return moves.map(() => null);
  const left = { w: tc.base, b: tc.base };
  return moves.map(m => {
    if (m.clock == null) { left[m.color] = null; return null; }
    const before = left[m.color];
    left[m.color] = m.clock;
    return before == null ? null : Math.max(0, before - m.clock + tc.inc);
  });
}

// "0,8 s", "12 s" of "1:05"
export function timeText(s) {
  if (s < 1) return `${Math.max(0.1, s).toFixed(1).replace('.', ',')} s`;
  const n = Math.round(s);
  return n < 60 ? `${n} s` : `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
}

// Voor het overzicht: hoe lang denk je meestal, en bij welke zet het langst? null = te weinig zetten met een tijd
export function timeSummary(moves, times, color) {
  const mine = moves.map((m, i) => ({ ply: i + 1, t: times[i], color: m.color })).filter(x => x.color === color && x.t !== null);
  if (mine.length < 8) return null;
  const sorted = mine.map(x => x.t).sort((a, b) => a - b);
  return { usual: sorted[Math.floor(sorted.length / 2)], longest: mine.reduce((a, b) => (b.t > a.t ? b : a)) };
}

// Een fout die er snel uit ging terwijl er tijd genoeg was: dan is dat het vertellen waard
export function rushed(move, spent) {
  return ['mistake', 'blunder', 'miss'].includes(move.cls) && spent !== null && spent <= 3 && move.clock >= 90 && move.phase !== 'opening';
}
