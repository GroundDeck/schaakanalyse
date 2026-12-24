// Partijen van het live bord bewaren: de partij waar je mee bezig bent, en alle eerdere.
// Alles staat alleen in deze browser (localStorage) en gaat mee in de back-up.
import { START_FEN, buildGame } from '../lib/game.js';

const KEY = 'sa.live';
const LIST = 'sa.liveGames';
const MAX = 300;

const uciMove = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const newId = () => Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { console.warn('Live partij bewaren', e); } };
const playable = g => { try { buildGame(g.startFen, g.ucis.map(uciMove)); return true; } catch { return false; } };

// positions: stelling (FEN) -> engine-lijnen. mode: 'watch' = meekijken met analyse; 'play' = zelf spelen, de analyse blijft
// verborgen tot na afloop. names: ingevulde spelersnamen. clock: zie live-clock.js. review: id van de volledige analyse.
export function freshGame(over = {}) {
  return { startFen: START_FEN, ucis: [], skip: 0, orientation: 'white', mode: 'watch', positions: {}, names: { w: '', b: '' }, clock: null, review: null, result: '*', date: Date.now(), ...over, id: newId() };
}
export function loadGame() {
  const old = read(KEY);
  if (!old) return freshGame();
  const g = { ...freshGame(), ...old, id: old.id || newId() };
  return playable(g) ? g : freshGame(); // onleesbaar? dan opnieuw beginnen
}

export const savedGames = () => read(LIST) || [];
export function saveGame(g) {
  write(KEY, g);
  if (!g.ucis.length) return;
  const { positions, clock, mode, ...keep } = g; // de engine-lijnen zijn groot en zo weer uitgerekend
  write(LIST, [keep, ...savedGames().filter(x => x.id !== g.id)].sort((a, b) => b.date - a.date).slice(0, MAX));
}
export const removeGame = id => write(LIST, savedGames().filter(g => g.id !== id));
// Een bewaarde partij weer op het live bord zetten
export function openSaved(id) {
  const current = read(KEY);
  if (current?.id === id) return true;
  const g = savedGames().find(x => x.id === id);
  if (!g || !playable(g)) return false;
  write(KEY, { ...freshGame(), ...g });
  return true;
}
export const gameOfReview = reviewId => savedGames().find(g => g.review === reviewId) || null;

// Back-up terugzetten: partijen erbij, wat er al staat blijft
export function mergeSaved(list) {
  if (!Array.isArray(list)) return;
  const have = savedGames();
  const ids = new Set(have.map(g => g.id));
  const extra = list.filter(g => g?.id && !ids.has(g.id) && Array.isArray(g.ucis) && playable(g)).map(g => ({ ...freshGame(), ...g }));
  write(LIST, [...have, ...extra].sort((a, b) => b.date - a.date).slice(0, MAX));
}
