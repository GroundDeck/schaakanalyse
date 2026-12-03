// Training: oefenstof uit je eigen partijen + basiseindspelen, en welke oefening je nu het meest helpt.
// Werkt in Node en browser (geen DOM).
import { Chess } from '../vendor/chess.js';
import { parseGame, material } from './game.js';
import { fenAt } from './review.js';

export const MODULES = [
  {
    id: 'kq', kind: 'endgame', piece: 'q', icon: '♕', title: 'Mat met dame', sub: 'Koning + dame tegen koning',
    desc: 'De vaste methode om mat te geven met je dame, zonder per ongeluk pat te zetten. De computer verdedigt zo goed mogelijk.',
    tips: [
      '<b>Maak de doos kleiner.</b> Zet je dame een paardsprong van de andere koning af en volg hem zo. Zijn ruimte wordt steeds kleiner.',
      '<b>Aan de rand? Stop met de dame.</b> Heeft de koning nog maar 2 velden aan de rand, breng dan eerst je eigen koning dichterbij.',
      '<b>Mat:</b> dame vlak voor de koning, gedekt door je eigen koning. Of de dame langs de hele rand, terwijl je koning de ontsnapping blokkeert.',
      '<b>Pat-check vóór elke zet:</b> heeft de andere koning na mijn zet nog een veld? Zo niet en hij staat niet schaak, dan is het pat (remise)!',
    ],
  },
  {
    id: 'kr', kind: 'endgame', piece: 'r', icon: '♖', title: 'Mat met toren', sub: 'Koning + toren tegen koning',
    desc: 'Lastiger dan met een dame: je koning en toren moeten samenwerken. Een klassieker die je één keer goed moet leren.',
    tips: [
      '<b>Samenwerken:</b> de toren alleen kan geen mat geven, je koning moet meehelpen.',
      '<b>Koning tegenover koning:</b> staan de koningen recht tegenover elkaar (één veld ertussen)? Geef dan schaak met de toren langs die lijn: de koning moet een rij terug.',
      '<b>Wachtzet:</b> staan ze niet tegenover elkaar, doe dan een rustige torenzet op dezelfde lijn, ver weg van de andere koning.',
      '<b>Pas op je toren:</b> houd hem ver van de andere koning of gedekt door je eigen koning. En let op pat!',
    ],
  },
  {
    id: 'mate', kind: 'puzzle', icon: '#', title: 'Mat zien', sub: 'Mat in 1 of 2 uit je eigen partijen',
    desc: 'Stellingen uit jouw partijen waarin iemand mat kon geven. Vind de matzet. Kijk eerst naar alle schaakzetten!',
  },
  {
    id: 'free', kind: 'puzzle', icon: '+', title: 'Gratis stukken pakken', sub: 'Je tegenstander liet iets hangen',
    desc: 'Momenten waarop je tegenstander net een stuk liet hangen. Zie jij wat je kunt winnen? Begin met: wat kan ik slaan?',
  },
  {
    id: 'safe', kind: 'puzzle', icon: '!', title: 'Blundercheck', sub: 'Vind een zet die niets weggeeft',
    desc: 'Stellingen waarin je in de partij een stuk liet hangen. Vind een zet waarbij alles veilig blijft.',
  },
  {
    id: 'convert', kind: 'convert', icon: '★', title: 'Gewonnen stelling afmaken', sub: 'Speel door tot mat',
    desc: 'Stellingen uit jouw partijen waarin je ruim gewonnen stond. Maak het af tegen de computer: mat geven, niets weggeven, geen pat.',
  },
];
export const moduleById = id => MODULES.find(m => m.id === id);

// "+5.2" / "-M3" / "M2" -> { cp } | { mate } (wit-perspectief); eindstanden -> null
export function parseEvalStr(s) {
  if (!s || /^(1-0|0-1|½-½)$/.test(s)) return null;
  const mm = /^(-?)M(\d+)$/.exec(s);
  if (mm) return { mate: (mm[1] ? -1 : 1) * parseInt(mm[2], 10) };
  const v = parseFloat(s);
  return Number.isFinite(v) ? { cp: Math.round(v * 100) } : null;
}
const forColor = (ev, c) => (ev ? (ev.mate !== undefined ? { mate: c === 'w' ? ev.mate : -ev.mate } : { cp: c === 'w' ? ev.cp : -ev.cp }) : null);
const winning = ev => !!ev && (ev.mate !== undefined ? ev.mate > 0 : ev.cp >= 500);

const nonPawn = (fen, c) => {
  const m = material(fen);
  return c === 'w' ? m.wNP : m.bNP;
};

// Haal oefenstellingen uit volledige analyses (met pgn + positions + review).
export function buildPuzzles(analyses) {
  const acc = newCollector();
  for (const a of analyses) collect(a, acc);
  return finish(acc);
}
// Zelfde, maar geeft de browser tussendoor lucht (±30 ms per partij)
export async function buildPuzzlesAsync(analyses, onProgress = null) {
  const acc = newCollector();
  for (let i = 0; i < analyses.length; i++) {
    collect(analyses[i], acc);
    if (i % 4 === 3) { onProgress?.(i + 1, analyses.length); await new Promise(r => setTimeout(r, 0)); }
  }
  return finish(acc);
}
function newCollector() {
  const out = { mate: [], free: [], safe: [], convert: [] };
  const seen = new Set();
  const add = (list, p) => {
    const key = `${list}|${p.fen.split(' ').slice(0, 4).join(' ')}`;
    if (seen.has(key)) return;
    seen.add(key);
    out[list].push(p);
  };
  return { out, add };
}
function finish({ out }) {
  // Eigen kant eerst bij mat-puzzels, en gemiste winst eerst bij afmaken
  out.mate.sort((x, y) => (y.mine - x.mine) || (x.n - y.n));
  out.convert.sort((x, y) => (y.notWon - x.notWon));
  return out;
}
function collect(a, { add }) {
  {
    if (!a?.pgn || !a.positions || !a.review?.moves) return;
    if (a.pgn.includes('Oefenpartij tegen de computer')) return;
    let game;
    try { game = parseGame(a.pgn); } catch { return; }
    const pc = a.playerColor || null;
    const opponent = pc === 'w' ? a.black?.name : pc === 'b' ? a.white?.name : null;
    const n = game.moves.length;
    const meta = idx => ({
      gameId: a.id, idx, date: a.date || null, opponent,
      prev: idx > 0 ? { from: game.moves[idx - 1].from, to: game.moves[idx - 1].to, san: game.moves[idx - 1].san } : null,
    });
    // Mat in 1 of 2 voor de speler die aan zet is (beide kanten: meer oefenstof)
    for (let i = 0; i < n; i++) {
      const best = a.positions[i]?.lines?.[0];
      if (!best || best.mate === undefined) continue;
      const fen = fenAt(game, i);
      const stm = fen.split(' ')[1];
      const k = stm === 'w' ? best.mate : -best.mate;
      if (k < 1 || k > 2) continue;
      add('mate', { id: `${a.id}:${i}:mate`, module: 'mate', fen, n: k, solution: best.pv.slice(0, k * 2 - 1), mine: stm === pc, playedSan: game.moves[i].san, ...meta(i) });
    }
    if (!pc) return;
    const rm = a.review.moves;
    for (const m of rm) {
      const tags = m.tags || [];
      // Tegenstander laat iets hangen -> jij aan zet, pak het
      if (m.c !== pc && tags.some(t => t === 'hangs_piece' || t === 'loses_material') && ['mistake', 'blunder'].includes(m.cls) && m.ply < n) {
        const j = m.ply;
        const lines = a.positions[j]?.lines || [];
        if (lines.length && lines[0].mate === undefined) {
          const next = rm[j];
          add('free', { id: `${a.id}:${j}:free`, module: 'free', fen: fenAt(game, j), lines, tookIt: next ? ['best', 'excellent', 'good', 'great'].includes(next.cls) : null, playedSan: next?.san || null, ...meta(j) });
        }
      }
      // Jij liet iets hangen -> vind een veilige zet
      if (m.c === pc && tags.some(t => t === 'hangs_piece' || t === 'loses_material' || t === 'fork') && ['mistake', 'blunder'].includes(m.cls)) {
        const i = m.ply - 1;
        const lines = a.positions[i]?.lines || [];
        if (lines.length) add('safe', { id: `${a.id}:${i}:safe`, module: 'safe', fen: fenAt(game, i), lines, playedSan: m.san, playedUci: game.moves[i].uci, ...meta(i) });
      }
    }
    // Gewonnen eindspel dat afgemaakt moet worden (max. 1 per partij, liefst uit partijen die je niet won)
    for (const m of rm) {
      if (m.c === pc || m.ply < 30 || m.ply >= n) continue;
      const ev = forColor(parseEvalStr(m.eval), pc);
      if (!winning(ev)) continue;
      const fen = fenAt(game, m.ply);
      if (nonPawn(fen, pc === 'w' ? 'b' : 'w') > 5) continue; // tegenstander heeft hooguit nog een toren
      if (new Chess(fen).isGameOver()) continue;
      add('convert', { id: `${a.id}:${m.ply}:convert`, module: 'convert', fen, notWon: a.outcome !== 'win', outcome: a.outcome, ...meta(m.ply) });
      break;
    }
  }
}

// Statistieken over je laatste partijen -> welke oefening helpt het meest?
// progress: { [moduleId]: { solves: [timestamps] } }
export function recommend(analyses, progress = {}, { last = 40 } = {}) {
  const games = analyses
    .filter(a => a.playerColor && ['win', 'loss', 'draw'].includes(a.outcome) && !(a.pgn || '').includes('Oefenpartij'))
    .sort((x, y) => (x.date || '').localeCompare(y.date || ''))
    .slice(-last);
  const n = games.length;
  const tagsOf = a => a.tags || a.review?.summary?.[a.playerColor]?.tags || {};
  const t = k => games.reduce((s, a) => s + (tagsOf(a)[k] || 0), 0);
  let notWon = 0;
  for (const a of games) {
    if (a.outcome === 'win' || !a.review?.moves) continue;
    if (a.review.moves.some(m => m.c !== a.playerColor && winning(forColor(parseEvalStr(m.eval), a.playerColor)))) notWon++;
  }
  const stale = t('stalemate_blunder') + t('repetition_while_winning') + t('insufficient_while_winning');
  const hangs = t('hangs_piece') + t('loses_material');
  const missedMat = t('missed_material');
  const missedMate = t('missed_mate');
  const allowedMate = t('allowed_mate');
  const per = x => (n ? (x / n).toFixed(1).replace('.', ',') : '0');
  const inLast = n === 1 ? 'in je laatste partij' : `in je laatste ${n} partijen`;
  const now = Date.now();
  const recentSolves = id => (progress[id]?.solves || []).filter(ts => now - ts < 7 * 864e5).length;
  const recs = [
    { id: 'kq', ratio: n ? (stale / n) / 0.02 + (notWon / n) / 0.2 : 0.5,
      reason: stale ? `Je zette ${stale}× pat of remise terwijl je gewonnen stond (${inLast}). Met deze methode gebeurt dat niet meer.` : 'Een basistechniek die elke schaker moet kennen.' },
    { id: 'kr', ratio: n ? ((stale / n) / 0.02 + (notWon / n) / 0.2) * 0.75 : 0.4,
      reason: 'Het tweede basismat. Ook handig om pat te leren voorkomen.' },
    { id: 'safe', ratio: n ? (hangs / n) / 0.8 : 0.3,
      reason: `Je liet gemiddeld ${per(hangs)}× per partij een stuk hangen. Doel: minder dan 0,8.` },
    { id: 'free', ratio: n ? (missedMat / n) / 0.5 : 0.3,
      reason: `Je liet ${missedMat}× gratis materiaal liggen (${per(missedMat)} per partij).` },
    { id: 'mate', ratio: n ? ((missedMate + allowedMate) / n) / 0.4 : 0.3,
      reason: `${missedMate}× mat gemist en ${allowedMate}× mat toegestaan ${inLast}.` },
    { id: 'convert', ratio: n ? (notWon / n) / 0.15 : 0.2,
      reason: notWon ? (n === 1 ? 'In je laatste partij stond je gewonnen, maar won je niet.' : `In ${notWon} van je laatste ${n} partijen stond je gewonnen, maar won je niet.`) : 'Oefen het afmaken van een gewonnen stelling.' },
  ];
  // Wie deze week al veel oefende op een onderdeel, krijgt de volgende aanbevolen
  for (const r of recs) r.score = r.ratio / (1 + recentSolves(r.id) / 12);
  recs.sort((x, y) => y.score - x.score);
  return { games: n, recs };
}

// Willekeurige beginstelling voor koning + dame/toren tegen koning (wit aan zet, zwarte koning in het midden).
export function randomEndgame(piece = 'q', rand = Math.random) {
  const sq = () => 'abcdefgh'[Math.floor(rand() * 8)] + (1 + Math.floor(rand() * 8));
  const fr = s => [s.charCodeAt(0) - 97, parseInt(s[1], 10) - 1];
  for (let t = 0; t < 2000; t++) {
    const wk = sq(); const bk = sq(); const wp = sq();
    if (new Set([wk, bk, wp]).size < 3) continue;
    const [bf, br] = fr(bk);
    if (bf < 2 || bf > 5 || br < 2 || br > 5) continue; // zwarte koning in het midden: echte oefening
    const [kf, kr] = fr(wk);
    if (Math.abs(kf - bf) <= 2 && Math.abs(kr - br) <= 2) continue; // koningen niet te dicht bij elkaar
    const pieces = { [wk]: 'K', [bk]: 'k', [wp]: piece.toUpperCase() };
    let ok;
    try {
      // zwart staat niet schaak en kan niets slaan; wit kan een zet doen
      const asBlack = new Chess(boardFen(pieces, 'b'));
      ok = !asBlack.inCheck() && !asBlack.moves({ verbose: true }).some(m => m.captured);
      const c = new Chess(boardFen(pieces, 'w'));
      ok = ok && !c.isGameOver();
    } catch { ok = false; }
    if (ok) return boardFen(pieces, 'w');
  }
  return piece === 'q' ? '8/8/8/3k4/8/8/8/Q3K3 w - - 0 1' : '8/8/8/3k4/8/8/8/R3K3 w - - 0 1';
}

function boardFen(pieces, turn) {
  const rows = [];
  for (let r = 8; r >= 1; r--) {
    let row = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = pieces['abcdefgh'[f] + r];
      if (p) { if (empty) row += empty; empty = 0; row += p; } else empty++;
    }
    if (empty) row += empty;
    rows.push(row);
  }
  return `${rows.join('/')} ${turn} - - 0 1`;
}

// Velden waar de koning van `color` heen kan (voor de pat-waarschuwing)
export function kingMoves(fen, color) {
  const parts = fen.split(' ');
  parts[1] = color;
  parts[3] = '-';
  try {
    const c = new Chess(parts.join(' '));
    return c.moves({ verbose: true }).filter(m => m.piece === 'k').map(m => m.to);
  } catch { return []; }
}
