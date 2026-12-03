// Schaakgeluiden, live gemaakt met de Web Audio API: een houten "tok" voor een zet, een scherpere klik bij slaan,
// een belletje bij schaak, enz. Eigen geluiden (geen bestanden van andere sites), dus vrij te verspreiden.
import * as store from './store.js';

let ctx = null;
let master = null;
let noise = null;

function audio() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Houten tik: kort ruisstootje door een bandfilter + een lage "body"-toon.
function tok(c, t, { freq = 1600, q = 3, gain = 0.55, decay = 0.07, body = 150 } = {}) {
  const src = c.createBufferSource();
  src.buffer = noise;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq;
  bp.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
  src.connect(bp).connect(g).connect(master);
  src.start(t);
  src.stop(t + decay + 0.03);
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(body * 1.8, t);
  o.frequency.exponentialRampToValueAtTime(body, t + 0.035);
  const og = c.createGain();
  og.gain.setValueAtTime(gain * 0.7, t);
  og.gain.exponentialRampToValueAtTime(0.0008, t + decay * 1.3);
  o.connect(og).connect(master);
  o.start(t);
  o.stop(t + decay * 1.4);
}

function tone(c, t, f, dur, gain = 0.12, type = 'sine') {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.value = f;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export function soundEnabled() { return store.setting('sound') !== false; }

// kind: move | capture | castle | check | promote | mate | end | good | wrong
export function playSound(kind) {
  if (!soundEnabled()) return;
  const c = audio();
  if (!c) return;
  const t = c.currentTime + 0.005;
  switch (kind) {
    case 'capture':
      tok(c, t, { freq: 2400, gain: 0.75, decay: 0.09, body: 115 });
      tok(c, t + 0.032, { freq: 1300, gain: 0.35, decay: 0.06 });
      break;
    case 'castle':
      tok(c, t);
      tok(c, t + 0.1, { freq: 1350, gain: 0.5 });
      break;
    case 'check':
      tok(c, t, { gain: 0.55 });
      tone(c, t + 0.015, 988, 0.17, 0.1, 'triangle');
      tone(c, t + 0.015, 1480, 0.12, 0.04, 'sine');
      break;
    case 'promote':
      tok(c, t);
      tone(c, t + 0.03, 784, 0.1, 0.1);
      tone(c, t + 0.12, 1175, 0.18, 0.1);
      break;
    case 'mate':
      tok(c, t, { gain: 0.6 });
      tone(c, t + 0.05, 523, 0.2, 0.12);
      tone(c, t + 0.2, 659, 0.2, 0.12);
      tone(c, t + 0.35, 784, 0.35, 0.12);
      break;
    case 'end':
      tone(c, t, 659, 0.2, 0.1);
      tone(c, t + 0.16, 523, 0.3, 0.1);
      break;
    case 'good':
      tone(c, t, 784, 0.12, 0.11);
      tone(c, t + 0.1, 1047, 0.22, 0.11);
      break;
    case 'wrong':
      tone(c, t, 311, 0.14, 0.1, 'triangle');
      tone(c, t + 0.12, 233, 0.22, 0.1, 'triangle');
      break;
    default:
      tok(c, t);
  }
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
