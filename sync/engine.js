// Stockfish 19 lite in een Cloudflare Worker (dezelfde engine als in de app, vendor/stockfish). De klok staat daar stil
// tijdens het rekenen, dus een tijdslimiet werkt niet: begrens een zoektocht met depth en nodes.
import wasm from '../vendor/stockfish/stockfish-19-lite-single.wasm';
import stockfish from '../vendor/stockfish/stockfish-19-lite-single.js';
import { UciEngine } from '../lib/uci.js';

export async function createEngine(options = {}) {
  let engine = null;
  const mod = {
    listener: line => engine?.receive(line),
    instantiateWasm: (imports, done) => { WebAssembly.instantiate(wasm, imports).then(i => done(i)); return {}; },
  };
  const sf = await stockfish(mod);
  while (sf._isReady && !sf._isReady()) await new Promise(r => setTimeout(r, 10));
  const waiting = [];
  const send = cmd => sf.ccall('command', null, ['string'], [cmd], { async: /^go\b/.test(cmd) });
  const next = () => { while (waiting.length && !sf._isSearching?.()) send(waiting.shift()); };
  sf.onDoneSearching = () => setTimeout(next, 1);
  engine = new UciEngine(cmd => {
    if (/^(go|setoption)/.test(cmd)) waiting.push(cmd); else send(cmd);
    next();
  });
  await engine.init({ Hash: 16, ...options });
  return engine;
}
