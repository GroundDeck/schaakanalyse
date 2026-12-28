// Tekent de eigen stukkenset "Schaakanalyse" (eigen ontwerp) en de bijpassende icoontjes voor in de tekst.
// Gebruik: node scripts/stukken.mjs  ->  css/pieces-eigen.css en js/piece-icons.js
import { writeFileSync } from 'node:fs';

const rect = (x, y, w, h, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const ball = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const foot = (x = 23) => rect(x, 79, 100 - 2 * x, 12, 5);

// parts = losse vormen (samen de omtrek), line = detail in lijnkleur, hole = uitsparing in het tekst-icoon
const P = {
  pawn: { parts: [ball(50, 34, 14.5), 'M42 46H58C58 62 66 68 70 80H30C34 68 42 62 42 46z', rect(35, 45, 30, 8, 4), foot(25)] },
  rook: { parts: ['M36 38H64L68 80H32z', 'M27 19a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6h6v-6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v6h6v-6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18a5 5 0 0 1-5 5H32a5 5 0 0 1-5-5z', foot()], line: ['M36 50H64'] },
  bishop: {
    parts: [ball(50, 13.5, 5.5), 'M50 18C62 26 69 36 68 46C67 54 62 58 58 60H42C38 58 33 54 32 46C31 36 38 26 50 18z', 'M43 62H57C57 72 66 74 70 80H30C34 74 43 72 43 62z', rect(35, 58, 30, 8, 4), foot()],
    line: ['M57 30L49 42'],
  },
  queen: {
    parts: [ball(17, 31, 5.5), ball(33, 21, 5.5), ball(50, 16.5, 5.5), ball(67, 21, 5.5), ball(83, 31, 5.5), 'M17 32L31 62H69L83 32L69 45L67 22L56 43L50 18L44 43L33 22L31 45z', 'M34 62H66C65 71 69 75 72 80H28C31 75 35 71 34 62z', rect(29, 60, 42, 8, 4), foot(22)],
  },
  king: {
    parts: ['M46.5 6h7v7h7v7h-7v12h-7V20h-7v-7h7z', 'M50 37C55 26 82 25 82 45C82 54 74 59 71 66H29C26 59 18 54 18 45C18 25 45 26 50 37z', 'M31 66H69C68 73 70 76 73 80H27C30 76 32 73 31 66z', rect(27, 63, 46, 8, 4), foot(22)],
  },
  knight: {
    parts: ['M37 10C42 11 46 14 48 17C67 18 78 33 77 54C76.500 66 73 74 71 81H29C29 68 39 63 45 53C41 54 38 55 35 59C32 63 25 64 21.500 59.500C18 55 19.500 50 23 45.500C27 40 29 35 31 29C32.500 25 35 22 37 20z', foot()],
    line: ['M62 30C68 37 70 46 69 58'], dot: [ball(42, 33, 3.2)],
  },
};
const COLORS = {
  white: { edge: '#5d5955', fill: '#fbfaf8', shade: '#d6d3ce', line: '#8b8680', dot: '#4a4643' },
  black: { edge: '#2b2826', fill: '#5f5b57', shade: '#45413e', line: '#2f2b29', dot: '#f4f1ec' },
};

function svg(name, color) {
  const p = P[name];
  const c = COLORS[color];
  const each = attrs => p.parts.map(d => `<path d="${d}"${attrs}/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><clipPath id="c">${each('')}</clipPath>`
    + `<g fill="${c.edge}" stroke="${c.edge}" stroke-width="6" stroke-linejoin="round">${each('')}</g>`
    + `<g fill="${c.shade}">${each('')}</g><g clip-path="url(#c)"><g fill="${c.fill}" transform="translate(-5 -2)">${each('')}</g></g>`
    + (p.line || []).map(l => `<path d="${l}" fill="none" stroke="${c.line}" stroke-width="3.600" stroke-linecap="round"/>`).join('')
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
  const cut = [...(p.line || []).map(l => `<path d="${l}" fill="none" stroke="#000" stroke-width="6" stroke-linecap="round"/>`), ...(p.dot || []).map(() => `<circle cx="42" cy="33" r="5"/>`)].join('');
  const mask = cut ? `<mask id="pcm-${LET[name]}" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><path fill="#fff" d="M0 0H100V100H0z"/>${cut}</mask>` : '';
  return `<symbol id="pc-${LET[name]}" viewBox="9 3 82 92">${mask}<g${cut ? ` mask="url(#pcm-${LET[name]})"` : ''} stroke="currentColor" stroke-width="2">${p.parts.map(d => `<path d="${d}"/>`).join('')}</g></symbol>`;
}).join('');
writeFileSync(new URL('../js/piece-icons.js', import.meta.url), `// Stukicoontjes voor in de tekst. Gegenereerd door scripts/stukken.mjs; niet met de hand wijzigen.
export const PIECE_SYMBOLS = '${symbols}';
`);
