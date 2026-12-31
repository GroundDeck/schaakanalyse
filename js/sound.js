// Schaakgeluiden: echte opnames van hout op hout (data/sounds/, zie LICENTIES.md daar), met een paar varianten per
// soort zodat snel doorklikken niet eentonig klinkt. Bij mat, het einde en oefeningen komt er een zacht toontje bij.
import * as store from './store.js';
import { synthSound, TONES } from '../lib/sound-synth.js';

export const SOUND_SETS = [
  { id: 'hout', label: 'Hout, kort' },
  { id: 'vol', label: 'Hout, voller' },
  { id: 'plank', label: 'Houten plank' },
];
const FILES = { move: 3, capture: 2, check: 1 }; // zoveel varianten per soort
const LATE_MS = 250; // is een opname dan nog niet geladen, dan liever geen geluid dan te laat

let ctx = null;
let master = null;
const samples = new Map(); // set -> { move: [AudioBuffer], … } of de Promise daarvan
const tones = new Map();

function audio() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

const currentSet = () => (SOUND_SETS.find(s => s.id === store.setting('soundSet')) || SOUND_SETS[0]).id;

function loadSet(id) {
  if (!samples.has(id)) {
    const one = async name => {
      const r = await fetch(new URL(`../data/sounds/${id}-${name}.wav`, import.meta.url));
      if (!r.ok) throw new Error(`geluid ${name}: ${r.status}`);
      const data = await r.arrayBuffer();
      return new Promise((ok, no) => ctx.decodeAudioData(data, ok, no));
    };
    const p = Promise.all(Object.entries(FILES).map(async ([kind, n]) => [kind, await Promise.all(Array.from({ length: n }, (_, i) => one(kind + (i + 1))))]))
      .then(list => { const set = Object.fromEntries(list); samples.set(id, set); return set; });
    p.catch(e => { console.warn('Geluiden laden', e); samples.delete(id); });
    samples.set(id, p);
  }
  return samples.get(id);
}
function tone(kind) {
  if (!tones.has(kind)) {
    const data = synthSound(kind, ctx.sampleRate);
    const b = ctx.createBuffer(1, data.length, ctx.sampleRate);
    b.copyToChannel(data, 0);
    tones.set(kind, b);
  }
  return tones.get(kind);
}
function start(buffer, delay = 0, gain = 1) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(g).connect(master);
  src.start(delay ? ctx.currentTime + delay : 0);
}

// Klaarzetten bij de eerste aanraking (eerder mag een browser geen geluid starten), zodat de eerste zet niet hapert.
function prepare() {
  if (soundEnabled() && audio()) Promise.resolve(loadSet(currentSet())).catch(() => {});
}
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, prepare, { once: true, capture: true });

export function soundEnabled() { return store.setting('sound') !== false; }

// Welke opnames horen erbij: [soort, na zoveel seconden, sterkte]
const HITS = {
  move: [['move', 0, 1]], capture: [['capture', 0, 1]], check: [['check', 0, 1]],
  castle: [['move', 0, 1], ['move', 0.13, 0.85]],
  promote: [['move', 0, 0.7], ['check', 0.17, 1]], // de pion schuift, en dan wordt de dame neergezet: geen melodietje, dat leek op winnen
  mate: [['check', 0, 1]],
};

// kind: move | capture | castle | check | promote | mate | end | good | wrong
export function playSound(kind) {
  if (!soundEnabled() || !audio()) return;
  if (TONES.includes(kind)) start(tone(kind));
  const hits = HITS[kind] || (TONES.includes(kind) ? null : HITS.move);
  if (!hits) return;
  const play = set => hits.forEach(([k, at, gain]) => start(set[k][Math.floor(Math.random() * set[k].length)], at, gain));
  const set = loadSet(currentSet());
  if (!(set instanceof Promise)) return play(set);
  const asked = performance.now();
  set.then(s => { if (performance.now() - asked < LATE_MS) play(s); }, () => {});
}

// Voorbeeld in de instellingen: een zet, een zet en een slag
export async function demoSound() {
  if (!audio()) return;
  const set = await loadSet(currentSet());
  start(set.move[0]);
  start(set.move[1], 0.45);
  start(set.capture[0], 0.95);
}

// Welk geluid hoort bij een zet (SAN)?
export function soundForSan(san = '') {
  if (san.includes('#')) return 'mate';
  if (san.includes('=')) return 'promote';
  if (san.includes('+')) return 'check';
  if (san.startsWith('O-O')) return 'castle';
  if (san.includes('x')) return 'capture';
  return 'move';
}

export function playMove(san) { playSound(soundForSan(san)); }
