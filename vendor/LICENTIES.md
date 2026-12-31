# Externe onderdelen (vendor)

| Bestand | Bron | Versie | Licentie |
|---|---|---|---|
| stockfish-19-lite-single.js/.wasm | npm `stockfish` (nmrugg/stockfish.js) | 19.0.1 | GPL-3.0 |
| chess.js | npm `chess.js` | 1.4.0 | BSD-2-Clause |
| chessground.js + css | npm `@lichess-org/chessground` | 10.5.0 | GPL-3.0 |
| inter.woff2 (lettertype Inter, latin) | npm `@fontsource-variable/inter` | 6.0.1 | OFL-1.1 (inter-LICENSE.txt) |
| ../css/pieces-eigen.css + ../js/piece-icons.js | zelf getekend (scripts/stukken.mjs) | - | GPL-3.0, net als de app |
| ../css/pieces.css: modern | cburnett (Colin M.L. Burnett), kleuren/randen aangepast | - | GPL-2.0+ |
| ../css/pieces.css: merida | Armando Hernandez Marroquin, via lichess-org/lila | - | GPL-2.0+ |
| ../css/pieces.css: chessnut | github.com/LexLuengas/chessnut-pieces, via lichess-org/lila | - | Apache-2.0 |
| ../data/maia/1100, 1500, 1900.bin | github.com/CSSLab/maia-chess (McIlroy-Young, Sen, Kleinberg, Anderson), gewichten afgerond op 8 bits met scripts/maia.py | maia_weights | GPL-3.0 |
| ../data/puzzles.json | database.lichess.org (keuze door scripts/puzzels.mjs) | 2026-12 | CC0 |
| ../data/openings.json | github.com/lichess-org/chess-openings | master | CC0 |

De extensie als geheel valt daardoor onder GPL-3.0 (zie ../LICENSE). De broncode van de app zit leesbaar in het pakket; de broncode van Stockfish staat op github.com/nmrugg/stockfish.js en github.com/official-stockfish/Stockfish, die van chessground op github.com/lichess-org/chessground, die van Maia op github.com/CSSLab/maia-chess.

Bijwerken: `npm install stockfish` in een tijdelijke map en de lite-single bestanden hierheen kopiëren.
