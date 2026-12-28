// Eigen schaakgeluiden, berekend per sample (werkt in browser en Node).
// Een schaakstuk heeft vilt onder de voet: je hoort vooral het bord (laag en kort, 200-1100 Hz), een dof viltruisje,
// en maar een klein beetje "tok" van het stuk zelf. Geen toonhoogte-sweep (dat klinkt als een trommel) en geen
// bestanden van andere sites.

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
// Een plank op tafel: laag en kort. Weinig boven 1500 Hz, want harde hoge trillingen klinken als bot of plastic.
const BOARD = [[196, 0.42, 0.03], [318, 0.8, 0.026], [495, 1.0, 0.02], [760, 0.72, 0.014], [1130, 0.4, 0.009], [1580, 0.2, 0.006]];

// Eén tik van een stuk met vilt eronder op hout, opgeteld in `out` vanaf sample `start`.
// soft = hoe lang het vilt de klap uitsmeert (s): langer is doffer. knock = het houten "tok" van het stuk zelf.
function hit(out, sr, start, r, { pitch = 1, gain = 1, soft = 0.0022, knock = 0.3, felt = 0.5, length = 1, board = BOARD } = {}) {
  const n = Math.min(out.length - start, Math.round(sr * 0.2 * length));
  const rise = Math.max(1, Math.round(sr * soft));
  const attack = i => (i < rise ? 0.5 - 0.5 * Math.cos((Math.PI * i) / rise) : 1);
  const modes = [...board.map(([f, a, tau]) => [f * pitch, a, tau * length]), [2050 * pitch, knock * 0.4, 0.0045], [2900 * pitch, knock * 0.18, 0.003]];
  for (const [f0, amp, tau] of modes) {
    const w = (2 * Math.PI * f0 * (1 + (r() - 0.5) * 0.05)) / sr; // elk stuk/veld klinkt een tikje anders
    const k = Math.exp(-1 / (tau * sr));
    let env = amp * gain;
    for (let i = 0; i < n; i++) {
      out[start + i] += env * attack(i) * Math.sin(w * i);
      env *= k;
    }
  }
  // het vilt: een zacht, dof ruisje van ~10 ms (twee keer laagdoorlaat, dus zonder scherp randje)
  const c = 1 - Math.exp((-2 * Math.PI * (900 + 1500 * knock)) / sr);
  let y1 = 0;
  let y2 = 0;
  const m = Math.min(out.length - start, Math.round(sr * 0.05));
  for (let i = 0; i < m; i++) {
    y1 += c * ((r() * 2 - 1) - y1);
    y2 += c * (y1 - y2);
    out[start + i] += y2 * felt * gain * 3.2 * attack(i) * Math.exp(-i / (sr * 0.007));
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
      // slaan: één stevige klap (geen tweede tik erachteraan, dat klinkt als haperen), harder en met meer hout erin
      hit(out, sr, 0, r, { pitch: 1.14, soft: 0.0012, knock: 1, felt: 0.9, length: 0.95 });
      room(out, sr, 0, r, 0.05);
      return finish(out, 0.95);
    case 'castle':
      hit(out, sr, 0, r, { pitch: 0.97 });
      hit(out, sr, at(0.125), r, { pitch: 1.07, gain: 0.85 });
      room(out, sr, 0, r, 0.035);
      return finish(out, 0.85);
    case 'check':
      // schaak: dezelfde houten klank, maar beslister en lager neergezet; geen toontje
      hit(out, sr, 0, r, { pitch: 0.88, soft: 0.0014, knock: 0.7, felt: 0.7, length: 1.35 });
      room(out, sr, 0, r, 0.07, 0.06);
      return finish(out, 0.95);
    case 'promote':
      hit(out, sr, 0, r);
      room(out, sr, 0, r, 0.035);
      mallet(out, sr, at(0.06), 784, { gain: 0.2, tau: 0.12 });
      mallet(out, sr, at(0.15), 1175, { gain: 0.22, tau: 0.18 });
      return finish(out, 0.85);
    case 'mate':
      hit(out, sr, 0, r, { pitch: 1.05, soft: 0.0014, knock: 0.7, felt: 0.7 });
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
      hit(out, sr, 0, r, { board: lo, knock: 0, felt: 0.2, length: 1.2 });
      hit(out, sr, at(0.13), r, { board: lo.map(([f, a, t]) => [f * 0.84, a, t]), knock: 0, felt: 0.2, gain: 0.9, length: 1.4 });
      return finish(out, 0.5);
    }
    default:
      hit(out, sr, 0, r);
      room(out, sr, 0, r, 0.035);
      return finish(out, 0.8);
  }
}

export const SOUND_KINDS = ['move', 'capture', 'castle', 'check', 'promote', 'mate', 'end', 'good', 'wrong'];
