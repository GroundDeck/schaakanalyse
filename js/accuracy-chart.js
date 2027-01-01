// Grafiek op Inzichten: je gemiddelde nauwkeurigheid.
// Losse partijen springen te veel op en neer om iets aan af te lezen. Daarom is elk punt het gemiddelde van de laatste `w` partijen.
import { $, fmtDate } from './util.js';
import { info } from './glossary.js';

const pct = v => `${v.toFixed(1).replace('.', ',')}%`;

// items = partijen met { acc, date }, oud naar nieuw
export function accuracyChart(el, items) {
  const n = items.length;
  const w = n >= 60 ? 20 : n >= 30 ? 10 : Math.max(1, Math.floor(n / 3));
  const pts = [];
  let total = 0;
  items.forEach((it, i) => {
    total += it.acc - (i >= w ? items[i - w].acc : 0);
    if (i >= w - 1) pts.push({ v: total / w, date: it.date });
  });
  const title = `<div class="section-title">Je gemiddelde nauwkeurigheid ${info('accuracy')}</div>`;
  if (pts.length < 2) {
    el.innerHTML = `${title}<div class="muted small">Analyseer nog een paar partijen, dan zie je hier of je beter wordt.</div>`;
    return;
  }
  const vs = pts.map(q => q.v);
  let lo = Math.max(0, Math.floor((Math.min(...vs) - 2) / 10) * 10);
  let hi = Math.min(100, Math.ceil((Math.max(...vs) + 2) / 10) * 10);
  while (hi - lo < 30) { // een klein verschil mag geen berg lijken
    if (hi < 100) hi += 10;
    if (hi - lo < 30 && lo > 0) lo -= 10;
  }
  const x = i => (i / (pts.length - 1)) * 100;
  const y = v => 100 - ((v - lo) / (hi - lo)) * 100;
  const grid = [];
  for (let v = lo; v <= hi; v += 10) grid.push(v);
  el.innerHTML = `${title}<div class="muted small">Elk punt is ${w === 1 ? 'één partij' : `het gemiddelde van ${w} partijen op rij`}.</div>
    <div class="acc-plot d-plot" role="img" aria-label="Je gemiddelde nauwkeurigheid ging van ${pct(vs[0])} naar ${pct(vs.at(-1))}">
      ${grid.map(v => `<span class="acc-y" style="top:${y(v)}%">${v}%</span>`).join('')}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${grid.map(v => `<line class="d-base" x1="0" x2="100" y1="${y(v)}" y2="${y(v)}"/>`).join('')}
        <polyline points="${pts.map((q, i) => `${x(i).toFixed(2)},${y(q.v).toFixed(2)}`).join(' ')}"/></svg><i class="d-dot"></i></div>
    <div class="acc-tip small"></div>`;
  const plot = $('.acc-plot', el);
  const show = i => {
    const k = i ?? pts.length - 1;
    $('.d-dot', el).style.left = `${x(k)}%`;
    $('.d-dot', el).style.top = `${y(pts[k].v)}%`;
    $('.acc-tip', el).innerHTML = i === null
      ? `<span>Eerst <b>${pct(vs[0])}</b></span><span>Nu <b>${pct(vs.at(-1))}</b></span>`
      : `<span><b>${pct(pts[k].v)}</b> gemiddeld, tot en met ${fmtDate(pts[k].date)}</span>`;
  };
  const at = e => {
    const b = plot.getBoundingClientRect();
    show(Math.round(Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * (pts.length - 1)));
  };
  plot.addEventListener('pointermove', at);
  plot.addEventListener('pointerdown', at);
  plot.addEventListener('pointerleave', () => show(null));
  show(null);
}
