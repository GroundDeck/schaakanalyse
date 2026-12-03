// Eigen schaakgeluiden, berekend per sample (werkt in browser en Node).
// Een stuk dat op een houten bord wordt gezet = een heel kort "contact-klikje" + een paar trillingen van het bord
// (300-1500 Hz, sterven snel uit) + trillingen van het stuk zelf (2-5 kHz, nog korter) + een vleugje ruimte-galm.
// Geen toonhoogte-sweep (dat klinkt als een trommel) en geen bestanden van andere sites.

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// modes: [frequentie Hz, sterkte, uitsterftijd s]
const BOARD = [[380, 0.45, 0.028], [610, 0.75, 0.024], [930, 1.0, 0.02], [1290, 0.7, 0.016], [1710, 0.45, 0.012]];
const PIECE = [[2380, 0.42, 0.0085], [3260, 0.3, 0.0062], [4450, 0.18, 0.0045]];

// Eén tik van hout op hout, opgeteld in `out` vanaf sample `start`.
function hit(out, sr, start, r, { pitch = 1, bright = 1, click = 0.5, gain = 1, length = 1, board = BOARD, piece = PIECE } = {}) {
  const modes = [
    ...board.map(([f, a, tau]) => [f * pitch, a, tau * length]),
    ...piece.map(([f, a, tau]) => [f * pitch, a * bright, tau * length]),
  ];
  const n = Math.min(out.length - start, Math.round(sr * 0.12 * length));
  for (const [f0, amp, tau] of modes) {
    const f = f0 * (1 + (r() - 0.5) * 0.05); // elk stuk/veld klinkt een tikje anders
    const ph = r() * Math.PI * 2;
    const w = (2 * Math.PI * f) / sr;
    const k = Math.exp(-1 / (tau * sr));
    let env = amp * gain;
    for (let i = 0; i < n; i++) {
      out[start + i] += env * Math.sin(w * i + ph);
      env *= k;
    }
  }
  // contact-klik: 2 ms ruis, hoogdoorlaat (alleen het "tk"-randje)
  const cn = Math.round(sr * 0.0022);
  const a = 1 / (1 + 2 * Math.PI * 1800 / sr);
  let prevX = 0;
  let y = 0;
  for (let i = 0; i < cn && start + i < out.length; i++) {
    const x = (r() * 2 - 1) * Math.exp(-i / (sr * 0.0005));
    y = a * (y + x - prevX);
    prevX = x;
    out[start + i] += y * click * gain * 2.2;
  }
}

// Zachte galm van de kamer: laagdoorlaat-ruis die snel uitsterft.
function room(out, sr, start, r, gain = 0.05, tau = 0.045) {
  const k = 1 - Math.exp((-2 * Math.PI * 2200) / sr);
  let y = 0;
  const n = Math.min(out.length - start, Math.round(sr * tau * 6));
  for (let i = 0; i < n; i++) {
    y += k * ((r() * 2 - 1) - y);
    out[start + i] += y * gain * Math.exp(-i / (sr * tau)) * Math.min(1, i / (sr * 0.004));
  }
}

// Zachte marimba-achtige toon (grondtoon + boventoon op ±3,9×), voor belletjes bij mat/oefeningen.
function mallet(out, sr, start, f, { gain = 0.35, tau = 0.22 } = {}) {
  const n = Math.min(out.length - start, Math.round(sr * tau * 5));
  const parts = [[1, 1, tau], [3.93, 0.28, tau * 0.25], [9.2, 0.06, tau * 0.08]];
  for (const [m, a, t] of parts) {
    const w = (2 * Math.PI * f * m) / sr;
    const k = Math.exp(-1 / (t * sr));
    let env = a * gain;
    for (let i = 0; i < n; i++) {
      const att = i < sr * 0.003 ? i / (sr * 0.003) : 1;
      out[start + i] += env * att * Math.sin(w * i);
      env *= k;
    }
  }
}

function finish(out, peak) {
  let m = 0;
  for (const v of out) m = Math.max(m, Math.abs(v));
  const s = m ? peak / m : 1;
  for (let i = 0; i < out.length; i++) out[i] *= s;
  // laatste 5 ms zacht laten uitlopen (geen tikje aan het eind)
  const fade = Math.min(out.length, 240);
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  return out;
}

// kind: move | capture | castle | check | promote | mate | end | good | wrong
export function synthSound(kind, sr = 44100, seed = 1) {
  const r = rng(seed * 7919 + kind.length * 104729);
  const sec = { move: 0.2, capture: 0.24, castle: 0.32, check: 0.32, promote: 0.5, mate: 1.1, end: 0.9, good: 0.6, wrong: 0.55 }[kind] || 0.2;
  const out = new Float32Array(Math.round(sr * sec));
  const at = s => Math.round(sr * s);
  switch (kind) {
    case 'capture':
      // scherpere, hardere klak: het stuk landt en raakt het geslagen stuk
      hit(out, sr, 0, r, { pitch: 1.12, bright: 1.6, click: 0.95, gain: 1.0, length: 0.85 });
      hit(out, sr, at(0.016), r, { pitch: 1.35, bright: 1.2, click: 0.5, gain: 0.38, length: 0.6 });
      room(out, sr, 0, r, 0.06);
      return finish(out, 0.95);
    case 'castle':
      hit(out, sr, 0, r, { pitch: 0.97, click: 0.5 });
      hit(out, sr, at(0.11), r, { pitch: 1.06, click: 0.45, gain: 0.85 });
      room(out, sr, 0, r, 0.045);
      room(out, sr, at(0.11), r, 0.04);
      return finish(out, 0.85);
    case 'check': {
      // zet + een helder houtblok-tikje erachteraan (opvallend, maar geen bel)
      hit(out, sr, 0, r, { click: 0.65, bright: 1.2 });
      const wb = [[1480, 1, 0.05], [2230, 0.45, 0.03], [3710, 0.2, 0.015]];
      hit(out, sr, at(0.075), r, { board: wb, piece: [], click: 0.35, gain: 0.55, length: 1.4 });
      room(out, sr, 0, r, 0.05);
      return finish(out, 0.9);
    }
    case 'promote':
      hit(out, sr, 0, r, { click: 0.55 });
      room(out, sr, 0, r, 0.045);
      mallet(out, sr, at(0.06), 784, { gain: 0.2, tau: 0.12 });
      mallet(out, sr, at(0.15), 1175, { gain: 0.22, tau: 0.18 });
      return finish(out, 0.85);
    case 'mate':
      hit(out, sr, 0, r, { pitch: 1.08, bright: 1.4, click: 0.85, gain: 1 });
      room(out, sr, 0, r, 0.06);
      mallet(out, sr, at(0.12), 523, { gain: 0.32 });
      mallet(out, sr, at(0.27), 784, { gain: 0.3, tau: 0.32 });
      return finish(out, 0.9);
    case 'end':
      mallet(out, sr, 0, 784, { gain: 0.3, tau: 0.2 });
      mallet(out, sr, at(0.17), 523, { gain: 0.32, tau: 0.32 });
      return finish(out, 0.6);
    case 'good':
      mallet(out, sr, 0, 1047, { gain: 0.3, tau: 0.14 });
      mallet(out, sr, at(0.1), 1568, { gain: 0.3, tau: 0.22 });
      return finish(out, 0.55);
    case 'wrong': {
      const lo = [[300, 1, 0.07], [520, 0.5, 0.04], [1130, 0.15, 0.02]];
      hit(out, sr, 0, r, { board: lo, piece: [], click: 0.2, gain: 1, length: 1.2 });
      hit(out, sr, at(0.13), r, { board: lo.map(([f, a, t]) => [f * 0.84, a, t]), piece: [], click: 0.2, gain: 0.9, length: 1.4 });
      return finish(out, 0.5);
    }
    default:
      hit(out, sr, 0, r, { click: 0.55 });
      room(out, sr, 0, r, 0.045);
      return finish(out, 0.8);
  }
}

export const SOUND_KINDS = ['move', 'capture', 'castle', 'check', 'promote', 'mate', 'end', 'good', 'wrong'];
