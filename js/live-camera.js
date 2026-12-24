// Camera bij het live bord: beeld tonen, de hoeken van het bord aanwijzen, en de zetten laten aflezen (lib/move-tracker.js).
// Alles gebeurt op het toestel zelf; er wordt niets opgenomen of verstuurd.
import { Chess } from '../vendor/chess.js';
import { BoardWatcher, makeCamera, smooth } from '../lib/board-vision.js';
import { MoveTracker } from '../lib/move-tracker.js';
import { pvToSan } from '../lib/game.js';
import { $, h, esc as escRaw, figText } from './util.js';
import { ICON } from './icons.js';
import * as store from './store.js';

const esc = s => escRaw(figText(s));
const SIZE = 384; // langste kant van het beeld waarmee gerekend wordt
const TICK_MS = 250;
const GLIDE_MS = 1100; // animatie van een zet in de overlay
const CORNERS = ['a8', 'h8', 'h1', 'a1']; // met de klok mee, gezien vanaf wit
const FIG = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const ERRORS = {
  NotAllowedError: 'Geen toestemming voor de camera. Sta de camera toe voor deze site en probeer het opnieuw.',
  NotFoundError: 'Geen camera gevonden op dit toestel.',
  NotReadableError: 'De camera is al in gebruik door een andere app.',
};

// app: { position(): { fen, prevFen, lastUci, over, busy }, addMoves(ucis, replace), undo(), orientation(), closed() }
export class LiveCamera {
  constructor(el, app) {
    this.el = el;
    this.app = app;
    this.phase = 'start'; // 'start' | 'corners' | 'follow'
    this.overlay = store.setting('camOverlay');
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.el.innerHTML = `<div class="cam">
      <div class="cam-view"><video playsinline muted></video><canvas></canvas><div class="cam-handles"></div></div>
      <div class="cam-status" role="status"></div><div class="cam-bar"></div></div>`;
    this.video = $('video', el);
    this.top = $('canvas', el);
    this.video.addEventListener('resize', () => this.onVideoSize());
    this.onVisible = () => { if (document.visibilityState === 'visible') this.wake(); };
    document.addEventListener('visibilitychange', this.onVisible);
    this.start();
  }

  async start() {
    this.status('Camera starten…');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Deze browser geeft geen toegang tot de camera.');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } } });
      if (this.dead) { stream.getTracks().forEach(t => t.stop()); return; }
      this.stream = stream;
      this.video.srcObject = stream;
      stream.getVideoTracks()[0].addEventListener('ended', () => { if (!this.dead) this.fail('De camera is gestopt.'); });
      await this.video.play();
      this.wake();
      this.askCorners();
      this.loop();
      this.draw();
    } catch (e) {
      if (!this.dead) this.fail(ERRORS[e.name] || e.message);
    }
  }
  fail(text) {
    this.stop();
    this.status(text);
    this.bar([['Opnieuw proberen', () => { this.phase = 'start'; this.start(); }, 'btn-green btn-go'], ['Sluiten', () => this.app.closed()]]);
  }
  stop() {
    clearTimeout(this.loopT);
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
    this.lock?.release().catch(() => {});
    this.lock = null;
  }
  destroy() {
    this.dead = true;
    document.removeEventListener('visibilitychange', this.onVisible);
    this.stop();
    this.el.innerHTML = '';
  }
  // Scherm aan houden zolang de camera meekijkt; na terugkomen in de app opnieuw nodig
  async wake() {
    if (this.dead || !this.stream) return;
    this.video.play().catch(() => {});
    try { this.lock = await navigator.wakeLock?.request('screen'); } catch { /* niet erg: dan gaat het scherm vanzelf uit */ }
  }

  status(text, cls = '') {
    const el = $('.cam-status', this.el);
    if (el.innerHTML !== text) el.innerHTML = text;
    el.className = `cam-status ${cls}`;
  }
  bar(buttons) {
    const el = $('.cam-bar', this.el);
    el.innerHTML = '';
    for (const [html, fn, extra = ''] of buttons.filter(Boolean)) {
      const b = h(`<button type="button" class="btn btn-small ${extra}">${html}</button>`);
      b.addEventListener('click', fn);
      el.append(b);
    }
  }

  // ---------- hoeken aanwijzen ----------
  size() {
    const k = SIZE / Math.max(this.video.videoWidth, this.video.videoHeight, 1);
    return [Math.round(this.video.videoWidth * k), Math.round(this.video.videoHeight * k)];
  }
  onVideoSize() {
    const { videoWidth: w, videoHeight: hgt } = this.video;
    if (!w) return;
    const view = $('.cam-view', this.el);
    view.style.aspectRatio = `${w} / ${hgt}`;
    view.style.setProperty('--ratio', w / hgt);
    if (this.phase === 'follow') this.askCorners('Het beeld is gedraaid.');
  }
  askCorners(why = '') {
    this.phase = 'corners';
    this.onVideoSize();
    // punten als deel van het beeld (0..1), in de volgorde linksboven, rechtsboven, rechtsonder, linksonder
    const saved = store.setting('camCorners');
    this.points ||= saved?.points || [[0.25, 0.25], [0.75, 0.25], [0.9, 0.8], [0.1, 0.8]];
    this.turn ??= saved ? saved.turn : (this.app.orientation() === 'white' ? 0 : 2);
    this.status(`${why ? `${escRaw(why)} ` : ''}Sleep de vier punten naar de hoeken van het speelveld (de 64 velden, zonder rand). Draai tot de stukken op hun plek vallen.`);
    this.bar([
      [`${ICON.retry} Draai`, () => { this.turn = (this.turn + 1) % 4; this.drawHandles(); }],
      ['Klopt, volg de zetten', () => this.follow(), 'btn-green btn-go'],
      ['Sluiten', () => this.app.closed()],
    ]);
    this.drawHandles();
  }
  corners() {
    const [w, hgt] = this.size();
    return Object.fromEntries(CORNERS.map((_, i) => [CORNERS[(i + this.turn) % 4], [this.points[i][0] * w, this.points[i][1] * hgt]]));
  }
  drawHandles() {
    const box = $('.cam-handles', this.el);
    box.innerHTML = '';
    if (this.phase !== 'corners') return;
    this.points.forEach((pt, i) => {
      const el = h(`<div class="cam-handle"><span>${CORNERS[(i + this.turn) % 4]}</span></div>`);
      const place = () => { el.style.left = `${pt[0] * 100}%`; el.style.top = `${pt[1] * 100}%`; };
      place();
      el.addEventListener('pointerdown', e => {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        // verschuiven ten opzichte van waar je begon: je vinger hoeft niet precies op het punt te liggen
        let [x, y] = [e.clientX, e.clientY];
        const move = ev => {
          const r = box.getBoundingClientRect();
          pt[0] = Math.max(0, Math.min(1, pt[0] + (ev.clientX - x) / r.width));
          pt[1] = Math.max(0, Math.min(1, pt[1] + (ev.clientY - y) / r.height));
          [x, y] = [ev.clientX, ev.clientY];
          place();
        };
        el.addEventListener('pointermove', move);
        const end = () => el.removeEventListener('pointermove', move);
        el.addEventListener('pointerup', end, { once: true });
        el.addEventListener('pointercancel', end, { once: true });
      });
      box.append(el);
    });
  }

  // ---------- volgen ----------
  follow() {
    const [w, hgt] = this.size();
    try { this.watcher = new BoardWatcher(this.corners(), w, hgt); } catch {
      this.status('Deze hoeken kunnen niet kloppen. Leg elk punt op een andere hoek van het bord, zonder te kruisen.', 'warn');
      return;
    }
    store.setSetting('camCorners', { points: this.points, turn: this.turn });
    this.tracker = new MoveTracker(this.watcher);
    this.phase = 'follow';
    this.options = null;
    this.seen = null;
    this.drawHandles();
    this.say('Ik kijk mee. Doe een zet op het bord en haal je hand weg.');
    this.followBar();
  }
  followBar() {
    if (this.phase !== 'follow') return;
    this.bar([
      ...(this.options || []).map(o => [esc(o.sans.join(' + ')), () => this.accept(o.ucis), 'btn-green btn-go']),
      this.seen && !this.options && ['Klopt niet', () => this.wrong()],
      [`${ICON.eye} Overlay`, () => { this.overlay = !this.overlay; store.setSetting('camOverlay', this.overlay); this.followBar(); }, this.overlay ? 'active' : ''],
      ['Hoeken', () => this.askCorners()],
      ['Camera uit', () => this.app.closed()],
    ]);
  }
  say(text, cls = '') { this.said = text; this.status(text, cls); }

  grab() {
    const [w, hgt] = this.size();
    if (!w) return null;
    if (this.canvas.width !== w || this.canvas.height !== hgt) { this.canvas.width = w; this.canvas.height = hgt; }
    this.ctx.drawImage(this.video, 0, 0, w, hgt);
    return smooth(this.ctx.getImageData(0, 0, w, hgt));
  }
  loop() {
    if (this.dead || !this.stream) return;
    try { this.step(); } catch (e) { console.warn('Camera', e); }
    this.loopT = setTimeout(() => this.loop(), TICK_MS);
  }
  step() {
    if (this.phase !== 'follow' || this.video.paused) return;
    const pos = this.app.position();
    if (pos.busy) return;
    const frame = this.grab();
    if (!frame) return;
    if (this.fen !== pos.fen) { // zet erbij of eraf, hier of met de hand op het scherm
      this.fen = pos.fen;
      this.options = null;
      this.seen = null;
      this.followBar();
    }
    const { state, diff, action } = this.tracker.tick(frame, pos);
    if (action?.type === 'moves') return this.accept(action.ucis, action.replace);
    if (action?.type === 'undo') {
      this.seen = null;
      this.app.undo();
      return this.say('Zet teruggenomen.');
    }
    if (action?.type === 'ask') {
      this.options = action.options;
      this.say('Welke zet was dit? Staat hij er niet bij, doe hem dan op het bord hierboven.', 'warn');
      return this.followBar();
    }
    if (state === 'moving') this.status(this.options ? this.said : 'Er beweegt iets…');
    else if (state === 'same') {
      if (this.options) { this.options = null; this.followBar(); this.say('Ik kijk mee.'); }
      this.status(this.said);
    } else if (diff > 0.4) this.status('Het hele beeld is anders. Is de telefoon verschoven? Leg dan de hoeken opnieuw goed.', 'warn');
    else if (!this.options) this.status('Ik zie een verandering, maar nog geen zet die past.');
  }
  accept(ucis, replace = false) {
    const pos = this.app.position();
    const from = replace ? pos.prevFen : pos.fen;
    const sans = pvToSan(from, ucis, ucis.length);
    if (sans.length !== ucis.length) return; // stelling is intussen veranderd
    this.options = null;
    this.seen = { fen: from, ucis };
    this.glide = { fen: from, ucis, t0: performance.now() };
    this.app.addMoves(ucis, replace);
    this.fen = this.app.position().fen;
    this.tracker.mark(this.fen);
    this.say(`Gezien: <b>${esc(sans.join(' en '))}</b>`, 'ok');
    this.followBar();
  }
  // Wat het laatst gelezen is klopt niet: weghalen en opnieuw kijken, zonder die zet
  wrong() {
    const { fen, ucis } = this.seen;
    this.tracker.reject(fen, ucis.join(' '));
    this.seen = null;
    for (const _ of ucis) this.app.undo();
    this.say('Weggehaald. Ik kijk opnieuw…');
    this.followBar();
  }

  // ---------- overlay ----------
  draw() {
    if (this.dead || !this.stream) return;
    this.raf = requestAnimationFrame(() => this.draw());
    const now = performance.now();
    if (now - (this.drawn || 0) < 40) return; // 25 beelden per seconde is genoeg
    this.drawn = now;
    const c = this.top;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(c.clientWidth * dpr);
    const hgt = Math.round(c.clientHeight * dpr);
    if (c.width !== w || c.height !== hgt) { c.width = w; c.height = hgt; }
    const x = c.getContext('2d');
    x.clearRect(0, 0, w, hgt);
    const setting = this.phase === 'corners';
    if (!setting && !(this.phase === 'follow' && this.overlay)) return;
    const [sw, sh] = this.size();
    if (!sw) return;
    let view = this.watcher;
    if (setting) {
      const camera = makeCamera(this.corners(), sw, sh);
      if (!camera) return;
      view = { camera, outline: BoardWatcher.prototype.outline };
    }
    const k = w / sw;
    const path = pts => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a * k, b * k) : x.moveTo(a * k, b * k))); };
    x.lineWidth = dpr;
    x.strokeStyle = 'rgba(163, 209, 96, .75)';
    for (let i = 0; i <= 8; i++) {
      path([view.camera.project(i, 0), view.camera.project(i, 8)]); x.stroke();
      path([view.camera.project(0, i), view.camera.project(8, i)]); x.stroke();
    }
    const at = sq => [sq.charCodeAt(0) - 96.5, +sq[1] - 0.5];
    const piece = (X, Y, p, hot) => {
      path(view.outline(X, Y, p.type));
      x.closePath();
      x.fillStyle = hot ? 'rgba(255, 170, 0, .45)' : p.color === 'w' ? 'rgba(255, 255, 255, .28)' : 'rgba(92, 139, 255, .32)';
      x.strokeStyle = hot ? '#ffaa00' : p.color === 'w' ? '#fff' : '#5c8bff';
      x.lineWidth = (hot ? 2.5 : 1.5) * dpr;
      x.fill();
      x.stroke();
      const [a, b] = view.camera.project(X, Y, 0);
      x.font = `${13 * dpr}px sans-serif`;
      x.textAlign = 'center';
      x.lineWidth = 3 * dpr;
      x.strokeStyle = '#000a';
      x.strokeText(FIG[p.type], a * k, b * k);
      x.fillStyle = p.color === 'w' ? '#fff' : '#9db8ff';
      x.fillText(FIG[p.type], a * k, b * k);
    };
    // Tijdens een zet: de stelling ervoor, en het stuk schuift van veld naar veld
    const g = this.glide;
    const elapsed = g ? now - g.t0 : Infinity;
    const step = g ? Math.floor(elapsed / GLIDE_MS) : 0;
    const chess = new Chess(g && step < g.ucis.length ? g.fen : this.app.position().fen);
    let moving = null;
    if (g && step < g.ucis.length) {
      const mv = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      for (const u of g.ucis.slice(0, step)) chess.move(mv(u));
      moving = mv(g.ucis[step]);
    } else this.glide = null;
    for (const p of chess.board().flat().filter(Boolean)) if (p.square !== moving?.from) piece(...at(p.square), p, false);
    if (moving) {
      const t = Math.min(1, (elapsed % GLIDE_MS) / (GLIDE_MS * 0.75));
      const e = t * t * (3 - 2 * t);
      const [[x0, y0], [x1, y1]] = [at(moving.from), at(moving.to)];
      piece(x0 + (x1 - x0) * e, y0 + (y1 - y0) * e, chess.get(moving.from), true);
    }
  }
}
