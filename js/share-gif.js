// Een moment uit je partij als bewegend plaatje (GIF), om te delen of te bewaren. Alles gebeurt op je eigen apparaat.
// Het tekenen gaat op een canvas, met jouw stukken en bordkleur; lib/gif.js maakt er één bestand van.
import { $, h, esc as escRaw, figHtml, sanWords } from './util.js';
import { ICON, clsIcon } from './icons.js';
import { openSheet } from './sheet.js';
import { squarePos } from './board-ui.js';
import { CLS, fenAt } from '../lib/review.js';
import { wonText } from '../lib/highlights.js';
import { makePalette, GifWriter } from '../lib/gif.js';

const SQ = 64;
const S = SQ * 8;
const BAR = 46;
const W = S;
const H = S + BAR * 2;
const ZOOM = 1.25; // beeldpunten per maat hierboven: scherp genoeg op een telefoon, en toch klein
const FONT = '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
const TYPES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

// De mooiste momenten van deze partij, de beste eerst. me = jouw kleur (null = beide spelers)
export function shareMoments(game, review, me) {
  const n = game.moves.length;
  const last = game.moves[n - 1];
  const score = m => {
    if (me && m.color !== me) return 0;
    if (m.special) return { sacrifice: 100, matename: 95, mate: 70, enpassant: 40 }[m.tag.key] || 80;
    if (m.ply === n && last.san.includes('#')) return 75;
    return { brilliant: 90, great: 60, tricky: 45 }[m.cls] || 0;
  };
  return review.moves.map(m => ({ ply: m.ply, m, score: score(m) })).filter(x => x.score).sort((a, b) => b.score - a.score || b.ply - a.ply).slice(0, 4)
    .map(({ ply, m }) => ({ ply, label: m.special ? m.tag.label : ply === n && last.san.includes('#') ? 'Schaakmat' : CLS[m.cls].label, m }));
}

// ---------- plaatjes laden ----------
const loaded = new Map();
function load(src) {
  if (!loaded.has(src)) loaded.set(src, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('plaatje')); i.src = src; }));
  return loaded.get(src);
}
const svgUrl = svg => `data:image/svg+xml,${encodeURIComponent(svg.includes('xmlns=') ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'))}`;
// De stukken zoals je ze nu op het bord hebt, uit de CSS. Een svg zonder maten tekent niet in elke browser: maten erbij.
async function loadPieces() {
  const probe = h('<div class="cg-wrap" style="position:absolute;width:8px;height:8px;overflow:hidden;visibility:hidden"></div>');
  document.body.append(probe);
  const out = {};
  try {
    await Promise.all(['white', 'black'].flatMap(color => Object.entries(TYPES).map(async ([t, name]) => {
      const el = document.createElement('piece');
      el.className = `${name} ${color}`;
      probe.append(el);
      let src = /url\(["']?(.*?)["']?\)/.exec(getComputedStyle(el).backgroundImage)?.[1];
      const b64 = /^data:image\/svg\+xml;base64,(.*)$/.exec(src || '')?.[1];
      if (b64) {
        const svg = atob(b64);
        if (!/<svg[^>]*\swidth=/.test(svg)) src = `data:image/svg+xml;base64,${btoa(svg.replace('<svg', '<svg width="100" height="100"'))}`;
      }
      out[(color === 'white' ? 'w' : 'b') + t] = await load(src);
    })));
  } finally { probe.remove(); }
  return out;
}

// ---------- tekenen ----------
function parse(fen) {
  const map = new Map();
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let f = 0;
    for (const ch of row) if (+ch) f += +ch; else { map.set('abcdefgh'[f] + (8 - r), (ch === ch.toLowerCase() ? 'b' : 'w') + ch.toLowerCase()); f++; }
  });
  return map;
}
function pill(ctx, x, y, w, hh, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, hh, hh / 2);
  ctx.fillStyle = fill;
  ctx.fill();
}
const goldRim = (ctx, x, y, w, hh) => {
  const g = ctx.createLinearGradient(x, y, x + w, y + hh);
  [[0, '#b97f1f'], [0.28, '#ffe08a'], [0.42, '#fff6d2'], [0.6, '#eab63e'], [0.82, '#a86f16'], [1, '#f6d06a']].forEach(([at, c]) => g.addColorStop(at, c));
  return g;
};

// Geeft een Blob met de GIF: een paar zetten ervoor, het moment zelf en hoe het afloopt (of met `whole` de hele partij)
export async function renderMoment({ game, review, a, ply, whole = false, orientation, onProgress }) {
  const css = getComputedStyle(document.documentElement);
  const light = css.getPropertyValue('--light-sq').trim();
  const dark = css.getPropertyValue('--dark-sq').trim();
  const pieces = await loadPieces();
  const n = game.moves.length;
  const icons = new Map();
  const iconOf = async m => {
    const key = `${m.cls}${m.special ? 'g' : ''}`;
    if (!icons.has(key)) icons.set(key, await load(svgUrl(clsIcon(m.cls, 96)))); // de gouden rand is css, die tekenen we zelf
    return icons.get(key);
  };
  await document.fonts?.ready;

  const cv = document.createElement('canvas');
  cv.width = W * ZOOM;
  cv.height = H * ZOOM;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.scale(ZOOM, ZOOM);
  const xy = sq => { const { col, row } = squarePos(sq, orientation); return [col * SQ, BAR + row * SQ]; };
  const down = orientation === 'white' ? 'w' : 'b';
  const bar = (y, c) => {
    const p = c === 'w' ? a.white : a.black;
    ctx.fillStyle = '#262522';
    ctx.fillRect(0, y, W, BAR);
    ctx.fillStyle = c === 'w' ? '#f4f2ed' : '#121110';
    ctx.beginPath();
    ctx.roundRect(14, y + 14, 18, 18, 5);
    ctx.fill();
    ctx.strokeStyle = '#6a655d';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `600 18px ${FONT}`;
    ctx.fillStyle = '#fff';
    const name = p?.name || (c === 'w' ? 'Wit' : 'Zwart');
    ctx.fillText(name, 42, y + BAR / 2 + 1, S - 130);
    const w = Math.min(S - 130, ctx.measureText(name).width);
    if (p?.rating) { ctx.font = `500 15px ${FONT}`; ctx.fillStyle = '#a19b90'; ctx.fillText(String(p.rating), 50 + w, y + BAR / 2 + 1); }
  };
  // move = de zet die er net staat, slide = { m, k } tijdens het schuiven, tag = [vet, gewoon] in het labeltje
  const draw = async (fen, { move = null, slide = null, tag = null, text = '' } = {}) => {
    const board = parse(fen);
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { ctx.fillStyle = (r + f) % 2 ? dark : light; ctx.fillRect(f * SQ, BAR + r * SQ, SQ, SQ); }
    const m = move && review.moves[move.ply - 1];
    if (move && !slide) for (const sq of [move.from, move.to]) {
      const [x, y] = xy(sq);
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = CLS[m.cls]?.color || '#f7ec5a';
      ctx.fillRect(x, y, SQ, SQ);
      ctx.globalAlpha = 1;
    }
    const moving = slide && [slide.m.from];
    for (const [sq, p] of board) {
      if (moving?.includes(sq)) continue;
      const [x, y] = xy(sq);
      ctx.drawImage(pieces[p], x, y, SQ, SQ);
    }
    if (slide) {
      const [x0, y0] = xy(slide.m.from);
      const [x1, y1] = xy(slide.m.to);
      ctx.drawImage(pieces[board.get(slide.m.from)], x0 + (x1 - x0) * slide.k, y0 + (y1 - y0) * slide.k, SQ, SQ);
    }
    if (move && !slide && m?.cls && tag !== false) {
      const [x, y] = xy(move.to);
      const { col } = squarePos(move.to, orientation);
      const r = 15;
      const cx = Math.min(W - r - 2, x + SQ - 3);
      const cy = Math.max(BAR + r + 2, y + 4);
      if (tag) {
        const [bold, plain] = tag;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.font = `700 18px ${FONT}`;
        const wb = ctx.measureText(bold).width;
        ctx.font = `500 18px ${FONT}`;
        const wp = plain ? ctx.measureText(` ${plain}`).width : 0;
        const w = wb + wp + r * 2 + 20;
        const left = col > 3;
        const px = left ? cx + r - w : cx - r;
        const edge = m.special ? goldRim(ctx, px, cy - r, w, r * 2) : CLS[m.cls].color;
        pill(ctx, px, cy - r, w, r * 2, edge);
        pill(ctx, px + 2, cy - r + 2, w - 4, r * 2 - 4, '#1f1a10');
        const tx = left ? px + 14 : cx + r + 6;
        ctx.font = `700 18px ${FONT}`;
        ctx.fillStyle = m.special ? '#f6cf6c' : '#fff';
        ctx.fillText(bold, tx, cy + 1);
        ctx.font = `500 18px ${FONT}`;
        ctx.fillStyle = '#dcd8d0';
        if (plain) ctx.fillText(` ${plain}`, tx + wb, cy + 1);
      }
      if (m.special) { ctx.beginPath(); ctx.arc(cx, cy, r + 2, 0, 7); ctx.fillStyle = goldRim(ctx, cx - r, cy - r, r * 2, r * 2); ctx.fill(); }
      const ic = m.special ? r - 1.5 : r;
      ctx.drawImage(await iconOf(m), cx - ic, cy - ic, ic * 2, ic * 2);
    }
    if (text) {
      ctx.font = `800 34px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const w = ctx.measureText(text).width + 56;
      const y = BAR + S / 2;
      pill(ctx, (W - w) / 2, y - 34, w, 68, goldRim(ctx, (W - w) / 2, y - 34, w, 68));
      pill(ctx, (W - w) / 2 + 3, y - 31, w - 6, 62, '#1f1a10');
      ctx.fillStyle = '#fff';
      ctx.fillText(text, W / 2, y + 2);
    }
    return ctx.getImageData(0, 0, cv.width, cv.height).data;
  };

  // ---------- het verloop ----------
  const mate = game.moves[n - 1].san.includes('#');
  const from = whole ? 0 : Math.max(0, ply - 3); // twee zetten vooraf, zodat je ziet wat er aan de hand is
  let to = n;
  if (!whole) {
    to = Math.min(n, ply + 2);
    while (to < n && to < ply + 6 && (game.moves[to].captured || game.moves[to - 1].san.includes('+'))) to++; // slaan en schaak uitspelen
    if (mate && n - ply <= 8) to = n;
  }
  bar(0, down === 'w' ? 'b' : 'w');
  bar(BAR + S, down);
  const frames = []; // [beeld, ms]
  const winner = mate ? game.moves[n - 1].color : null;
  frames.push([await draw(fenAt(game, from), from ? { move: { ...game.moves[from - 1], ply: from }, tag: false } : {}), whole ? 700 : 900]);
  for (let i = from + 1; i <= to; i++) {
    const m = { ...game.moves[i - 1], ply: i };
    const rm = review.moves[i - 1];
    const star = !whole ? i === ply : rm.special && (!a.playerColor || rm.color === a.playerColor);
    if (!whole) for (const k of [0.3, 0.62, 0.86]) frames.push([await draw(m.fenBefore, { slide: { m, k } }), 40]);
    const won = rm.tag ? wonText(rm.tag, true) : '';
    const tag = star ? [rm.special ? rm.tag.label : i === n && mate ? 'Schaakmat' : CLS[rm.cls].label, rm.special ? won : ''] : null;
    const show = star || (!whole && rm.special) ? tag : whole ? false : null;
    frames.push([await draw(m.fenAfter, { move: m, tag: show }), star ? 1900 : whole ? 420 : 750]);
    onProgress?.((i - from) / (to - from) * 0.6);
    if (i % 6 === 0) await new Promise(r => setTimeout(r));
  }
  const end = { ...game.moves[to - 1], ply: to };
  const me = a.playerColor;
  const res = to !== n ? '' : mate ? 'Schaakmat!' : { win: 'Gewonnen!', loss: '', draw: 'Remise' }[a.outcome] || '';
  frames.push([await draw(end.fenAfter, { move: end, tag: false, text: res && (!mate || !me || winner === me || whole) ? res : '' }), res ? 2400 : 1500]);

  // kleuren kiezen uit een paar beelden, en dan achter elkaar plakken
  const pick = [0, frames.length >> 1, ...frames.map((f, i) => [f[1], i]).sort((x, y) => y[0] - x[0]).slice(0, 3).map(x => x[1])];
  const gif = new GifWriter(cv.width, cv.height, makePalette([...new Set(pick)].map(i => frames[i][0])));
  for (let i = 0; i < frames.length; i++) {
    gif.add(...frames[i]);
    if (i % 4 === 0) { onProgress?.(0.6 + 0.4 * i / frames.length); await new Promise(r => setTimeout(r)); }
  }
  return new Blob([gif.end()], { type: 'image/gif' });
}

// ---------- het venster ----------
export function openShare(root, { game, review, a, orientation, ply = null }) {
  const best = shareMoments(game, review, a.playerColor);
  if (ply && !best.some(x => x.ply === ply)) best.unshift({ ply, label: 'Deze zet', m: review.moves[ply - 1] });
  const no = m => `${m.moveNo}${m.color === 'w' ? '.' : '...'} ${m.san}`;
  const options = [...best.map(x => ({ key: x.ply, ply: x.ply, html: `${clsIcon(x.m.cls, 18, x.m.special)}<span><b>${escRaw(x.label)}</b><small>${figHtml(no(x.m))}</small></span>`, name: `${x.label} ${no(x.m)}` })),
    { key: 'heel', whole: true, html: `${ICON.play}<span><b>Hele partij</b><small>${Math.ceil(game.moves.length / 2)} zetten</small></span>`, name: 'Hele partij' }];
  const body = h(`<div class="share"><div class="share-view" style="aspect-ratio:${W}/${H}"><div class="progress"><div></div></div></div><div class="share-pick">${options.map((o, i) => `<button type="button" data-i="${i}" title="${escRaw(sanWords(o.name))}">${o.html}</button>`).join('')}</div><div class="share-go"></div></div>`);
  const view = $('.share-view', body);
  const go = $('.share-go', body);
  const made = new Map();
  let now = 0;
  const show = async i => {
    const my = ++now;
    const o = options[i];
    body.querySelectorAll('[data-i]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === i));
    go.innerHTML = '';
    let blob = made.get(i);
    if (!blob) {
      view.innerHTML = '<div class="progress"><div style="width:3%"></div></div>';
      const line = $('.progress div', view);
      try {
        blob = await renderMoment({ game, review, a, ply: o.ply, whole: o.whole, orientation, onProgress: k => { if (my === now) line.style.width = `${Math.round(k * 100)}%`; } });
      } catch (e) {
        console.warn('plaatje maken', e);
        if (my === now) view.innerHTML = '<div class="muted">Het plaatje maken lukte niet in deze browser.</div>';
        return;
      }
      made.set(i, blob);
    }
    if (my !== now || !body.isConnected) return;
    const url = URL.createObjectURL(blob);
    const img = h('<img alt="Voorbeeld van het bewegende plaatje">');
    img.src = url;
    view.replaceChildren(img);
    const other = (a.opponent || 'partij').replace(/[^\w-]+/g, '-');
    const file = new File([blob], `schaak-${other}-${o.whole ? 'partij' : `zet-${Math.ceil(o.ply / 2)}`}.gif`, { type: 'image/gif' });
    const can = navigator.canShare?.({ files: [file] });
    const save = h(`<a class="btn ${can ? '' : 'btn-green'}" download="${file.name}" href="${url}">Opslaan</a>`);
    if (can) {
      const b = h(`<button type="button" class="btn btn-green">${ICON.share} Delen</button>`);
      b.addEventListener('click', () => navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') save.click(); }));
      go.append(save, b);
    } else go.append(save);
  };
  body.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) show(+b.dataset.i); });
  openSheet(root, 'Deel een moment', body, () => { now++; });
  show(ply ? Math.max(0, options.findIndex(o => o.ply === ply)) : 0);
}
