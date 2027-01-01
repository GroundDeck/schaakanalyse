// Onderdelen bewaren in D1, in één transactie: eerst volgnummers reserveren, dan alles bewaren wat nieuwer is (of, met base,
// op de juiste versie verder werkt). Geeft terug wat is aangenomen: [{ kind, id, rev }]
export async function saveItems(db, user, dev, items) {
  const [, saved] = await db.batch([
    db.prepare('INSERT INTO seq (user, rev) VALUES (?1, ?2) ON CONFLICT (user) DO UPDATE SET rev = rev + ?2').bind(user, items.length),
    db.prepare(`INSERT INTO items (user, kind, id, rev, t, gone, dev, data)
      SELECT ?1, j.value ->> 'kind', j.value ->> 'id', s.rev - ?2 + 1 + j.key, j.value ->> 't', j.value ->> 'gone', ?3, j.value ->> 'data'
      FROM json_each(?4) j JOIN seq s ON s.user = ?1
      LEFT JOIN items o ON o.user = ?1 AND o.kind = j.value ->> 'kind' AND o.id = j.value ->> 'id'
      WHERE CASE WHEN j.value ->> 'base' IS NULL THEN j.value ->> 't' > coalesce(o.t, -1) ELSE j.value ->> 'base' = coalesce(o.rev, 0) END
      ON CONFLICT (user, kind, id) DO UPDATE SET rev = excluded.rev, t = excluded.t, gone = excluded.gone, dev = excluded.dev, data = excluded.data
      RETURNING kind, id, rev`).bind(user, items.length, dev, JSON.stringify(items)),
  ]);
  return saved.results;
}
