// Oefenpartijen tegen de computer: afloop in woorden, en de partij openen als analyse.
import { Chess } from '../vendor/chess.js';
import { START_FEN } from '../lib/game.js';
import * as store from './store.js';

export const PRACTICE_EVENT = 'Oefenpartij tegen de computer';

export function playOverText(chess, userColor) {
  if (chess.isCheckmate()) return chess.turn() === userColor ? 'Schaakmat: de computer wint.' : 'Schaakmat: jij wint! Goed gedaan.';
  if (chess.isStalemate()) return 'Pat: remise. De speler aan zet kan geen zet doen, maar staat niet schaak.';
  if (chess.isInsufficientMaterial()) return 'Remise: te weinig materiaal om mat te geven.';
  if (chess.isThreefoldRepetition()) return 'Remise door herhaling van zetten.';
  if (chess.isDraw()) return 'Remise (50 zetten zonder slaan of pionzet).';
  return null;
}

// Maakt een PGN van de partij en opent die op de reviewpagina. moves: [{ from, to, promotion }], level uit lib/bot.js
export function openPractice({ startFen, moves, userColor, level }) {
  const c = new Chess(startFen);
  for (const { from, to, promotion } of moves) c.move({ from, to, promotion });
  const me = store.setting('user') || 'Jij'; // pgnToRecord herkent 'Jij' ook als jouw kant
  const bot = `Computer ${level.label}`;
  const d = new Date();
  c.setHeader('Event', PRACTICE_EVENT);
  c.setHeader('Date', `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`);
  c.setHeader('White', userColor === 'w' ? me : bot);
  c.setHeader('Black', userColor === 'b' ? me : bot);
  c.setHeader('Result', c.isCheckmate() ? (c.turn() === 'w' ? '0-1' : '1-0') : c.isDraw() ? '1/2-1/2' : '*');
  if (startFen !== START_FEN) { c.setHeader('SetUp', '1'); c.setHeader('FEN', startFen); }
  const pgn = c.pgn();
  const rec = store.pgnToRecord(pgn);
  sessionStorage.setItem('pgn:' + rec.id, pgn);
  location.hash = `#/game/${rec.id}`;
}
