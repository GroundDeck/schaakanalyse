// Je ontwikkeling: hoeveel potjes en hoeveel rating erbij of eraf, vandaag, deze week en deze maand.
// Werkt in Node en browser (geen DOM). records = partij-records van één speler (lib/chesscom.js toRecord).

export const PERIODS = [['day', 'Vandaag'], ['week', 'Deze week'], ['month', 'Deze maand']];
export const TEMPO_NL = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', daily: 'Daily' };

// Begin van vandaag, van deze week (maandag) en van deze maand, in seconden en in de tijdzone van de speler
export function periodStarts(now = new Date()) {
  const at = (y, m, d) => new Date(y, m, d).getTime() / 1000;
  const [y, m, d] = [now.getFullYear(), now.getMonth(), now.getDate()];
  return { day: at(y, m, d), week: at(y, m, d - ((now.getDay() + 6) % 7)), month: at(y, m, 1) };
}

const played = r => r.playerColor && r.outcome && r.outcome !== 'aborted';
const ratingOf = r => Number((r.playerColor === 'w' ? r.white : r.black)?.rating) || null;

// Welke tempo's speel je, meest gespeeld eerst (elk tempo heeft een eigen rating)
export function temposOf(records) {
  const n = {};
  for (const r of records) if (played(r) && r.timeClass) n[r.timeClass] = (n[r.timeClass] || 0) + 1;
  return Object.keys(n).sort((a, b) => n[b] - n[a]);
}

/**
 * Stand in één tempo sinds `start`: { n, win, loss, draw, diff, points }.
 * points = [{ rating, rec }] van oud naar nieuw; het eerste punt is je rating bij het begin (rec: null), als die bekend is.
 * diff = rating nu min rating bij het begin, null als er niet om de rating gespeeld is.
 */
export function progressSince(records, tempo, start) {
  const mine = records.filter(r => played(r) && r.timeClass === tempo).sort((a, b) => a.endTime - b.endTime);
  const inside = mine.filter(r => r.endTime >= start);
  const count = o => inside.filter(r => r.outcome === o).length;
  const rated = mine.filter(r => r.rated && ratingOf(r));
  const before = rated.filter(r => r.endTime < start).at(-1);
  const points = rated.filter(r => r.endTime >= start).map(rec => ({ rating: ratingOf(rec), rec }));
  if (before && points.length) points.unshift({ rating: ratingOf(before), rec: null });
  const known = points.length > 1;
  return { n: inside.length, win: count('win'), loss: count('loss'), draw: count('draw'), diff: known ? points.at(-1).rating - points[0].rating : null, points };
}
