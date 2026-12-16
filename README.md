# Stange/Storhamar – rekkeanalyse

Rekkeanalyse for Stange/Storhamar YA (U18 1. div, sesong 2026/27), bygget med React, Vite, TypeScript og Tailwind.

- **Rekkesammensetning:** starter med rekkene fra siste spilte kamp. Du kan endre spillerne eller hente rekkene fra en annen kamp.
- **Hovedfunn:** valgte måletall per rekke, summert over hele sesongen. Rekker med under 10 spillerkamper vises, men kåres ikke.
- **Spillere:** rekke og måletall per kamp for hver spiller.

## Kjøre

```bash
npm install
npm run dev
```

## Data

- **Lokalt** (`npm run dev`): «Oppdater» henter live fra API-et bak live.hockey.no (`sf34-terminlister-prod-app.azurewebsites.net`) via Vite-proxyen `/api`, fordi API-et ikke sender CORS-headere.
- **Publisert** (GitHub Pages): GitHub Actions (`.github/workflows/pages.yml`) kjører `npm run fetch-data` hver natt kl. 03 UTC, ved push til `main` og manuelt (Actions → Publiser → Run workflow). Dataene bygges inn i appen og legges ved som `data.json`, som «Oppdater» henter.
- **Nettleseren:** henter bare når du trykker Oppdater, lagrer i `localStorage` og bruker alltid det nyeste av lagrede og innebygde data. Toppen viser hvor gamle dataene er.

`npm run fetch-data` skriver `src/data/data.json` (innebygd) og `public/data.json`.

| Endepunkt | Innhold |
|---|---|
| `ta/TournamentMatches/?tournamentId=449633` | kampliste |
| `ta/MatchTeamMembers/{matchId}` | laguttak med `lineNumber` |
| `icehockey/Match/Players/{matchId}` | mål, assist, skudd og utvisninger per kamp |
| `icehockey/Match/Goals/{matchId}` | målhendelser med hvem som var på isen ved Stange-mål |
| `icehockey/TournamentPlayers/{tournamentId}` | sesong-+/- per spiller (feltet `points`) |

### Forbehold

- **Stange filtreres på `orgId` 1011062.** Lagforkortelsen «STA» deles med Stavanger IHK 2.
- **Rekke 1–4:** API-et registrerer bare fire rekker, og 5.-løpere står ofte som back på 4. rekke. Rekker fra en kamp vises nøyaktig som i laguttaket. Rettelser (f.eks. back på 4. rekke flyttet til løper på 5. rekke) lagres per kamp i nettleseren og overstyres ikke av nye data.
- **Ingen istid:** API-et har ikke istid.
- **+/- gjelder hele sesongen:** +/- hentes fra `icehockey/TournamentPlayers/{tournamentId}`, der feltet heter `points`. Per kamp finnes det ikke, fordi API-et ikke oppgir hvem som var på isen ved baklengsmål.
- **Ingen PP-tall:** PP-mål og mål uten PP er utelatt, fordi de ikke føres riktig i hockey live.
- **Poeng er individuelle poeng lagt sammen.** Ett mål med to assist fra samme rekke teller 3.
