// Eigen iconen voor zetclassificaties (SVG), in de stijl van bekende schaaksites maar zelf getekend.
import { CLS } from '../lib/review.js';

const GLYPH = {
  brilliant: '!!', great: '!', tricky: '!?', inaccuracy: '?!', mistake: '?', blunder: '??',
};

export function clsIcon(cls, size = 20) {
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
  return `<svg class="cls-icon" width="${size}" height="${size}" viewBox="0 0 100 100" aria-label="${c.label}"><circle cx="50" cy="50" r="48" fill="${c.color}"/>${inner}</svg>`;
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

export const ICON = {
  first: '<svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M17 5v14L6 12z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M7 5v14l11-7z"/></svg>',
  last: '<svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg>',
  crown: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 10H5zM5 18.5h14V21H5z"/></svg>',
  flag: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M5 3h2v1h12l-3 4.5L19 13H7v8H5z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM10 7.5l7 4.5-7 4.5z"/></svg>',
  flip: '<svg viewBox="0 0 24 24"><path d="M7 3l-4 4h3v10h2V7h3zM17 21l4-4h-3V7h-2v10h-3z"/></svg>',
  overview: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 5h16v2H4zm0 6h16v2H4zm0 6h10v2H4z"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  coach: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="31" fill="#81b64c"/><path fill="#fff" d="M32 12a8 8 0 0 1 5 14.2c2.6 1.6 4.4 4.3 4.6 7.8H22.4c.2-3.5 2-6.2 4.6-7.8A8 8 0 0 1 32 12zM24 37h16l3 11H21zM17 50h30v4H17z"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21l1.4-7L2 9.3l7-.8z"/></svg>',
  bulb: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M9 21h6v-1.5H9zM12 2a7 7 0 0 0-4 12.7V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.3A7 7 0 0 0 12 2z"/></svg>',
  retry: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 5V1L7 6l5 5V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/></svg>',
  camera: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M9 4 7.2 6H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3.2L15 4zm3 4.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/></svg>',
  bot: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M11 2h2v3h4a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h4zM9 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM8 21h8v1.5H8zM1 10h2v4H1zm20 0h2v4h-2z"/></svg>',
  sound: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M3 9v6h4l5 5V4L7 9zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M3 9v6h4l5 5V4L7 9zm13.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4 2.7 2.7-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4z"/></svg>',
  target: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8zm0-14a6 6 0 1 0 6 6 6 6 0 0 0-6-6zm0 10a4 4 0 1 1 4-4 4 4 0 0 1-4 4zm0-6a2 2 0 1 0 2 2 2 2 0 0 0-2-2z"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3.3h-4l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M17.7 6.3A8 8 0 1 0 19.7 14h-2.1a6 6 0 1 1-1.4-6.2L13 11h7V4z"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 5C6.5 5 2.7 9.2 1.5 12c1.2 2.8 5 7 10.5 7s9.3-4.2 10.5-7C21.3 9.2 17.5 5 12 5zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm0-2.2a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z"/></svg>',
};
