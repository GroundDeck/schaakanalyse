// Cloudopslag van Mijn Schaakanalyse: bewaart per gebruiker losse onderdelen (potjes, favorieten, voortgang) in D1.
// GET  /usage?user=..                  hoe vol de opslag zit en hoeveel een potje gemiddeld inneemt
// GET  /calc?user=..                   welk potje van jou nu berekend wordt, welke nog wachten, en het nieuwste volgnummer (rev)
// GET  /items?user=..&since=..&dev=..   alles wat na volgnummer `since` is bewaard, in stukken van PAGE
// POST /items?user=..&dev=..            [{ kind, id, t, gone?, data?, base? }]; geeft terug wat is aangenomen
// Met base (volgnummer waarop je verder werkt) telt een onderdeel alleen als niemand er intussen aan zat; zonder base wint
// de nieuwste t. De server kijkt alleen in data bij gevonden potjes (game): samenvoegen doet de app (lib/cloud-merge.js).
import { saveItems } from './save.js';
import { colorOf } from '../lib/chesscom.js';
export { Calc } from './calc.js';

const PAGE = 40;
const KINDS = new Set(['analysis', 'game', 'fav', 'live', 'pref', 'doc']);
const MAX_BODY = 1_200_000;
const MAX_DATA = 600_000;
const MAX_FAILS = 20;
const LIMIT = 500_000_000; // een gratis D1-database
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Max-Age': '86400' };

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
async function same(a, b) {
  const [x, y] = await Promise.all([sha(a), sha(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

// null = in orde, anders het antwoord. De code staat nooit in het adres, alleen in de kop van het verzoek.
async function refuse(req, env, user) {
  if (!env.SYNC_CODE) return json({ error: 'setup' }, 503);
  const ip = [...(await sha(`${env.SYNC_CODE}|${req.headers.get('CF-Connecting-IP') || ''}`)).slice(0, 8)].map(b => b.toString(16).padStart(2, '0')).join('');
  const hour = Math.floor(Date.now() / 3600000);
  const row = await env.DB.prepare('SELECT n FROM fails WHERE ip = ? AND hour = ?').bind(ip, hour).first();
  if (row?.n >= MAX_FAILS) return json({ error: 'wait' }, 429);
  // de app stuurt de code gecodeerd (een kop kan geen letters als é bevatten)
  if (!await same((req.headers.get('Authorization') || '').replace(/^Bearer /, ''), encodeURIComponent(env.SYNC_CODE.trim()))) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM fails WHERE hour < ?').bind(hour),
      env.DB.prepare('INSERT INTO fails (ip, hour, n) VALUES (?, ?, 1) ON CONFLICT (ip, hour) DO UPDATE SET n = n + 1').bind(ip, hour),
    ]);
    return json({ error: 'code' }, 401);
  }
  return env.USERS.split(',').includes(user) ? null : json({ error: 'user' }, 403);
}

// Hoe staat het met het berekenen (sync/calc.js)? Alleen tijden en aantallen, geen namen.
const calcStatus = async env => JSON.parse((await env.DB.prepare("SELECT v FROM status WHERE k = 'calc'").first().catch(() => null))?.v || 'null');

// De opslag is van alle gebruikers samen. Een potje = het gemiddelde van je laatste 100, plus wat de database er zelf omheen nodig heeft.
async function usage(env, user) {
  const [all, last] = await env.DB.batch([
    env.DB.prepare("SELECT count(CASE WHEN kind = 'analysis' THEN 1 END) AS games, count(CASE WHEN kind = 'analysis' AND user = ?1 THEN 1 END) AS mine, coalesce(sum(length(data)), 0) AS bytes FROM items").bind(user),
    env.DB.prepare("SELECT avg(length(data)) AS size FROM (SELECT data FROM items WHERE user = ?1 AND kind = 'analysis' ORDER BY rev DESC LIMIT 100)").bind(user),
  ]);
  const { games, mine, bytes } = all.results[0];
  const used = all.meta.size_after;
  const extra = bytes > 1_000_000 ? Math.min(1.5, Math.max(1, used / bytes)) : 1.15; // bij weinig gegevens zegt de verhouding nog niets
  return { used, limit: LIMIT, games, mine, perGame: Math.round((last.results[0].size || 10000) * extra) };
}

// Gevonden potjes die nog niet in de lijst bij chess.com staan (kind 'game'): uitpakken, zodat calc.js ze kan uitrekenen
async function foundGames(items, user) {
  const out = [];
  for (const x of items) {
    if (x.kind !== 'game' || x.gone) continue;
    try {
      const g = x.data.startsWith('z:')
        ? await new Response(new Blob([Uint8Array.from(atob(x.data.slice(2)), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
        : JSON.parse(x.data);
      if (g.id === x.id && typeof g.pgn === 'string' && Number.isFinite(g.endTime) && Number.isFinite(g.plies) && colorOf(g, user)) out.push(g);
    } catch (e) { console.error('potje', x.id, e); }
  }
  return out;
}

function clean(list) {
  if (!Array.isArray(list) || !list.length || list.length > 100) return null;
  const out = [];
  const seen = new Set();
  for (const x of list) {
    const ok = x && KINDS.has(x.kind) && typeof x.id === 'string' && /^[\w-]{1,80}$/.test(x.id) && Number.isSafeInteger(x.t) && x.t >= 0
      && (x.base === undefined || Number.isSafeInteger(x.base)) && (x.gone || (typeof x.data === 'string' && x.data.length <= MAX_DATA));
    if (!ok || seen.has(x.kind + x.id)) return null;
    seen.add(x.kind + x.id);
    out.push({ kind: x.kind, id: x.id, t: x.t, gone: x.gone ? 1 : 0, data: x.gone ? null : x.data, base: x.base ?? null });
  }
  return out;
}

export default {
  async fetch(req, env, ctx) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(req.url);
    if (url.pathname === '/') return json({ app: 'schaakanalyse-sync', ready: !!env.SYNC_CODE, calc: await calcStatus(env) });
    if (!['/items', '/usage', '/calc'].includes(url.pathname)) return json({ error: 'path' }, 404);
    const user = (url.searchParams.get('user') || '').toLowerCase();
    const dev = (url.searchParams.get('dev') || '').slice(0, 40);
    try {
      const no = await refuse(req, env, user);
      if (no) return no;
      if (url.pathname === '/calc') {
        const [work, top] = await Promise.all([env.CALC.getByName('calc').progress(user), env.DB.prepare('SELECT max(rev) AS rev FROM items WHERE user = ?1').bind(user).first()]);
        return json({ ...work, rev: top?.rev || 0 });
      }
      if (url.pathname === '/usage') return json(await usage(env, user));
      if (req.method === 'GET') {
        const since = Math.max(0, parseInt(url.searchParams.get('since'), 10) || 0);
        // Wat dit apparaat zelf bewaarde, hoeft niet terug (behalve voortgang: daar werkt het op verder)
        const { results } = await env.DB.prepare(`SELECT kind, id, rev, t, gone, CASE WHEN dev = ?1 AND kind <> 'doc' THEN NULL ELSE data END AS data
          FROM items WHERE user = ?2 AND rev > ?3 ORDER BY rev LIMIT ${PAGE}`).bind(dev, user, since).all();
        const more = results.length === PAGE;
        ctx.waitUntil(env.CALC.getByName('calc').wake().catch(e => console.error('calc', e))); // rekent verder als de app dicht is
        return json({ items: results, more, calc: more ? null : await calcStatus(env) });
      }
      if (req.method !== 'POST') return json({ error: 'method' }, 405);
      const body = await req.text();
      if (body.length > MAX_BODY) return json({ error: 'size' }, 413);
      let items;
      try { items = clean(JSON.parse(body)); } catch { items = null; }
      if (!items) return json({ error: 'body' }, 400);
      const saved = await saveItems(env.DB, user, dev, items);
      const games = await foundGames(items, user);
      if (games.length) ctx.waitUntil(env.CALC.getByName('calc').add(user, games).catch(e => console.error('calc', e)));
      return json({ saved });
    } catch (e) {
      console.error(e);
      return json({ error: 'server' }, 500);
    }
  },
};
