// Hoe eindigde de partij? Mat, pat, opgave, tijd, remise … en wie wint er. Zonder DOM (ook in Node).
import { DRAW } from './chesscom.js';

const DRAW_SUB = {
  stalemate: 'Pat: geen zet mogelijk, maar ook geen schaak', insufficient: 'Te weinig stukken om mat te geven',
  repetition: 'Drie keer dezelfde stelling', agreed: 'Afgesproken door beide spelers',
  timevsinsufficient: 'Tijd op, maar te weinig stukken om mat te geven', '50move': '50 zetten zonder slaan of pionzet',
};
const WIN_TITLE = { resigned: 'Opgegeven', timeout: 'Tijd op', abandoned: 'Partij verlaten' };

// Tekst van chess.com in de PGN ("Jan won by resignation", "Game drawn by repetition") -> dezelfde codes als de API
const TERMINATION = [
  [/insufficient/i, /time/i, 'timevsinsufficient'], [/insufficient/i, 'insufficient'], [/stalemate/i, 'stalemate'],
  [/repetition/i, 'repetition'], [/agree/i, 'agreed'], [/50/, '50move'],
  [/resign/i, 'resigned'], [/abandon/i, 'abandoned'], [/on time/i, 'timeout'],
];
function terminationCode(text) {
  for (const row of TERMINATION) if (row.slice(0, -1).every(re => re.test(text || ''))) return row[row.length - 1];
  return null;
}

// how: mate | resigned | timeout | abandoned | undefined (onbekend)
const win = (kind, winner, title, how = kind) => ({ kind, winner, title, sub: '', how });
const draw = code => ({ kind: 'draw', winner: null, title: 'Remise', sub: DRAW_SUB[code] || '' });

// Is het in deze stelling afgelopen? chess = een Chess-object. null = nee.
export function endOfPosition(chess) {
  if (chess.isCheckmate()) return win('mate', chess.turn() === 'w' ? 'b' : 'w', 'Schaakmat!');
  if (chess.isStalemate()) return draw('stalemate');
  if (chess.isInsufficientMaterial()) return draw('insufficient');
  if (chess.isThreefoldRepetition()) return draw('repetition');
  if (chess.isDraw()) return draw('50move');
  return null;
}

// Einde van een hele partij: eerst de slotstelling, anders de uitslag van chess.com of uit de PGN-kop.
// rec = { white: { result }, black: { result } }. null = de partij is niet afgelopen (of dat is onbekend).
export function endOfGame(chess, headers = {}, rec = {}) {
  const onBoard = endOfPosition(chess);
  if (onBoard && (onBoard.kind === 'mate' || chess.isStalemate())) return onBoard;
  const w = rec.white?.result;
  const b = rec.black?.result;
  const code = terminationCode(headers.Termination);
  if (headers.Result === '1/2-1/2' || DRAW.includes(w) || DRAW.includes(b)) return draw(DRAW.includes(w) ? w : DRAW.includes(b) ? b : code);
  const winner = w === 'win' || headers.Result === '1-0' ? 'w' : b === 'win' || headers.Result === '0-1' ? 'b' : null;
  if (!winner) return onBoard;
  const how = (winner === 'w' ? b : w) || code;
  return win('win', winner, WIN_TITLE[how] || WIN_TITLE[code] || 'Partij afgelopen', WIN_TITLE[how] ? how : code);
}
