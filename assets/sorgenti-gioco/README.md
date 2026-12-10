# Sorgenti degli asset di gioco

| Cartella | Contenuto | Versionata |
|---|---|---|
| `inbox/` | File messi a mano. **Il nome del file è l'ID logico** (`bg.fungo.png`, `prop.petalo.svg`, `sfx.clacson.mp3`). | sì |
| `figma/` | Download di `npm run sync:figma`. | no |
| `illustrati/` | Fondali e auto disegnati da `scripts/fondali/genera.mjs` (`node scripts/fondali/genera.mjs`). | sì |
| `segnaposto/` | SVG generati da `scripts/make-placeholders.mjs`. | sì |

`npm run sync:assets` normalizza tutto in `assets/game/` e aggiorna `content/assets.manifest.json`.
A parità di ID vince l'inbox, poi Figma, poi l'illustrazione generata, poi il segnaposto.
