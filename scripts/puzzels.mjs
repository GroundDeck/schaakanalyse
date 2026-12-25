// Maakt data/puzzles.json uit de open puzzeldatabase van Lichess (https://database.lichess.org/#puzzles, CC0).
// Gebruik: zstdcat lichess_db_puzzle.csv.zst | node scripts/puzzels.mjs
// Kiest per thema en per niveau goede, veel gespeelde puzzels. Een puzzel telt mee voor al zijn thema's.
import fs from 'node:fs';
import readline from 'node:readline';

const THEMES = ['fork', 'pin', 'skewer', 'discoveredAttack', 'hangingPiece', 'trappedPiece', 'mateIn1', 'mateIn2', 'backRankMate', 'deflection', 'sacrifice', 'defensiveMove', 'promotion', 'endgame'];
const BAND = 200; // puzzels per 200 ratingpunten
const MIN = 400;
const MAX = 2400;
const PER_CELL = 60;

const count = new Map();
const out = [];
let rows = 0;
for await (const line of readline.createInterface({ input: process.stdin })) {
  const [id, fen, moves, rating, deviation, popularity, plays, themes] = line.split(',');
  if (id === 'PuzzleId' || !themes) continue;
  rows++;
  const r = +rating;
  if (r < MIN - 100 || r >= MAX || +deviation > 100 || +popularity < 88 || +plays < 300) continue;
  if (moves.split(' ').length > 8) continue; // hoogstens vier eigen zetten
  const mine = themes.split(' ').filter(t => THEMES.includes(t));
  const band = Math.max(0, Math.floor((r - MIN) / BAND));
  const open = mine.filter(t => (count.get(`${t}|${band}`) || 0) < PER_CELL);
  if (!open.length) continue;
  for (const t of mine) count.set(`${t}|${band}`, (count.get(`${t}|${band}`) || 0) + 1);
  out.push([id, fen, moves, r, mine.map(t => THEMES.indexOf(t))]);
}
if (out.length < 1000) throw new Error(`Te weinig puzzels (${out.length} uit ${rows} regels)`);
out.sort((a, b) => a[3] - b[3]);
const head = JSON.stringify({ source: 'Lichess open database (CC0)', themes: THEMES });
fs.writeFileSync('data/puzzles.json', `${head.slice(0, -1)},"puzzles":[\n${out.map(p => JSON.stringify(p)).join(',\n')}\n]}\n`);
console.log(`${out.length} puzzels uit ${rows} regels`);
for (const t of THEMES) console.log(t, Array.from({ length: (MAX - MIN) / BAND }, (_, b) => count.get(`${t}|${b}`) || 0).join(' '));
