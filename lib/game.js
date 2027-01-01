// Partij inlezen (PGN) -> lijst van zetten met stellingen ervoor/erna. Werkt in Node en browser.
import { Chess } from '../vendor/chess.js';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const PIECE_NAME = { p: 'pion', n: 'paard', b: 'loper', r: 'toren', q: 'dame', k: 'koning' };
export const PIECE_PLURAL = { p: 'pionnen', n: 'paarden', b: 'lopers', r: 'torens', q: 'dames' };

export function fenKey(fen) { return fen.split(' ').slice(0, 4).join(' '); }

export function parseGame(pgn) {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const headers = chess.getHeaders ? chess.getHeaders() : chess.header();
  const history = chess.history({ verbose: true });
  const startFen = headers.FEN || START_FEN;

  // Klokstanden uit chess.com-commentaar {[%clk 0:09:58.5]}
  const movetext = pgn.replace(/^\s*\[[^\]]*\]\s*$/gm, '');
  const clocks = [...movetext.matchAll(/\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/g)]
    .map(m => (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]));

  return { ...buildGame(startFen, history, { clocks }), headers, pgn };
}

// Zetten afspelen vanaf een stelling -> { startFen, moves, states }. Een zet is alles wat chess.js als zet snapt
// ({ from, to, promotion }). states: remise-stellingen (pat, herhaling, te weinig materiaal), mat en schaak.
export function buildGame(startFen, list, { clocks = [] } = {}) {
  const chess = new Chess(startFen);
  const states = [stateOf(chess)];
  const moves = list.map(({ from, to, promotion }, i) => {
    const m = chess.move({ from, to, promotion });
    states.push(stateOf(chess));
    return {
      ply: i + 1,
      moveNo: parseInt(m.before.split(' ')[5], 10) || 1,
      color: m.color,
      san: m.san,
      uci: m.from + m.to + (m.promotion || ''),
      from: m.from,
      to: m.to,
      piece: m.piece,
      captured: m.captured || null,
      promotion: m.promotion || null,
      fenBefore: m.before,
      fenAfter: m.after,
      clock: clocks[i] ?? null,
    };
  });
  return { startFen, moves, states };
}

function stateOf(chess) {
  return {
    checkmate: chess.isCheckmate(),
    stalemate: chess.isStalemate(),
    insufficient: chess.isInsufficientMaterial(),
    threefold: chess.isThreefoldRepetition(),
    check: chess.inCheck(),
    legalMoves: chess.moves().length,
  };
}

export function material(fen) {
  const board = fen.split(' ')[0];
  const m = { w: 0, b: 0, wNP: 0, bNP: 0, queens: 0 };
  for (const ch of board) {
    const lower = ch.toLowerCase();
    if (!(lower in PIECE_VALUE)) continue;
    const color = ch === lower ? 'b' : 'w';
    m[color] += PIECE_VALUE[lower];
    if (lower !== 'p' && lower !== 'k') m[color + 'NP'] += PIECE_VALUE[lower];
    if (lower === 'q') m.queens++;
  }
  return m;
}

// Welke stukken heeft de ene kant meer dan de andere? { w: 'rp', b: 'n' }, van duur naar goedkoop; gelijke stukken vallen weg.
export function extraPieces(fen) {
  const board = fen.split(' ')[0];
  const count = ch => board.split(ch).length - 1;
  const out = { w: '', b: '' };
  for (const p of 'qrbnp') {
    const d = count(p.toUpperCase()) - count(p);
    out[d > 0 ? 'w' : 'b'] += p.repeat(Math.abs(d));
  }
  return out;
}

// UCI-zetten -> SAN vanaf een stelling (stopt bij een ongeldige zet)
export function pvToSan(fen, pv, max = 8) {
  const chess = new Chess(fen);
  const out = [];
  for (const u of pv.slice(0, max)) {
    try {
      const mv = chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      out.push(mv.san);
    } catch { break; }
  }
  return out;
}

// SAN-reeks netjes met zetnummers: "12. Nf3 Nc6 13. Bb5"
export function formatLine(fen, sans) {
  const parts = fen.split(' ');
  let moveNo = parseInt(parts[5] || '1', 10);
  let white = parts[1] === 'w';
  const out = [];
  sans.forEach((s, i) => {
    if (white) out.push(`${moveNo}. ${s}`);
    else { out.push(i === 0 ? `${moveNo}... ${s}` : s); moveNo++; }
    white = !white;
  });
  return out.join(' ');
}

export function gameResultInfo(headers) {
  return {
    white: headers.White, black: headers.Black,
    whiteElo: headers.WhiteElo, blackElo: headers.BlackElo,
    result: headers.Result, termination: headers.Termination,
    date: headers.UTCDate || headers.Date, timeControl: headers.TimeControl,
    eco: headers.ECO, link: headers.Link,
  };
}
