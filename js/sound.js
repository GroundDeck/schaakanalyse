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
let broken = false; // de vorige context kwam na een tik niet op gang: bij de volgende tik een nieuwe
let clock = null; // stand van de klok bij de vorige tik, om een context te vinden die stilletjes is blijven hangen
let checkT = 0;
const samples = new Map(); // set -> { move: [AudioBuffer], … } of de Promise daarvan
const tones = new Map();

const live = () => ctx?.state === 'running';

// ---------- geluid aanzetten ----------
// Een browser start geluid alleen tijdens een echte tik. Op een telefoon telt daarvoor het loslaten (pointerup, touchend, click),
// niet het neerzetten van je vinger. En een iPhone zet geluid ook weer uit ("interrupted") na een telefoontje, een andere app of
// het vergrendelen. Daarom kijken we bij elke tik of het nog loopt, en niet alleen bij de eerste.
function open() {
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return null;
  ctx = new C({ latencyHint: 'interactive' });
  master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);
  broken = false;
  clock = null;
  return ctx;
}
function close() {
  const old = ctx;
  ctx = null;
  try { old.close()?.catch(() => {}); } catch { /* was al dicht */ }
}
function resume() {
  try { return Promise.resolve(ctx.resume()).catch(() => {}); } catch { return Promise.resolve(); }
}
function checkLater() {
  clearTimeout(checkT);
  const mine = ctx;
  checkT = setTimeout(() => { if (mine === ctx && !live()) broken = true; }, 700);
}
export function wake() {
  if (!soundEnabled()) return;
  if (live()) {
    const now = performance.now();
    if (clock && now - clock.at > 500 && ctx.currentTime === clock.time) broken = true; // zegt dat hij loopt, maar de klok staat stil
    if (!clock || now - clock.at > 500) clock = { at: now, time: ctx.currentTime };
  }
  if (ctx && broken) close();
  if (!ctx && !open()) return;
  if (!live()) {
    resume();
    const src = ctx.createBufferSource(); // één stil monster: daarmee geeft een iPhone het geluid vrij
    src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    src.connect(ctx.destination);
    src.start(0);
    checkLater();
  }
  loadSet(currentSet());
}
for (const ev of ['mousedown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(ev, wake, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => {
  clock = null;
  if (document.hidden || !ctx || live()) return;
  resume();
  checkLater();
});

// Een iPhone dempt dit soort geluid in de stille modus. Met deze instelling telt het als muziek: dan hoor je het altijd,
// maar stopt wel de muziek van een andere app.
export const canPlaySilent = () => 'audioSession' in navigator;
export function applySilent() {
  try { if (canPlaySilent()) navigator.audioSession.type = store.setting('soundSilent') ? 'playback' : 'auto'; } catch { /* dan blijft het zoals het was */ }
}
applySilent();

// ---------- opnames ----------
const currentSet = () => (SOUND_SETS.find(s => s.id === store.setting('soundSet')) || SOUND_SETS[0]).id;

// Klaarzetten kan zonder tik, met een context die niets afspeelt. De opnames horen zo ook niet bij één context.
let decoder = null;
function decode(data) {
  decoder ||= new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100);
  return new Promise((ok, no) => decoder.decodeAudioData(data, ok, no));
}
function loadSet(id) {
  if (!samples.has(id)) {
    const one = async name => {
      const r = await fetch(new URL(`../data/sounds/${id}-${name}.wav`, import.meta.url));
      if (!r.ok) throw new Error(`geluid ${name}: ${r.status}`);
      return decode(await r.arrayBuffer());
    };
    const p = Promise.all(Object.entries(FILES).map(async ([kind, n]) => [kind, await Promise.all(Array.from({ length: n }, (_, i) => one(kind + (i + 1))))]))
      .then(list => { const set = Object.fromEntries(list); samples.set(id, set); return set; });
    p.catch(e => { console.warn('Geluiden laden', e); samples.delete(id); });
    samples.set(id, p);
  }
  return samples.get(id);
}
setTimeout(() => { if (soundEnabled()) loadSet(currentSet()); }, 1500); // na het laden van de pagina, zodat de eerste zet niet hapert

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
  if (!soundEnabled() || !ctx) return; // nog nergens op getikt: dan mag het niet
  const hits = HITS[kind] || (TONES.includes(kind) ? [] : HITS.move);
  const play = set => {
    if (TONES.includes(kind)) start(tone(kind));
    hits.forEach(([k, at, gain]) => start(set[k][Math.floor(Math.random() * set[k].length)], at, gain));
  };
  const set = loadSet(currentSet());
  if (live() && !(set instanceof Promise)) return play(set);
  const asked = performance.now();
  Promise.all([set, live() || resume()]).then(([s]) => { if (live() && performance.now() - asked < LATE_MS) play(s); }, () => {});
}

// Voorbeeld in de instellingen: een zet, een zet en een slag. Geeft terug of het geluid echt liep.
export async function demoSound() {
  if (!ctx) return false;
  const set = await loadSet(currentSet());
  if (!live()) await Promise.race([resume(), new Promise(ok => setTimeout(ok, 700))]);
  if (!live()) return false;
  start(set.move[0]);
  start(set.move[1], 0.45);
  start(set.capture[0], 0.95);
  return true;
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
