// Partijrating en vaardigheden (opening, tactiek, strategie, eindspel), per partij en over al je partijen.
// Chess.com geeft geen formule. Hun uitleg: de kwaliteit van je zetten vergeleken met wat je van spelers met jouw rating
// verwacht. Dat doen we hier ook: met gemiddelden uit je eigen geanalyseerde partijen (jij én je tegenstanders, die
// ongeveer even sterk zijn), of zolang er te weinig partijen zijn met een vaste tabel.
// Werkt in Node en browser, zonder DOM.

export const SKILLS = ['opening', 'tactics', 'strategy', 'endgame'];
export const SKILL_NL = { opening: 'Opening', tactics: 'Tactiek', strategy: 'Strategie', endgame: 'Eindspel' };
const TACTIC_ERRORS = ['hangs_piece', 'loses_material', 'fork', 'allowed_mate'];
const TACTIC_MISSES = ['missed_mate', 'missed_material'];
const MIN_BASE = 12; // zoveel spelers (6 partijen) voor een eigen gemiddelde
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = xs => { const m = mean(xs); return Math.sqrt(mean(xs.map(x => (x - m) ** 2))); };

// Gemiddelde nauwkeurigheid per rating op chess.com (rapid 10+0; L. Kaufman, chess.com/blog/hissha)
const ACC = [[400, 68.8], [1000, 75.7], [1600, 80.6], [2000, 83.9], [2400, 89.2]];
export function expectedAccuracy(rating) {
  const r = clamp(rating, 100, 2800);
  let k = 1;
  while (k < ACC.length - 1 && r > ACC[k][0]) k++;
  const [[r0, a0], [r1, a1]] = [ACC[k - 1], ACC[k]];
  return a0 + ((a1 - a0) * (r - r0)) / (r1 - r0);
}
function ratingForAccuracy(acc) {
  let best = 100;
  for (let r = 100; r <= 2800; r += 50) if (Math.abs(expectedAccuracy(r) - acc) < Math.abs(expectedAccuracy(best) - acc)) best = r;
  return best;
}

// Ruwe cijfers van één speler in één partij. moves: de zetten uit reviewGame (volledig, met `chance` en `quiet`).
export function skillStats(moves, color) {
  const mine = moves.filter(m => m.color === color);
  const acc = xs => (xs.length ? +mean(xs.map(m => m.accuracy)).toFixed(1) : null);
  const opening = mine.filter(m => m.phase === 'opening');
  const quiet = mine.filter(m => m.quiet && m.wpBefore >= 8);
  // in een stelling die al verloren is, kost bijna geen enkele zet nog iets: die zeggen niets over je niveau
  const end = mine.filter(m => m.phase === 'endgame' && m.wpBefore >= 8);
  const has = (m, list) => m.tags.some(t => list.includes(t));
  return {
    n: mine.length,
    opening: opening.length >= 3 ? acc(opening) : null,
    book: mine.filter(m => m.cls === 'book').length,
    strategy: quiet.length >= 4 ? acc(quiet) : null,
    endgame: end.length >= 4 ? acc(end) : null,
    found: mine.filter(m => m.chance === 'found').length,
    missed: mine.filter(m => m.chance === 'missed' || has(m, TACTIC_MISSES)).length,
    allowed: mine.filter(m => has(m, TACTIC_ERRORS)).length,
    castled: mine.find(m => m.san.startsWith('O-O'))?.moveNo ?? null,
  };
}

// Eén getal per vaardigheid, hoger = beter
export function skillValue(s, key) {
  if (!s) return null;
  if (key !== 'tactics') return s[key] ?? null;
  if (s.n < 6) return null;
  // tactische fouten per 30 zetten; gevonden kansen maken een deel goed
  return -((s.missed + s.allowed) * 30) / Math.max(s.n, 15) + Math.min(3, s.found) * 0.35;
}

const ratingOf = (a, c) => { const r = +(c === 'w' ? a.white : a.black)?.rating; return r > 0 ? r : null; };

// Gemiddelden van iedereen in je geanalyseerde partijen: { opening: { mean, sd }, …, accuracy: { mean, sd } }.
// accuracy is het verschil met de tabel, zodat het ook klopt voor een tegenstander met een andere rating.
export function baseline(analyses) {
  const vals = { opening: [], tactics: [], strategy: [], endgame: [], accuracy: [] };
  for (const a of analyses) for (const c of ['w', 'b']) {
    const s = a.review?.summary?.[c];
    if (!s?.skills) continue;
    for (const k of SKILLS) { const v = skillValue(s.skills, k); if (v !== null) vals[k].push(v); }
    const r = ratingOf(a, c);
    if (r && s.accuracy !== null && s.moves >= 10) vals.accuracy.push(s.accuracy - expectedAccuracy(r));
  }
  return Object.fromEntries(Object.entries(vals).map(([k, xs]) => [k, xs.length >= MIN_BASE ? { mean: mean(xs), sd: sd(xs), n: xs.length } : null]));
}

function fallback(key, rating) {
  const r = rating || 800;
  if (key === 'tactics') return { mean: -clamp(3.6 - (r - 400) * 0.0016, 0.5, 4), sd: 1.8 };
  const acc = expectedAccuracy(r);
  return { mean: acc + { opening: 12, strategy: 15, endgame: 6 }[key], sd: { opening: 9, strategy: 8, endgame: 12 }[key] };
}

const GRADES = [[1.1, 'best'], [0.35, 'excellent'], [-0.4, 'good'], [-1, 'inaccuracy'], [-1.7, 'mistake'], [-Infinity, 'blunder']];
const gradeOf = z => GRADES.find(([min]) => z >= min)[1];

// Beoordeling van één partij: { opening: 'excellent', tactics: 'good', strategy: …, endgame: null }
export function skillGrades(skills, rating, base = null) {
  return Object.fromEntries(SKILLS.map(k => {
    const v = skillValue(skills, k);
    if (v === null) return [k, null];
    const b = base?.[k] || fallback(k, rating);
    return [k, gradeOf((v - b.mean) / Math.max(b.sd, k === 'tactics' ? 0.8 : 4))];
  }));
}

// Partijrating: op welk niveau speelde je déze partij? Een partij van weinig zetten zegt minder en blijft dichter bij je rating.
export function gameRating(accuracy, moves, rating, base = null) {
  if (accuracy === null || accuracy === undefined || moves < 5) return null;
  const adj = accuracy - (base?.accuracy?.mean ?? 0);
  if (!rating) return Math.round(ratingForAccuracy(adj) / 50) * 50;
  const delta = (adj - expectedAccuracy(rating)) * 45 * Math.min(1, moves / 20);
  return clamp(Math.round((rating + delta) / 50) * 50, 100, 3000);
}

// ---------- over al je partijen ----------
const avg = xs => { const v = xs.filter(x => x !== null && x !== undefined); return v.length ? mean(v) : null; };
const WINDOW = 10;

// items: analyses met playerColor en review.summary[…].skills, oud -> nieuw. Geeft per vaardigheid je beoordeling, de trend
// (laatste 10 tegen de 10 ervoor) en deelcijfers van jou en je tegenstanders.
export function advancedStats(items) {
  const rows = items.filter(a => a.playerColor && a.review?.summary?.w?.skills).map(a => {
    const c = a.playerColor;
    const o = c === 'w' ? 'b' : 'w';
    return { a, me: a.review.summary[c], opp: a.review.summary[o] };
  });
  const n = rows.length;
  if (!n) return null;
  const base = baseline(rows.map(r => r.a));
  const both = f => ({ me: avg(rows.map(r => f(r.me, r, true))), opp: avg(rows.map(r => f(r.opp, r, false))) });
  const total = f => ({ me: rows.reduce((x, r) => x + f(r.me), 0), opp: rows.reduce((x, r) => x + f(r.opp), 0) });
  const tag = t => both(s => s.tags?.[t] || 0);
  const found = total(s => s.skills.found);
  const missed = total(s => s.skills.missed);
  const pct = (a, b) => (a + b ? (100 * a) / (a + b) : null);
  // eindspel: stond je bij het begin van het eindspel gewonnen (75%+), hoe vaak won je dan ook?
  const convert = who => {
    const good = rows.filter(r => r.a.outcome && (who === 'me' ? r.a.playerColor : other(r.a.playerColor)) === r.a.review.summary.endLead);
    if (good.length < 3) return null;
    return (100 * good.filter(r => r.a.outcome === (who === 'me' ? 'win' : 'loss')).length) / good.length;
  };
  const parts = {
    opening: [
      ['Nauwkeurigheid in de opening', '%', both(s => s.skills.opening)],
      ['Boekzetten per partij', '', both(s => s.skills.book)],
    ],
    tactics: [
      ['Kansen gevonden', '%', { me: pct(found.me, missed.me), opp: pct(found.opp, missed.opp) }],
      ['Stukken laten hangen per partij', 'low', tag('hangs_piece')],
      ['Vorken toegestaan per partij', 'low', tag('fork')],
      ['Mat gemist per partij', 'low', tag('missed_mate')],
    ],
    strategy: [
      ['Nauwkeurigheid in rustige zetten', '%', both(s => s.skills.strategy)],
      ['Partijen met rokade', '%', both(s => (s.skills.castled ? 100 : 0))],
      ['Gerokeerd op zet', 'low', both(s => s.skills.castled)],
    ],
    endgame: [
      ['Nauwkeurigheid in het eindspel', '%', both(s => s.skills.endgame)],
      ['Gewonnen eindspel ook gewonnen', '%', { me: convert('me'), opp: convert('opp') }],
    ],
  };
  const skills = Object.fromEntries(SKILLS.map(k => {
    const mine = rows.map(r => skillValue(r.me.skills, k)).filter(v => v !== null);
    const theirs = rows.map(r => skillValue(r.opp.skills, k)).filter(v => v !== null);
    if (mine.length < 3) return [k, { grade: null, n: mine.length, trend: null, parts: parts[k] }];
    const recent = mine.slice(-20);
    const spread = Math.max(sd([...mine, ...theirs]), k === 'tactics' ? 0.8 : 4);
    const against = theirs.length >= 5 ? mean(theirs) : fallback(k, ratingOf(rows[n - 1].a, rows[n - 1].a.playerColor)).mean;
    // een gemiddelde schommelt minder dan één partij, dus tellen kleinere verschillen al mee
    const z = ((mean(recent) - against) / spread) * 2.2;
    let trend = null;
    if (mine.length >= WINDOW * 2) {
      const d = (mean(mine.slice(-WINDOW)) - mean(mine.slice(-2 * WINDOW, -WINDOW))) / spread;
      trend = d > 0.3 ? 'up' : d < -0.3 ? 'down' : 'flat';
    }
    return [k, { grade: gradeOf(z), n: mine.length, trend, parts: parts[k] }];
  }));
  const ratings = rows.map(({ a, me }) => ({
    id: a.id, date: a.date, rating: ratingOf(a, a.playerColor), game: gameRating(me.accuracy, me.moves, ratingOf(a, a.playerColor), base),
  })).filter(x => x.game);
  return { n, skills, ratings, base };
}
const other = c => (c === 'w' ? 'b' : 'w');
