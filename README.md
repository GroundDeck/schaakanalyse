# Mijn Schaakanalyse

Chrome-extensie die je **afgelopen** chess.com-partijen analyseert, zoals Game Review, maar dan gratis en met uitleg voor beginners in gewone taal (Nederlands).

- **Analyse per zet:** Stockfish 19 (lite, WASM) draait in je eigen browser. Elke zet krijgt een beoordeling (Briljant … Blunder) met uitleg, voor jou én voor je tegenstander.
- **Goede zetten per stelling:** de beste kandidaten, met waarom ze goed zijn. Beweeg erover om ze op het bord te zien, klik om verder te spelen.
- **Probeer opnieuw / speel vanaf hier** tegen de computer op het niveau van je tegenstander.
- **Training:** mat met dame/toren (met pat-waarschuwing), mat zien, gratis stukken pakken, blundercheck en gewonnen stellingen afmaken. De oefenstof komt uit je eigen partijen; de app wijst aan wat je het meest helpt.
- **Geluid** bij zetten (eigen, gesynthetiseerde geluiden).
- Op chess.com opent de knop *Game Review* bij een afgelopen partij deze analyse (uit te zetten).

## Fair play

Alleen **afgelopen** partijen: de app haalt partijen op uit de openbare archieven (chess.com Public API, `api.chess.com/pub/...`). Lopende partijen staan daar niet in, dus engine-hulp tijdens een partij kan niet. Geen andere chess.com-endpoints, geen nagebootste browser-identiteit.

## Installeren

- **Vrienden:** via de (niet-openbare) link in de Chrome Web Store. Updates komen dan vanzelf.
- **Zelf ontwikkelen:** `chrome://extensions` → Ontwikkelaarsmodus → *Uitgepakte extensie laden* → kies deze map. Na een wijziging: op het herlaad-icoon klikken.

## Nieuwe versie uitbrengen

1. Verhoog `version` in `manifest.json` (bijv. `1.1.0` → `1.2.0`).
2. Commit, tag en push: `git tag v1.2.0 && git push --follow-tags`.
3. De GitHub Action bouwt de zip en zet hem in de Chrome Web Store (zie [STORE.md](STORE.md) voor de eenmalige instellingen). Iedereen met de extensie krijgt de update binnen een paar uur automatisch.

Zip lokaal maken (zonder publiceren): `powershell -File scripts/pack.ps1` → `dist/`.

## Mappen

| Map | Inhoud |
|---|---|
| `index.html`, `js/`, `css/` | De app (review, training, inzichten) |
| `lib/` | Logica zonder DOM (werkt ook in Node): beoordeling, uitleg, training, bot |
| `ext/` | Achtergrond- en contentscript van de extensie |
| `vendor/` | Stockfish 19 lite, chess.js, chessground (zie `vendor/LICENTIES.md`) |
| `data/` | Openingsnamen (lichess, CC0) |

## Licentie

GPL-3.0 (Stockfish en chessground zijn GPL-3.0). Zie [LICENSE](LICENSE) en `vendor/LICENTIES.md`.
Niet verbonden aan chess.com.
