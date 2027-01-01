# Privacy

*Mijn Schaakanalyse* verzamelt geen persoonsgegevens en stuurt niets naar de makers, behalve als je zelf *Op al je apparaten* aanzet (zie hieronder).

- **Wat wordt opgeslagen:** je chess.com-gebruikersnaam, je instellingen, je analyses, je favoriete partijen en je trainingsvoortgang. Alles staat in je eigen browser (`localStorage`, IndexedDB en `chrome.storage.local`).
- **Op al je apparaten (alleen voor een paar vaste gebruikers, met een code):** zet je dit aan, dan staat een kopie van je analyses, gevonden partijen, favorieten, trainingsvoortgang, live partijen en keuzes ook in een database bij Cloudflare, onder je chess.com-naam. Iedereen met de code kan erbij. Ook kijkt die opslag dan elke paar minuten in de openbare archieven van chess.com of je een nieuwe partij hebt, om die alvast te berekenen. Na te veel verkeerde codes wordt een onherkenbare versie van je IP-adres een uur onthouden.
- **Met wie praat de extensie:** alleen met de openbare chess.com Public API (`https://api.chess.com/pub/...`) om je afgelopen partijen op te halen. Daarbij wordt alleen de gebruikersnaam meegestuurd die in de URL staat.
- **Op chess.com:** het contentscript kijkt alleen naar de partijpagina om de Game Review-knop om te leiden naar deze analyse. Het leest geen wachtwoorden, berichten of andere gegevens.
- **Camera (live bord):** alleen als je hem zelf aanzet. De beelden worden op je eigen toestel bekeken, niet opgeslagen en niet verstuurd.
- **Geen** analytics, advertenties of trackers. De schaakengine (Stockfish) draait lokaal in je browser.
- **Online app:** de bestanden van de app worden geleverd door GitHub Pages. Zoals bij elke website kan GitHub daarbij technische gegevens (zoals je IP-adres) vastleggen; zie de privacyverklaring van GitHub. De app zelf stuurt niets naar GitHub of naar ons.
- **Verwijderen:** verwijder de extensie, of wis de sitegegevens van de extensie in Chrome.

Vragen: via de GitHub-repository.
