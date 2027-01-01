-- Cloudopslag van Mijn Schaakanalyse (Cloudflare D1). Mag vaker worden uitgevoerd.
-- rev = volgnummer per gebruiker: een apparaat vraagt alles wat na zijn laatste rev kwam. dev = het apparaat dat het bewaarde.
CREATE TABLE IF NOT EXISTS items (
  user TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL,
  rev INTEGER NOT NULL, t INTEGER NOT NULL, gone INTEGER NOT NULL DEFAULT 0, dev TEXT NOT NULL, data TEXT,
  PRIMARY KEY (user, kind, id)
);
CREATE UNIQUE INDEX IF NOT EXISTS items_rev ON items (user, rev);
CREATE TABLE IF NOT EXISTS seq (user TEXT PRIMARY KEY, rev INTEGER NOT NULL);
-- mislukte pogingen per (gehasht) IP-adres en uur, tegen het raden van de code
CREATE TABLE IF NOT EXISTS fails (ip TEXT NOT NULL, hour INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (ip, hour));
CREATE TABLE IF NOT EXISTS status (k TEXT PRIMARY KEY, v TEXT NOT NULL); -- hoe het staat met het berekenen (calc.js)
