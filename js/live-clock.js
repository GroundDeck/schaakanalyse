// Schaakklok voor het live bord. De klok zelf is gewone data, zodat hij doorloopt als je de pagina herlaadt:
// { base (s), inc (s), left: { w, b } (ms), turn, since (tijdstip) of null als hij stilstaat, out: null of wie er door zijn tijd is }
const other = c => (c === 'w' ? 'b' : 'w');

export function newClock(minutes, inc) {
  const ms = minutes * 60000;
  return { base: minutes * 60, inc, left: { w: ms, b: ms }, turn: 'w', since: null, out: null };
}
export function timeLeft(k, color, now = Date.now()) {
  return Math.max(0, k.left[color] - (k.since && k.turn === color ? now - k.since : 0));
}
export function pauseClock(k, now = Date.now()) {
  if (!k.since) return;
  k.left[k.turn] = timeLeft(k, k.turn, now);
  k.since = null;
}
export function startClock(k, turn, now = Date.now()) {
  pauseClock(k, now);
  k.turn = turn;
  if (!k.out) k.since = now;
}
// Er zijn zetten bijgekomen (movers = wie ze deden) of afgegaan: de tijd van nu afboeken en de ander laten lopen
export function switchClock(k, turn, movers, now = Date.now()) {
  if (!k.since) { k.turn = turn; return; }
  pauseClock(k, now);
  for (const c of movers) k.left[c] += k.inc * 1000;
  k.turn = turn;
  k.since = now;
}
// Is er iemand door zijn tijd? Dan staat de klok stil. Geeft de kleur, of null.
export function checkFlag(k, now = Date.now()) {
  if (k.out || !k.since || timeLeft(k, k.turn, now) > 0) return null;
  k.out = k.turn;
  pauseClock(k, now);
  return k.out;
}
export const winnerOnTime = k => (k?.out ? other(k.out) : null);
export function clockText(ms) {
  const s = Math.ceil(ms / 1000);
  if (ms < 20000) return `0:${(Math.floor(ms / 100) / 10).toFixed(1).padStart(4, '0')}`;
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`;
}
