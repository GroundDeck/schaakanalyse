// Eigen iconen voor zetclassificaties (SVG), in de stijl van bekende schaaksites maar zelf getekend.
import { CLS } from '../lib/review.js';

const GLYPH = {
  brilliant: '!!', great: '!', tricky: '!?', inaccuracy: '?!', mistake: '?', blunder: '??',
};

// gold = een gouden rand eromheen (een speciale zet, lib/highlights.js); de soort zet blijft herkenbaar
export function clsIcon(cls, size = 20, gold = false) {
  const c = CLS[cls];
  if (!c) return '';
  let inner;
  if (GLYPH[cls]) {
    const fs = GLYPH[cls].length > 1 ? 50 : 60;
    inner = `<text x="50" y="52" text-anchor="middle" dominant-baseline="central" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="${fs}" fill="#fff" letter-spacing="-4">${GLYPH[cls]}</text>`;
  } else if (cls === 'best') {
    inner = '<path fill="#fff" d="M50 18l9.6 20.6 22.4 2.6-16.6 15.4 4.6 22.2L50 67.6 30 78.8l4.6-22.2L18 41.2l22.4-2.6z"/>';
  } else if (cls === 'excellent') {
    inner = '<path fill="#fff" d="M30 46h10v32H30zM44 76V46l12-22c3-5 10-3 10 3l-3 15h15c4 0 7 4 6 8l-5 22c-1 3-3 4-6 4z"/>';
  } else if (cls === 'good') {
    inner = '<path fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" d="M28 52l15 15 30-32"/>';
  } else if (cls === 'book') {
    inner = '<path fill="#fff" d="M24 28c10-2 19 0 24 5v42c-5-5-14-7-24-5zM76 28c-10-2-19 0-24 5v42c5-5 14-7 24-5z"/>';
  } else if (cls === 'forced') {
    inner = '<path fill="#fff" d="M26 44h30V30l22 20-22 20V56H26z"/>';
  } else if (cls === 'miss') {
    inner = '<path fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" d="M34 34l32 32M66 34L34 66"/>';
  }
  return `<svg class="cls-icon${gold ? ' gold' : ''}" width="${size}" height="${size}" viewBox="${gold ? '-11 -11 122 122' : '0 0 100 100'}" aria-label="${c.label}"><circle cx="50" cy="50" r="48" fill="${c.color}"/>${inner}</svg>`;
}

export const CLS_HELP = {
  brilliant: 'Een sterk offer: je geeft materiaal weg en dat blijkt de beste keuze.',
  great: 'De enige goede zet: alle andere zetten waren duidelijk slechter (bv. van gewonnen naar gelijk).',
  tricky: 'Niet de allerbeste zet, maar wel een lastige: een offer of dreiging (vork, mat) waar je tegenstander precies het goede antwoord op moet vinden.',
  best: 'Precies de zet die de engine ook zou spelen.',
  excellent: 'Bijna net zo goed als de beste zet.',
  good: 'Een prima zet, maar er was iets sterkers.',
  book: 'Een bekende openingszet (theorie).',
  forced: 'Er was maar één legale zet.',
  inaccuracy: 'Niet ernstig, maar je laat een beetje voordeel liggen.',
  mistake: 'Een fout: je stelling wordt duidelijk slechter.',
  miss: 'Je tegenstander gaf je een kans (bv. een gratis stuk) en die heb je niet gepakt.',
  blunder: 'Een grote fout waardoor je materiaal verliest of mat toestaat.',
};

// Het teken voor speciale zetten bij elkaar: een gouden munt met een ster
export const goldIcon = (size = 20) => `<svg class="cls-icon gold" width="${size}" height="${size}" viewBox="-11 -11 122 122" aria-label="Speciale zet"><circle cx="50" cy="50" r="48" fill="#3a2a0c"/><path fill="#ffd971" d="M50 12c4 24 14 34 38 38-24 4-34 14-38 38-4-24-14-34-38-38 24-4 34-14 38-38z"/></svg>`;

// Lijniconen voor knoppen en menu; de gevulde (kroon, vlag, ster) staan er los bij.
const line = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const ICON = {
  more: line('M5 12h.01M12 12h.01M19 12h.01'),
  close: line('M6 6l12 12M18 6L6 18'),
  undo: line('M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2'),
  expand: line('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'),
  people: line('M9 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM3 20c0-3.5 2.5-5 6-5s6 1.5 6 5M16 5.5a3.5 3.5 0 0 1 0 6M18 15.5c2 .7 3 2.2 3 4.5'),
  clock: line('M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2'),
  flame: line('M12 3c.5 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2.4 1.2-3.8 2.3-5 .3 1.6 1 2.4 1.8 2.8C10.3 8.5 10.8 5.5 12 3z'),
  note: line('M4 20l1-4.5L15.5 5.5a2.1 2.1 0 0 1 3 3L8.5 19zM13.5 7.5l3 3'),
  share: line('M12 15V3.5M7.5 8L12 3.5 16.5 8M5 13v6.5h14V13'),
  newGame: line('M12 5v14M5 12h14'),
  list: line('M4 6h16M4 12h16M4 18h16'),
  book: line('M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z'),
  chart: line('M5 20V11M12 20V4M19 20v-6'),
  board: line('M4 4h16v16H4zM4 12h16M12 4v16'),
  plus: line('M12 5v14M5 12h14'),
  search: line('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4 4'),
  king_down: '<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(68 12 13)"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 2v5M9.7 4.3h4.6"/><path fill="currentColor" d="M8.3 17L6 11.2C7.6 8.6 10.6 8.4 12 10c1.4-1.6 4.4-1.4 6 1.2L15.7 17zM7.6 18.4h8.8V21H7.6z"/></g></svg>',
  first: line('M18 5l-7 7 7 7M6 5v14'),
  prev: line('M15 5l-7 7 7 7'),
  next: line('M9 5l7 7-7 7'),
  last: line('M6 5l7 7-7 7M18 5v14'),
  crown: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 10H5zM5 18.5h14V21H5z"/></svg>',
  flag: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M5 3h2v1h12l-3 4.5L19 13H7v8H5z"/></svg>',
  play: line('M7 5v14l12-7z'),
  flip: line('M7 4v14M3 8l4-4 4 4M17 20V6M13 16l4 4 4-4'),
  overview: line('M6 3h8l5 5v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM9 17v-3M12 17v-6M15 17v-2'),
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  coach: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="31" fill="#8fce5c"/><path fill="#fff" d="M32 12a8 8 0 0 1 5 14.2c2.6 1.6 4.4 4.3 4.6 7.8H22.4c.2-3.5 2-6.2 4.6-7.8A8 8 0 0 1 32 12zM24 37h16l3 11H21zM17 50h30v4H17z"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21l1.4-7L2 9.3l7-.8z"/></svg>',
  fav: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2l-5.6 3.1 1.2-6.3L3 9.6l6.3-.8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  bulb: line('M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z'),
  retry: line('M4 12a8 8 0 1 0 3-6M4 4v4h4'),
  camera: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M9 4 7.2 6H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3.2L15 4zm3 4.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/></svg>',
  bot: line('M6 8h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM12 8V4M9 13h.01M15 13h.01'),
  sound: line('M4 9.5v5h3.5l4.5 4v-13l-4.5 4zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11'),
  mute: line('M4 9.5v5h3.5l4.5 4v-13l-4.5 4zM16 9.5l5 5M21 9.5l-5 5'),
  target: line('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'),
  gear: line('M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6'),
  refresh: line('M20 11a8 8 0 1 0-2 6M20 5v6h-6'),
  cloud: line('M7 18.5a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.5 1.5A3.8 3.8 0 0 1 17.5 18.5z'),
  device: line('M8 3h8a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21H8a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 8 3zM11 18h2'),
  eye: line('M2 12c1.7-3.5 5.2-6.5 10-6.5S20.3 8.5 22 12c-1.7 3.5-5.2 6.5-10 6.5S3.7 15.5 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'),
};

// Uitslag als teken: kroon = gewonnen, omgevallen koning = verloren, ½ = remise
const RESULT = { win: ['Gewonnen', ICON.crown], loss: ['Verloren', ICON.king_down], draw: ['Remise', '½'] };
export const resultMark = outcome => (RESULT[outcome] ? RESULT[outcome][1] : '–');
export const resultIcon = outcome => `<span class="res ${outcome}" role="img" aria-label="${RESULT[outcome]?.[0] || 'Onbekend'}" title="${RESULT[outcome]?.[0] || ''}">${resultMark(outcome)}</span>`;
