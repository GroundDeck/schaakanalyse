// Schaakgeluiden: eigen houtgeluiden (zie lib/sound-synth.js), één keer berekend en daarna direct afgespeeld.
// Per soort een paar varianten, zodat snel doorklikken niet als een machinegeweer klinkt.
import * as store from './store.js';
import { synthSound, SOUND_KINDS } from '../lib/sound-synth.js';

const VARIANTS = 3;
let ctx = null;
let master = null;
let buffers = null;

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

function bufferFor(kind) {
  const c = audio();
  if (!c) return null;
  buffers ||= new Map();
  if (!buffers.has(kind)) {
    const list = [];
    for (let v = 0; v < VARIANTS; v++) {
      const data = synthSound(kind, c.sampleRate, v + 1);
      const b = c.createBuffer(1, data.length, c.sampleRate);
      b.copyToChannel(data, 0);
      list.push(b);
    }
    buffers.set(kind, list);
  }
  const list = buffers.get(kind);
  return list[Math.floor(Math.random() * list.length)];
}

// Alle geluiden klaarzetten bij de eerste aanraking (eerder mag een browser geen geluid starten), in stukjes, zodat
// de eerste zet niet hapert.
function prepare() {
  if (!soundEnabled() || !audio()) return;
  const todo = [...SOUND_KINDS];
  const next = () => { const k = todo.shift(); if (k) { bufferFor(k); setTimeout(next, 30); } };
  setTimeout(next, 0);
}
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, prepare, { once: true, capture: true });

export function soundEnabled() { return store.setting('sound') !== false; }

// kind: move | capture | castle | check | promote | mate | end | good | wrong
export function playSound(kind) {
  if (!soundEnabled()) return;
  const k = SOUND_KINDS.includes(kind) ? kind : 'move';
  const b = bufferFor(k);
  if (!b) return;
  const src = ctx.createBufferSource();
  src.buffer = b;
  src.connect(master);
  src.start();
}

// Welk geluid hoort bij een zet (SAN)?
export function soundForSan(san = '') {
  if (san.includes('#')) return 'mate';
  if (san.includes('+')) return 'check';
  if (san.startsWith('O-O')) return 'castle';
  if (san.includes('=')) return 'promote';
  if (san.includes('x')) return 'capture';
  return 'move';
}

export function playMove(san) { playSound(soundForSan(san)); }
