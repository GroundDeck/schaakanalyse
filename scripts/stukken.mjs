// Tekent de eigen stukkenset "Schaakanalyse" (eigen ontwerp) en de bijpassende icoontjes voor in de tekst.
// Gebruik: node scripts/stukken.mjs  ->  css/pieces-eigen.css en js/piece-icons.js
import { writeFileSync } from 'node:fs';

const rect = (x, y, w, h, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const ball = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const foot = (x = 23, h = 11) => rect(x, 91 - h, 100 - 2 * x, h, 4.5);

// Elk stuk heeft een eigen omtrek en hoogte, zodat je ze ook klein uit elkaar houdt: lage pion, brede toren met kantelen,
// smalle loper met snede, dame met spitse kroon, koning als hoogste met kruis.
// parts = losse vormen (samen de omtrek), line = detail in lijnkleur, dot = oog
const P = {
  pawn: { parts: [ball(50, 39, 11.5), 'M44.5 52H55.5C56 65 63 71 66 82H34C37 71 44 65 44.5 52z', rect(38, 49, 24, 6.5, 3.2), foot(28)] },
  rook: {
    parts: ['M38 40H62L65 74H35z', 'M27 21a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v7h7v-7a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v7h7v-7a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v14L66 43H34L27 35z', rect(30, 71, 40, 9, 3), foot(23)],
    line: ['M37 43.5H63'],
  },
  bishop: {
    parts: [ball(50, 12.5, 5), 'M50 17C60 26 65.5 35 64.5 44C63.5 51 60 55 56 59H44C40 55 36.5 51 35.5 44C34.5 35 40 26 50 17z', 'M45 62H55C55 72 63 76 67 82H33C37 76 45 72 45 62z', rect(36, 58, 28, 6.5, 3.2), foot(24)],
    slit: ['M57 28.5L50 39'],
  },
  queen: {
    parts: [ball(13, 32, 4.8), ball(31, 20.5, 4.8), ball(50, 15.5, 4.8), ball(69, 20.5, 4.8), ball(87, 32, 4.8), 'M13 33L32 64H68L87 33L70 49L69 22L57 46L50 17L43 46L31 22L30 49z', 'M37 64H63C62 73 67 77 71 82H29C33 77 38 73 37 64z', rect(32, 61, 36, 6.5, 3.2), foot(22)],
  },
  king: {
    parts: ['M46.8 4h6.4v7h7v6.4h-7v13h-6.4v-13h-7V11h7z', 'M50 39C53 28 80 27 80 44.5C80 53 72 57 68 65H32C28 57 20 53 20 44.5C20 27 47 28 50 39z', 'M34 65H66C65 73 69 77 73 82H27C31 77 35 73 34 65z', rect(29, 62, 42, 6.5, 3.2), foot(21)],
    line: ['M50 41V60'],
  },
  knight: {
    parts: ['M39 11C43 13 46 15.5 48 18.5C66 20 77 34 76 54C75.5 66 72 74 70 82H31C31 69 41 63 46.5 53C42 54.5 38 55 35 59C32 63 26 64 22.5 59.5C19 55 20.5 50.5 24 46C28 40.5 30 35.5 32 29.5C33.5 25.5 35.5 23 38 21z', foot(24)],
    line: ['M58 27C67 34 69.5 45 67.5 60'], dot: [ball(42.5, 34, 3)],
  },
};
const COLORS = {
  white: { edge: '#4a4642', fill: '#fbfaf8', shade: '#d6d3ce', line: '#8b8680', dot: '#4a4643' },
  black: { edge: '#1f1c1a', fill: '#57534f', shade: '#3d3936', line: '#8d8780', dot: '#f4f1ec' },
};

const EDGE = 4.4; // dikte van de rand (de helft valt buiten de vorm)

function svg(name, color) {
  const p = P[name];
  const c = COLORS[color];
  const each = attrs => p.parts.map(d => `<path d="${d}"${attrs}/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><clipPath id="c">${each('')}</clipPath>`
    + `<g fill="${c.edge}" stroke="${c.edge}" stroke-width="${EDGE}" stroke-linejoin="round">${each('')}</g>`
    + `<g fill="${c.shade}">${each('')}</g><g clip-path="url(#c)"><g fill="${c.fill}" transform="translate(-4 -1.5)">${each('')}</g></g>`
    + (p.line || []).map(l => `<path d="${l}" fill="none" stroke="${c.line}" stroke-width="2.6" stroke-linecap="round"/>`).join('')
    + (p.slit || []).map(l => `<path d="${l}" fill="none" stroke="${c.edge}" stroke-width="4" stroke-linecap="round"/>`).join('')
    + (p.dot || []).map(l => `<path d="${l}" fill="${c.dot}"/>`).join('') + '</svg>';
}

let css = '/* Eigen stukkenset. Gegenereerd door scripts/stukken.mjs; niet met de hand wijzigen. */\n';
for (const color of ['white', 'black']) {
  for (const name of Object.keys(P)) {
    css += `.pieces-eigen .cg-wrap piece.${name}.${color} { background-image: url('data:image/svg+xml;base64,${Buffer.from(svg(name, color)).toString('base64')}'); }\n`;
  }
}
writeFileSync(new URL('../css/pieces-eigen.css', import.meta.url), css);

// Icoontjes in de tekst: één kleur (die van de tekst), details uitgespaard met een masker.
const LET = { king: 'k', queen: 'q', rook: 'r', bishop: 'b', knight: 'n', pawn: 'p' };
const symbols = Object.entries(P).map(([name, p]) => {
  const cut = [...(p.slit || []).map(l => `<path d="${l}" fill="none" stroke="#000" stroke-width="6" stroke-linecap="round"/>`), ...(p.dot || []).map(() => `<circle cx="42.5" cy="34" r="4.5"/>`)].join('');
  const mask = cut ? `<mask id="pcm-${LET[name]}" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><path fill="#fff" d="M0 0H100V100H0z"/>${cut}</mask>` : '';
  return `<symbol id="pc-${LET[name]}" viewBox="9 3 82 92">${mask}<g${cut ? ` mask="url(#pcm-${LET[name]})"` : ''} stroke="currentColor" stroke-width="2">${p.parts.map(d => `<path d="${d}"/>`).join('')}</g></symbol>`;
}).join('');
writeFileSync(new URL('../js/piece-icons.js', import.meta.url), `// Stukicoontjes voor in de tekst. Gegenereerd door scripts/stukken.mjs; niet met de hand wijzigen.
export const PIECE_SYMBOLS = '${symbols}';
`);
