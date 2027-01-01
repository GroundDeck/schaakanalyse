# Mijn Schaakanalyse

Analyse van je **afgelopen** chess.com-partijen, zoals Game Review, maar gratis en met uitleg voor beginners in gewone taal (Nederlands).

- **Je partijen als kaarten** met de eindstelling en de uitslag als icoon. Op een breed scherm zie je ernaast meteen het verloop en de belangrijke momenten; met de pijltjestoetsen (omhoog en omlaag) loop je er snel doorheen en met Enter open je een partij. Bij elke partij staan je nieuwe rating en hoeveel die omhoog of omlaag ging. Erboven zie je je potjes en ratingverschil van vandaag, deze week en deze maand, met een grafiekje.
- **Potje nog niet in je lijst?** Bij **Nieuwe partij** vul je de naam van je tegenstander in. Een net gespeeld potje staat bij chess.com soms al bij je tegenstander, maar nog niet bij jou.
- **Op al je apparaten:** analyses, favorieten, training en keuzes gelijk houden tussen je telefoon, tablet en computer (Instellingen). Een potje gaat meteen naar de cloud zodra je het vindt of het geanalyseerd is. Nieuwe potjes worden ook berekend als de app dicht is. Werkt met een eigen gratis opslag bij Cloudflare en alleen voor een paar vaste gebruikers; zie [`sync/`](sync/worker.js) en [`cloud.yml`](.github/workflows/cloud.yml).
- **Favorieten:** tik op de ster bij een partij (of druk op S) en vind hem altijd terug met de sterknop naast het zoeken, ook als hij van maanden geleden is. Bij een favoriet kun je een notitie zetten; die staat op de kaart en je kunt erop zoeken.
- **Analyse per zet:** Stockfish 19 (lite, WASM) draait in je eigen browser. Elke zet krijgt een beoordeling (Briljant … Blunder) met uitleg, voor jou én voor je tegenstander.
- **Uitleg die laat zien waarom:** per zet lees je wat de zet doet (penning, vork, centrum, dekken, dreiging …), waarom hij goed of slecht is en waarom een andere zet beter was. Pijlen en gekleurde velden wijzen het aan, en met **Laat zien** speelt het bord het vervolg af.
- **Op je telefoon:** de uitspraak staat boven het bord, met de zetten als schuifstrook en grote knoppen voor terug en verder eronder, zodat alles tegelijk in beeld past.
- **Zetten per soort:** klik in het overzicht op bijvoorbeeld *Briljant* of *Blunder* en je ziet al die zetten van jou en je tegenstander.
- **Duidelijk einde:** bij de laatste zet laat het bord zien of het mat, opgave, tijd of remise is en wie er wint.
- **Partijrating en vaardigheden:** per partij een schatting van je niveau en een beoordeling voor opening, tactiek, strategie en eindspel, voor jou én je tegenstander. Bij **Inzichten** staan ze over al je partijen, met de trend.
- **Briljante zetten:** een verzameling van je mooiste zetten: briljant, geweldig, speciaal (vork, penning, ...) en lastig.
- **Goede zetten per stelling** met de reden erbij; beweeg erover om ze op het bord te zien.
- **Live bord:** kijk je mee bij twee anderen aan een echt bord? Speel hun zetten na en zie per zet de beoordeling. Je kunt het bord draaien, de beste volgende zet aan- of uitzetten, en halverwege instappen: zet de stelling goed, dan telt alleen wat daarna komt.
- **Partijen aan het bord bewaren:** vul de namen in en je vindt elke live partij later terug om verder te gaan of te analyseren. In de spelermodus kan er een schaakklok mee, die vanzelf wisselt na een zet.
- **Camera leest mee (proef):** richt je telefoon schuin van boven op een echt bord en de app zoekt het bord en leest de zetten zelf af. Uit de hand mag: de overlay beweegt met het bord mee, zodat je ziet of alles goed gevolgd wordt. Velden waar iets anders staat dan in de app worden rood. In de *spelermodus* blijft de analyse verborgen tot na de partij. Stap je halverwege in, dan leest *Lees de stelling met de camera* (bij *Stukken goed zetten*) waar de stukken staan; jij verbetert de fouten.
- **Probeer opnieuw / speel vanaf hier** tegen de computer op het niveau van je tegenstander. Tot en met ~1500 speelt hij als een mens: hij kiest de zetten, en maakt de fouten, die mensen op dat niveau ook echt maken ([Maia](https://github.com/CSSLab/maia-chess)). Daarboven speelt Stockfish.
- **Automatisch analyseren:** staat de app open, dan worden nieuwe afgelopen partijen vanzelf geanalyseerd. Met **Alle X analyseren** werk je je recente partijen in één keer bij. Per partij: **Opnieuw analyseren** of je kant wijzigen.
- **Deel een moment:** de app zoekt je mooiste momenten uit een partij en maakt er een bewegend plaatje (GIF) van, met jouw stukken en bordkleur. De hele partij kan ook. Het plaatje wordt op je eigen apparaat gemaakt.
- **Tijd per zet:** naast de klok zie je hoe lang een zet duurde, en in het overzicht hoe lang je meestal denkt. Ging een fout er in een paar seconden uit terwijl je tijd genoeg had, dan staat dat bij de uitleg.
- **Speciale zetten:** een vork, penning, offer, gevangen stuk of mat met een naam krijgt een labeltje op het bord, alleen als het ook echt werkt. Speciale zetten van jou en van je tegenstander worden goud, en in het overzicht staan ze bij elkaar.
- **Training van vandaag:** één knop, tien korte oefeningen door elkaar: basisoefeningen, fouten uit je eigen partijen en puzzels, met de meeste aandacht voor wat bij jou vaak misgaat. Je ziet hoeveel dagen op rij je oefende.
- **Oefen je potje:** de twee of drie momenten die je het meest kostten, meteen na de analyse opnieuw op het bord.
- **Training per onderdeel:** basisoefeningen met zo min mogelijk stukken (mat in 1, trapjesmat, mat met dame/toren, pion naar de overkant, een stuk voor afmaken, remise houden, twee lopers, dame tegen pion en torenstellingen) en oefeningen uit je eigen partijen (mat zien, gratis stukken, blundercheck, gewonnen stelling afmaken). De app wijst aan wat je het meest helpt. Bij elke oefening kun je de oplossing, je eigen poging en het verloop zet voor zet naspelen, met uitleg per zet; de eerste zet komt meteen op het bord. Ook andere goede zetten dan die van de computer tellen, en als je idee net niet werkt staat er "Bijna goed" met de reden.
- **Tussenstand bij elke oefening:** ook bij de training, puzzels, openingen en de coach laat de balk naast het bord zien wie er beter staat. Bij de namen staat welke stukken iemand meer heeft dan de ander, en hoeveel punten dat scheelt.
- **Opwarmen voor je potje:** drie minuten met een paar makkelijke puzzels, een lijn uit je opening met wit en met zwart, en één ding om op te letten.
- **Openingen leren:** 17 bekende openingen (onder andere London, Italiaans, Spaans, Schots, damegambiet, Siciliaans, Frans, Caro-Kann en Koningsindisch), elk met een eigen pagina: hoe het bord eruitziet, waarom je hem zou spelen en wat je tegenstander kan doen. Elke lijn eerst voorgedaan met uitleg, daarna uit je hoofd. Het voorbeeld kun je altijd opnieuw bekijken, en wat je kent komt na steeds meer dagen terug. Aan het eind zie je wat je plan is, met pijlen. Met **Andere zet** doe je zelf een zet voor de tegenpartij en zie je jouw beste antwoord. Ook 18 bekende valletjes, en een overzicht van waar je in je eigen partijen van je opening afwijkt.
- **Vrij oefenen:** speel een opening op het bord en de tegenpartij antwoordt vanzelf, met de zetten die jouw tegenstanders echt speelden. Met per zet je eigen score, je openingen per familie en fouten die je vaker maakt.
- **Voor beginners:** elke zet met een eigen icoontje van het stuk, ook pionzetten (of met letter, zie Instellingen), uitleg in gewone woorden als je over een zet beweegt, ⓘ-knopjes en een pagina **Uitleg** (wat betekent +1,5, wat is nauwkeurigheid …).
- **Puzzels:** bijna 7000 puzzels uit de open database van Lichess, op jouw niveau, per thema (vork, penning, mat …) of als snelle ronde op tijd. Je puzzelrating groeit mee.
- **Speel met de coach:** een partij tegen de computer met uitleg bij elke zet. Gaat het mis, dan houdt de coach je tegen, laat hij zien waarom en kun je je zet terugnemen.
- **Zo dicht mogelijk bij chess.com:** dezelfde soorten zetten (ook **Lastig** ⁉), en net als bij chess.com hangt de beoordeling af van je rating: voor beginners zijn Geweldig en Briljant ruimer, en een Blunder telt alleen als je materiaal verliest of mat toestaat.
- **Bord zoals je gewend bent:** kies je bordkleur (groen, bruin, blauw …) en stukken (standaard onze eigen set *Helder*). Paardenpijlen lopen als een L, oranje pijlen laten tactiek zien (vork, aftrekschaak, penning), en Briljante/Geweldige/Lastige zetten krijgen een korte animatie. Met **Overzicht** (of de toets O) ga je terug naar de belangrijke momenten.
- **Levendige stukken:** een stuk schuift snel met een kort spoor achter zich aan, een geslagen stuk wordt groot en lost op, een pion schuift door en wordt dan pas dame. Bij schaak licht de lijn naar de koning op en bij mat valt hij om. Kijk je een partij terug, dan trillen stukken die zomaar geslagen kunnen worden. Te druk? Kies bij Instellingen *Rustig* of *Uit*.
- **Naam bij tactiek:** maakt een zet een vork, penning, spies of aftrekaanval die ook bij de beste verdediging materiaal wint, dan klapt het icoontje even uit met de naam en wat het oplevert ("Vork, wint de toren"). Ook bij mat in een paar zetten en een gratis dame of toren. Uit te zetten bij Instellingen.
- Echte houtgeluiden bij zetten, met keuze uit drie klanken. Op een iPhone kun je kiezen of je ze ook in de stille modus hoort.

**Waar draait de engine?** In je eigen browser, op je eigen computer (WebAssembly in Web Workers). GitHub levert alleen de bestanden; er gaat geen partij of zet naar een server. Hoe sneller je computer, hoe sneller de analyse.

**Online app:** <https://grounddeck.github.io/schaakanalyse/>

## Installeren

1. **Open de online app** (link hierboven) en vul je chess.com-gebruikersnaam in. Dat is alles: de app werkt zichzelf bij, je hebt altijd de nieuwste versie.
2. **Optioneel: de hulpextensie voor chess.com.** Daarmee opent de *Game Review*-knop op chess.com (en een groene knop *Mijn analyse* rechtsonder) meteen deze analyse.
   1. Download `schaakanalyse-hulpextensie.zip` bij de nieuwste [Release](../../releases/latest) en pak hem uit in een vaste map (bijv. `Documenten\schaakanalyse-hulpextensie`).
   2. Ga in Chrome naar `chrome://extensions`, zet rechtsboven **Ontwikkelaarsmodus** aan.
   3. Klik **Uitgepakte extensie laden** en kies de uitgepakte map.
   4. Klaar. De hulpextensie opent alleen de online app, dus hij hoeft bijna nooit opnieuw. Komt er toch een nieuwe, dan staat dat bij de release.

Je analyses, favorieten en voortgang staan in je eigen browser. Ander apparaat of andere browser? Gebruik bij **Instellingen** de knop **Back-up maken** en daar **Back-up terugzetten**.

## Fair play

Van chess.com alleen **afgelopen** partijen: de app haalt partijen op uit de openbare archieven (chess.com Public API, `api.chess.com/pub/...`). Lopende partijen staan daar niet in, dus engine-hulp tijdens je eigen online partij krijg je hier niet. Het live bord is bedoeld om mee te kijken bij anderen; help de spelers niet tijdens hun partij. Geen andere chess.com-endpoints, geen nagebootste browser-identiteit.

## Hoe updates werken

| Wat | Hoe het bijwerkt |
|---|---|
| Online app (`index.html`, `js/`, `lib/`, …) | Elke push naar `main` zet de GitHub Action *Website* online via GitHub Pages. Binnen een paar minuten heeft iedereen de nieuwe versie. |
| Hulpextensie (`extension/`) | Verandert zelden. Nieuwe versie: tag `vX.Y.Z` pushen → de Action *Release* zet een zip bij de releases. |
| Volledige extensie (map root, `manifest.json`) | Werkt offline, voor eigen ontwikkeling. Werkt zichzelf niet bij. |

Zips lokaal maken: `powershell -File scripts/pack.ps1` → `dist/`.

## Zelf ontwikkelen

- Volledige extensie: `chrome://extensions` → *Uitgepakte extensie laden* → deze map. Na een wijziging: herladen.
- Hulpextensie tegen een lokale server testen: in de opties van de hulpextensie bij *Geavanceerd* het app-adres op `http://localhost:8765/` zetten.

## Mappen

| Map | Inhoud |
|---|---|
| `index.html`, `js/`, `css/` | De app (review, live bord, training, openingen, inzichten) |
| `lib/` | Logica zonder DOM (werkt ook in Node): beoordeling, uitleg, training, openingen, geluid, bot |
| `extension/` | Hulpextensie (opent de online app) + het contentscript voor chess.com |
| `ext/` | Achtergrondscript van de volledige extensie |
| `vendor/` | Stockfish 19 lite, chess.js, chessground (zie `vendor/LICENTIES.md`) |
| `scripts/stukken.mjs` | Tekent de eigen stukkenset en de stukicoontjes voor in de tekst |
| `data/` | Openingsnamen (lichess, CC0), puzzels, geluiden (zie `data/sounds/LICENTIES.md`) en de Maia-netwerken voor de menselijke tegenstander (gemaakt met `scripts/maia.py`) |

## Licentie

GPL-3.0 (Stockfish, chessground en Maia zijn GPL-3.0). Zie [LICENSE](LICENSE) en `vendor/LICENTIES.md`. Privacy: zie [PRIVACY.md](PRIVACY.md).
Niet verbonden aan chess.com.
