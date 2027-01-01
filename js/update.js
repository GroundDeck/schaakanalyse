// Nieuwe versie: browsers bewaren de bestanden van de app een tijdje (GitHub Pages: 10 minuten, en een open tabblad zelfs zolang
// het open staat). Hier kijken we of er online iets nieuwers staat, en halen we dat met één tik op.
import { IS_WEB, IS_SERVER } from './store.js';
import { VERSION } from './version.js';
import { h } from './util.js';

const here = new URL('./version.js', import.meta.url).href;
export async function newest() {
  const r = await fetch(`${here}?t=${Date.now()}`, { cache: 'no-store' });
  const v = /VERSION = '([\d.]+)'/.exec(r.ok ? await r.text() : '')?.[1];
  if (!v) throw new Error('versie onbekend');
  return v;
}
const isNewer = (a, b) => { const [x, y] = [a, b].map(v => v.split('.').map(Number)); const i = x.findIndex((n, j) => n !== y[j]); return i >= 0 && x[i] > y[i]; };

// Alle bestanden van de app opnieuw ophalen, langs de bewaarde kopieën heen, en dan herladen
export async function update() {
  const own = new URL('..', here).href;
  const list = performance.getEntriesByType('resource').map(e => e.name.split(/[?#]/)[0]).filter(u => u.startsWith(own) && /\.(js|css|json|html)$/.test(u));
  const files = new Set([own, `${own}index.html`, ...['review', 'human', 'camera'].map(n => `${own}js/${n}-worker.js`), here, ...list]);
  await Promise.race([
    Promise.allSettled([...files].map(async u => (await fetch(u, { cache: 'reload' })).arrayBuffer())),
    new Promise(r => setTimeout(r, 20000)),
  ]);
  location.reload();
}

let shown = null;
async function look() {
  if (document.visibilityState !== 'visible') return;
  const v = await newest().catch(() => null);
  if (!v || !isNewer(v, VERSION) || shown === v) return;
  shown = v;
  document.querySelector('.new-version')?.remove();
  const bar = h('<div class="new-version" role="status"><span>Er is een nieuwe versie</span><button type="button" class="btn btn-small btn-green">Vernieuwen</button></div>');
  const btn = bar.querySelector('button');
  btn.addEventListener('click', () => { btn.disabled = true; btn.textContent = 'Ophalen…'; update(); });
  document.body.append(bar);
}
export function watchVersion() {
  if (!IS_WEB && !IS_SERVER) return; // de extensie werkt zichzelf bij
  look();
  document.addEventListener('visibilitychange', look);
  setInterval(look, 10 * 60 * 1000);
}
