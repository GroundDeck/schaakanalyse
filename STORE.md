# Chrome Web Store (niet-openbaar)

Met een **niet-openbare (unlisted)** vermelding kan iedereen met de link de extensie installeren, maar hij is niet te vinden via zoeken. Chrome werkt hem daarna zelf bij.

## Eenmalig (handwerk, door de eigenaar)

1. **Ontwikkelaarsaccount:** registreer op <https://chrome.google.com/webstore/devconsole> (eenmalig $5). Gebruik eventueel een groep/organisatie-account zodat meerdere mensen kunnen beheren.
2. **Zip maken:** `powershell -File scripts/pack.ps1` → `dist/schaakanalyse-<versie>.zip`.
3. **Nieuw item** → zip uploaden. Vul in:
   - **Zichtbaarheid:** *Niet vermeld* (Unlisted).
   - **Categorie:** Educatief (of Leuk/Games).
   - **Beschrijving:** zie hieronder.
   - **Schermafbeeldingen:** minstens één (1280×800). Maak er een van de review-pagina en van de training.
   - **Privacy:** enig doel = analyse van afgelopen schaakpartijen. Rechtvaardiging per toestemming:
     - `storage`: instellingen en analyses lokaal bewaren.
     - host `api.chess.com`: afgelopen partijen ophalen via de officiële Public API.
     - contentscript op `www.chess.com`: Game Review-knop doorsturen naar deze analyse.
     - Externe code: nee. Gegevensverzameling: geen. Link privacybeleid: `PRIVACY.md` (bijv. via GitHub Pages of een gist; de link moet openbaar te openen zijn).
4. **Indienen ter beoordeling.** Na goedkeuring: kopieer de link en stuur hem naar je vrienden.
5. **Oude, uitgepakte versie verwijderen** in `chrome://extensions` en de Web Store-versie installeren (anders heb je hem twee keer).

## Automatisch publiceren met GitHub Actions

De workflow `.github/workflows/release.yml` draait bij een tag `v*` (bijv. `v1.2.0`). Zonder geheimen bouwt hij alleen de zip (als artifact). Met deze **repository secrets** uploadt en publiceert hij ook:

| Secret | Waar vandaan |
|---|---|
| `CWS_EXTENSION_ID` | ID van het item in de Developer Dashboard (32 letters) |
| `CWS_CLIENT_ID` | Google Cloud Console → project → *Chrome Web Store API* aanzetten → OAuth-client (type *Desktop app*) |
| `CWS_CLIENT_SECRET` | idem |
| `CWS_REFRESH_TOKEN` | eenmalig ophalen met het OAuth-scherm, zie de handleiding van [`chrome-webstore-upload-keys`](https://github.com/fregante/chrome-webstore-upload-keys) |

De upload gebruikt [`chrome-webstore-upload-cli`](https://github.com/fregante/chrome-webstore-upload-cli). Elke nieuwe versie gaat opnieuw langs de beoordeling van Google (meestal binnen een dag).

## Beschrijving voor de Store

> **Mijn Schaakanalyse**: gratis partij-analyse voor je afgelopen chess.com-partijen, met uitleg in gewone taal voor beginners.
>
> - Elke zet beoordeeld (Briljant tot Blunder), met uitleg waarom, ook voor de zetten van je tegenstander.
> - De beste zetten per stelling, met de reden erbij. Beweeg erover om ze op het bord te zien.
> - Probeer een fout opnieuw, of speel vanaf elke stelling verder tegen de computer.
> - Training uit je eigen partijen: mat zien, gratis stukken pakken, blundercheck, en mat met dame of toren zonder pat.
> - Stockfish draait in je eigen browser. Geen account, geen abonnement, geen tracking.
>
> Alleen afgelopen partijen (via de openbare chess.com Public API): hulp tijdens een lopende partij is niet mogelijk.
> Deze extensie is niet verbonden aan of goedgekeurd door chess.com.
