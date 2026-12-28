// Klein dashboard boven je partijen: potjes en ratingverschil van vandaag, deze week en deze maand, met een lijntje.
// In een smalle kolom (telefoon) staan er alleen de drie vakjes; tik op een vakje en het lijntje klapt open.
import { $, $$, esc, h, rateDiff, fmtDate } from './util.js';
import { PERIODS, TEMPO_NL, periodStarts, progressSince, temposOf } from '../lib/progress.js';

let period = 'month'; // blijft staan als de lijst opnieuw getekend wordt
let tempo = null;

const potjes = n => `${n} ${n === 1 ? 'potje' : 'potjes'}`;

// Het ratinglijntje. Eén stap per potje; aanwijzen of slepen laat zien welk potje het was.
function chart(p, box) {
  const pts = p.points;
  if (pts.length < 2) {
    box.innerHTML = `<div class="d-none muted small">${p.n ? 'Nog te weinig potjes om de rating voor een lijntje.' : 'Nog geen potjes in deze periode.'}</div>`;
    return;
  }
  const all = pts.map(x => x.rating);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = Math.max(4, (hi - lo) * 0.12, (20 - (hi - lo)) / 2); // een verschil van 3 punten mag geen berg lijken
  const x = i => (i / (pts.length - 1)) * 100;
  const y = r => 100 - ((r - lo + pad) / (hi - lo + 2 * pad)) * 100;
  const line = pts.map((q, i) => `${x(i).toFixed(2)},${y(q.rating).toFixed(2)}`).join(' ');
  box.innerHTML = `<div class="d-plot" role="img" aria-label="Je rating ging van ${all[0]} naar ${all.at(-1)}; laagste ${lo}, hoogste ${hi}">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <line class="d-base" x1="0" x2="100" y1="${y(all[0])}" y2="${y(all[0])}"/><polyline points="${line}"/></svg>
      <i class="d-dot"></i></div>
    <div class="d-ends small"><span>${all[0]}</span><span class="d-tip"></span><b>${all.at(-1)}</b></div>`;
  const plot = $('.d-plot', box);
  const dot = $('.d-dot', box);
  const tip = $('.d-tip', box);
  const show = i => {
    const q = pts[i ?? pts.length - 1];
    dot.style.left = `${x(i ?? pts.length - 1)}%`;
    dot.style.top = `${y(q.rating)}%`;
    if (i === null) { tip.textContent = lo === hi ? '' : `laagste ${lo}, hoogste ${hi}`; return; }
    const r = q.rec;
    tip.innerHTML = r ? `<b>${q.rating}</b> ${rateDiff(q.rating - pts[i - 1]?.rating)} tegen ${esc((r.playerColor === 'w' ? r.black : r.white)?.name || '?')}, ${fmtDate(r.date)}` : `<b>${q.rating}</b> bij het begin`;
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

// el = het vak op de startpagina; records = partijen van (minstens) deze en de vorige maand
export function paintDashboard(el, records) {
  const tempos = temposOf(records);
  if (!tempos.length) { el.hidden = true; return; }
  el.hidden = false;
  if (!tempos.includes(tempo)) tempo = null;
  const wasOpen = !!$('.dash.open', el);
  const cur = tempo || tempos[0];
  const starts = periodStarts();
  const stats = Object.fromEntries(PERIODS.map(([k]) => [k, progressSince(records, cur, starts[k])]));
  const root = h(`<section class="dash${wasOpen ? ' open' : ''}" aria-label="Je ontwikkeling">
    <div class="d-cells">${PERIODS.map(([k, label]) => `<button type="button" class="d-cell" data-p="${k}"><small>${label}</small>
      <span class="d-diff">${stats[k].diff === null ? '<b class="rdiff">–</b>' : rateDiff(stats[k].diff).replace(/ title="[^"]*"/, '')}</span><small>${potjes(stats[k].n)}</small></button>`).join('')}</div>
    <div class="d-more"><div class="d-sum small"></div><div class="d-chart"></div></div></section>`);
  const paint = () => {
    const p = stats[period];
    for (const b of $$('.d-cell', root)) b.setAttribute('aria-pressed', b.dataset.p === period);
    const score = [[p.win, 'gewonnen'], [p.loss, 'verloren'], [p.draw, 'gelijk']].filter(([n]) => n).map(([n, t]) => `${n} ${t}`).join(', ');
    $('.d-sum', root).innerHTML = `${tempos.length > 1
      ? `<select aria-label="Tempo">${tempos.map(t => `<option value="${t}" ${t === cur ? 'selected' : ''}>${TEMPO_NL[t] || esc(t)}</option>`).join('')}</select>`
      : `<b>${TEMPO_NL[cur] || esc(cur)}</b>`}<span>${score}</span>`;
    $('select', root)?.addEventListener('change', e => { tempo = e.target.value; paintDashboard(el, records); });
    chart(p, $('.d-chart', root));
  };
  for (const b of $$('.d-cell', root)) {
    b.addEventListener('click', () => {
      // nog een keer op hetzelfde vakje klapt het lijntje weer dicht (alleen zichtbaar in een smalle kolom)
      const again = b.dataset.p === period && root.classList.contains('open');
      period = b.dataset.p;
      root.classList.toggle('open', !again);
      paint();
    });
  }
  paint();
  el.replaceChildren(root);
}
