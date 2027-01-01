// Geavanceerde statistieken (opening, tactiek, strategie, eindspel, partijrating).
import { $, $$, h, fmtDate } from './util.js';
import { advancedStats, SKILLS, SKILL_NL } from '../lib/skills.js';
import { clsIcon } from './icons.js';
import { info } from './glossary.js';

const SPEED = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', daily: 'Per dag' };
const GRADE_TEXT = {
  best: 'Veel beter dan je tegenstanders', excellent: 'Beter dan je tegenstanders', good: 'Ongeveer even goed als je tegenstanders',
  inaccuracy: 'Iets zwakker dan je tegenstanders', mistake: 'Zwakker dan je tegenstanders', blunder: 'Hier valt het meest te winnen',
};
const TREND = { up: '<span class="trend up">▲ gaat vooruit</span>', down: '<span class="trend down">▼ gaat achteruit</span>', flat: '<span class="trend">● blijft gelijk</span>' };
const TRAIN = { opening: ['#/openingen', 'Bekijk je openingen'], tactics: ['#/training', 'Oefen tactiek'], strategy: null, endgame: ['#/training', 'Oefen eindspelen'] };
const byDate = (a, b) => (a.date || '').localeCompare(b.date || '');

const num = (v, unit) => (v === null || Number.isNaN(v) ? '–' : unit === '%' ? `${Math.round(v)}%` : v.toFixed(1).replace('.', ','));

// Blok voor de pagina Inzichten. all = alle analyses met een bekende kant.
export function advancedCard(all) {
  const box = h(`<div class="card adv"><div class="adv-head"><div class="section-title">Geavanceerde statistieken ${info('skills')}</div><div class="adv-speeds"></div></div><div class="adv-body"></div></div>`);
  const items = all.filter(a => !a.summaryOnly || a.review).sort(byDate);
  const speeds = Object.keys(SPEED).filter(k => items.filter(a => a.timeClass === k).length >= 3);
  let speed = null;
  const paint = () => {
    $('.adv-speeds', box).innerHTML = speeds.length > 1
      ? [['', 'Alles'], ...speeds.map(k => [k, SPEED[k]])].map(([k, t]) => `<button type="button" class="btn btn-small ${(speed || '') === k ? 'btn-on' : ''}" data-k="${k}">${t}</button>`).join('') : '';
    $$('.adv-speeds [data-k]', box).forEach(b => b.addEventListener('click', () => { speed = b.dataset.k || null; paint(); }));
    const st = advancedStats(speed ? items.filter(a => a.timeClass === speed) : items);
    const body = $('.adv-body', box);
    if (!st || st.n < 3) { body.innerHTML = '<div class="muted">Analyseer minstens 3 partijen, dan zie je hier hoe sterk je opening, tactiek, strategie en eindspel zijn.</div>'; return; }
    body.innerHTML = `${ratingLine(st)}<div class="skill-grid">${SKILLS.map(k => skillCard(k, st.skills[k])).join('')}</div>
      <div class="muted small">Over ${st.n} partijen. Laatste partijen tellen het meest: de beoordeling gaat over je laatste 20, de trend vergelijkt je laatste 10 met de 10 daarvoor.</div>`;
  };
  paint();
  return box;
}

function skillCard(k, s) {
  const link = TRAIN[k];
  return `<div class="skill">
    <div class="skill-top">${s.grade ? clsIcon(s.grade, 30) : '<span class="no-grade">–</span>'}<div><b>${SKILL_NL[k]}</b><div class="muted small">${s.grade ? GRADE_TEXT[s.grade] : 'Nog te weinig partijen'}</div></div>${s.trend ? TREND[s.trend] : ''}</div>
    <table><tr><th></th><th>jij</th><th>zij</th></tr>${s.parts.map(([label, unit, v]) => {
      const cmp = v.me === null || v.opp === null || Math.abs(v.me - v.opp) < (unit === '%' ? 5 : 0.15) ? '' : (v.me > v.opp) === (unit !== 'low') ? 'win' : 'lose';
      return `<tr><td>${label}</td><td class="${cmp}">${num(v.me, unit)}</td><td class="muted">${num(v.opp, unit)}</td></tr>`;
    }).join('')}</table>
    ${link ? `<a href="${link[0]}">${link[1]}</a>` : ''}</div>`;
}

// Partijrating per partij (stippen) met je echte rating als lijn
function ratingLine({ ratings }) {
  if (ratings.length < 3) return '';
  const xs = ratings.slice(-40);
  const all = xs.flatMap(r => [r.game, r.rating]).filter(Boolean);
  const lo = Math.floor(Math.min(...all) / 100) * 100;
  const hi = Math.ceil(Math.max(...all) / 100) * 100;
  const W = 900;
  const H = 150;
  const x = i => 14 + (i / Math.max(1, xs.length - 1)) * (W - 28); // marge = straal van een stip plus wat lucht
  const y = v => H - 14 - ((v - lo) / Math.max(1, hi - lo)) * (H - 28);
  const mean = Math.round(xs.slice(-10).reduce((a, r) => a + r.game, 0) / Math.min(10, xs.length) / 10) * 10;
  return `<div class="gr-line"><div class="gr-text"><b>${mean}</b><span class="muted small">gemiddelde partijrating, laatste ${Math.min(10, xs.length)} partijen ${info('gamerating')}</span></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Partijrating per partij">
      <polyline points="${xs.map((r, i) => (r.rating ? `${x(i).toFixed(1)},${y(r.rating).toFixed(1)}` : '')).filter(Boolean).join(' ')}" fill="none" stroke="#c9c7c3" stroke-width="2.5"/>
      ${xs.map((r, i) => `<a href="#/game/${encodeURIComponent(r.id)}"><circle cx="${x(i).toFixed(1)}" cy="${y(r.game).toFixed(1)}" r="9" fill="#81b64c"><title>${r.game} (${fmtDate(r.date)})</title></circle></a>`).join('')}
    </svg><div class="muted small">Groene stip = partijrating, lijn = je echte rating (${lo} tot ${hi}). Tik op een stip voor de partij.</div></div>`;
}
