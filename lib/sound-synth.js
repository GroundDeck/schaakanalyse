// Toontjes bij promotie, mat, einde en oefeningen: een zachte marimba, berekend per sample (werkt in browser en Node).
// De zetten zelf zijn echte opnames, zie data/sounds/ en js/sound.js.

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

// kind: promote | mate | end | good | wrong
export function synthSound(kind, sr = 44100) {
  const NOTES = { // [begin s, toon Hz, sterkte, uitklinken s]
    promote: [[0.06, 784, 0.2, 0.12], [0.15, 1175, 0.22, 0.18]],
    mate: [[0.12, 523, 0.32, 0.22], [0.27, 784, 0.3, 0.32]],
    end: [[0, 784, 0.3, 0.2], [0.17, 523, 0.32, 0.32]],
    good: [[0, 1047, 0.3, 0.14], [0.1, 1568, 0.3, 0.22]],
    wrong: [[0, 330, 0.3, 0.1], [0.13, 262, 0.3, 0.14]],
  }[kind];
  const out = new Float32Array(Math.round(sr * { promote: 0.6, mate: 1.1, end: 0.9, good: 0.6, wrong: 0.55 }[kind]));
  for (const [at, f, gain, tau] of NOTES) mallet(out, sr, Math.round(sr * at), f, { gain, tau });
  return finish(out, { promote: 0.35, mate: 0.45, end: 0.6, good: 0.55, wrong: 0.5 }[kind]);
}

export const TONES = ['promote', 'mate', 'end', 'good', 'wrong'];
