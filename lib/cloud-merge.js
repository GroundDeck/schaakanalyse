// Voortgang van meerdere apparaten samenvoegen. Werkt in Node en browser (geen DOM).
// base = de stand waar dit apparaat vanaf werkte, local = de stand hier nu, remote = de stand in de cloud. Zo tellen we alleen op
// wat hier sinds base bij kwam, en gaat er niets verloren of dubbel als je op twee apparaten hebt geoefend.
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const arr = v => (Array.isArray(v) ? v : []);
const num = v => (Number.isFinite(v) ? v : 0);
export const sameJson = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const count = (b, l, r) => Math.max(0, num(r) + num(l) - num(b));
const added = (b, l, r) => { const had = new Set([...arr(b), ...arr(r)]); return [...arr(r), ...arr(l).filter(x => !had.has(x))]; };
// Per sleutel: alleen hier veranderd = hier, alleen daar = daar, allebei = both(base, local, remote)
function each(b, l, r, both) {
  const [B, L, R] = [obj(b), obj(l), obj(r)];
  const out = {};
  for (const k of new Set([...Object.keys(R), ...Object.keys(L)])) {
    const v = L[k] === undefined || sameJson(L[k], B[k]) ? R[k] : R[k] === undefined && B[k] === undefined ? L[k] : both(B[k], L[k], R[k], k);
    if (v !== undefined) out[k] = v;
  }
  return out;
}
const counts = (b, l, r) => each(b, l, r, count);
const most = (b, l, r) => Math.max(num(l), num(r));

const MERGE = {
  // { modules: { id: { solves: [tijden], tries, best, ... } }, solved: { puzzel: tijd } }
  training: (b, l, r) => each(b, l, r, (x, y, z, key) => {
    if (key === 'solved') return each(x, y, z, most);
    if (key !== 'modules') return y;
    return each(x, y, z, (p, q, s) => each(p, q, s, (i, j, k, f) => {
      if (f === 'solves') return added(i, j, k).sort((m, n) => m - n).slice(-200);
      if (f === 'best') return k ? Math.min(j, k) : j;
      return typeof j === 'number' ? count(i, j, k) : j;
    }));
  }),
  // { day, ids, ok, days: { dag: aantal } }: zie lib/daily.js
  daily: (b, l, r) => {
    const [B, L, R] = [obj(b), obj(l), obj(r)];
    const days = counts(B.days, L.days, R.days);
    const day = [L.day, R.day].filter(Boolean).sort().at(-1);
    if (!day) return null;
    const of = (s, k) => (s.day === day ? arr(s[k]) : []);
    const from = Math.min(of(B, 'ids').length, of(L, 'ids').length);
    const ids = [...of(R, 'ids'), ...of(L, 'ids').slice(from)];
    const ok = [...of(R, 'ok'), ...of(L, 'ok').slice(from)];
    if (ids.length) days[day] = ids.length; else delete days[day];
    return { day, ids, ok, days };
  },
  // { rating, n, seen, themes: { thema: [goed, totaal] }, best: { minuten: aantal } }
  puzzles: (b, l, r) => {
    const [B, L, R] = [obj(b), obj(l), obj(r)];
    const more = num(L.n) > num(R.n) ? L : R; // nog nooit samengevoegd: de rating waar de meeste puzzels achter zitten
    const rating = b && r ? num(R.rating) + num(L.rating) - num(B.rating) : more.rating;
    return {
      ...L, ...R, n: count(B.n, L.n, R.n), rating,
      seen: added(B.seen, L.seen, R.seen).slice(-1500),
      themes: each(B.themes, L.themes, R.themes, (x, y, z) => [0, 1].map(i => count(x?.[i], y?.[i], z?.[i]))),
      best: each(B.best, L.best, R.best, most),
    };
  },
  // { lijn: { box, due, n, last } }: de laatst geoefende stand telt
  openings: (b, l, r) => each(b, l, r, (x, y, z) => (!z || y.last > z.last || (y.last === z.last && y.n >= z.n) ? y : z)),
  gamesDone: (b, l, r) => added(b, l, r).slice(-60),
};
export const DOCS = Object.keys(MERGE);

export function mergeDoc(key, base, local, remote) {
  if (sameJson(local, base)) return remote ?? null; // hier niets veranderd (of hier hoort het bij een ander account)
  if (local == null) return remote ?? null;
  return MERGE[key](base, local, remote);
}
