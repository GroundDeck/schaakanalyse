// Vraagt het Maia-netwerk (lib/maia.js) buiten de hoofd-thread wat een mens hier zou spelen, zodat het bord vloeiend blijft.
import { readNet, humanMoves } from '../lib/maia.js';

const nets = new Map(); // 1100 | 1500 | 1900 -> Promise van het netwerk, pas geladen als het nodig is (±640 kB)
function load(id) {
  if (!nets.has(id)) {
    const p = fetch(new URL(`../data/maia/${id}.bin`, import.meta.url)).then(r => { if (!r.ok) throw new Error(`Maia ${id}: ${r.status}`); return r.arrayBuffer(); }).then(readNet);
    p.catch(() => nets.delete(id));
    nets.set(id, p);
  }
  return nets.get(id);
}

self.onmessage = async ({ data: { id, net, fens, heat, cut } }) => {
  try { self.postMessage({ id, moves: humanMoves(await load(net), fens, heat, cut) }); } catch (e) { self.postMessage({ id, error: String(e?.message || e) }); }
};
