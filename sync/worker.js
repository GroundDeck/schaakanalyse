// Cloudopslag van Mijn Schaakanalyse: bewaart per gebruiker losse onderdelen (potjes, favorieten, voortgang) in D1.
// GET  /items?user=..&since=..&dev=..   alles wat na volgnummer `since` is bewaard, in stukken van PAGE
// POST /items?user=..&dev=..            [{ kind, id, t, gone?, data?, base? }]; geeft terug wat is aangenomen
// Met base (volgnummer waarop je verder werkt) telt een onderdeel alleen als niemand er intussen aan zat; zonder base wint
// de nieuwste t. De server kijkt niet in data: samenvoegen doet de app (lib/cloud-merge.js).
const PAGE = 40;
const KINDS = new Set(['analysis', 'fav', 'live', 'pref', 'doc']);
const MAX_BODY = 1_200_000;
const MAX_DATA = 600_000;
const MAX_FAILS = 20;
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
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(req.url);
    if (url.pathname === '/') return json({ app: 'schaakanalyse-sync', ready: !!env.SYNC_CODE });
    if (url.pathname !== '/items') return json({ error: 'path' }, 404);
    const user = (url.searchParams.get('user') || '').toLowerCase();
    const dev = (url.searchParams.get('dev') || '').slice(0, 40);
    try {
      const no = await refuse(req, env, user);
      if (no) return no;
      if (req.method === 'GET') {
        const since = Math.max(0, parseInt(url.searchParams.get('since'), 10) || 0);
        // Wat dit apparaat zelf bewaarde, hoeft niet terug (behalve voortgang: daar werkt het op verder)
        const { results } = await env.DB.prepare(`SELECT kind, id, rev, t, gone, CASE WHEN dev = ?1 AND kind <> 'doc' THEN NULL ELSE data END AS data
          FROM items WHERE user = ?2 AND rev > ?3 ORDER BY rev LIMIT ${PAGE}`).bind(dev, user, since).all();
        return json({ items: results, more: results.length === PAGE });
      }
      if (req.method !== 'POST') return json({ error: 'method' }, 405);
      const body = await req.text();
      if (body.length > MAX_BODY) return json({ error: 'size' }, 413);
      let items;
      try { items = clean(JSON.parse(body)); } catch { items = null; }
      if (!items) return json({ error: 'body' }, 400);
      // Eén transactie: eerst volgnummers reserveren, dan alles bewaren wat nieuwer is (of op de juiste versie verder werkt)
      const [, saved] = await env.DB.batch([
        env.DB.prepare('INSERT INTO seq (user, rev) VALUES (?1, ?2) ON CONFLICT (user) DO UPDATE SET rev = rev + ?2').bind(user, items.length),
        env.DB.prepare(`INSERT INTO items (user, kind, id, rev, t, gone, dev, data)
          SELECT ?1, j.value ->> 'kind', j.value ->> 'id', s.rev - ?2 + 1 + j.key, j.value ->> 't', j.value ->> 'gone', ?3, j.value ->> 'data'
          FROM json_each(?4) j JOIN seq s ON s.user = ?1
          LEFT JOIN items o ON o.user = ?1 AND o.kind = j.value ->> 'kind' AND o.id = j.value ->> 'id'
          WHERE CASE WHEN j.value ->> 'base' IS NULL THEN j.value ->> 't' > coalesce(o.t, -1) ELSE j.value ->> 'base' = coalesce(o.rev, 0) END
          ON CONFLICT (user, kind, id) DO UPDATE SET rev = excluded.rev, t = excluded.t, gone = excluded.gone, dev = excluded.dev, data = excluded.data
          RETURNING kind, id, rev`).bind(user, items.length, dev, JSON.stringify(items)),
      ]);
      return json({ saved: saved.results });
    } catch (e) {
      console.error(e);
      return json({ error: 'server' }, 500);
    }
  },
};
