# Sorgenti degli asset di gioco

| Cartella | Contenuto | Versionata |
|---|---|---|
| `inbox/` | File messi a mano. **Il nome del file è l'ID logico** (`bg.fungo.png`, `prop.petalo.svg`, `sfx.clacson.mp3`). | sì |
| `figma/` | Download di `npm run sync:figma`. | no |
| `illustrati/` | Fondali e auto disegnati da `scripts/fondali/genera.mjs` (`node scripts/fondali/genera.mjs`). | sì |
| `segnaposto/` | SVG generati da `scripts/make-placeholders.mjs`. | sì |

`npm run sync:assets` normalizza tutto in `assets/game/` e aggiorna `content/assets.manifest.json`.
A parità di ID vince l'inbox, poi Figma, poi l'illustrazione generata, poi il segnaposto.

## Luigi a piedi e guardaroba

Gli asset raster di Luigi sono stati creati con ImageGen a partire dalle pose già in uso. Il modello in pianta usa `char.luigi.walk-head`. Colori, tessuti e accessori restano modificabili nei campi «Outfit in pianta» e «Cappello in pianta» degli oggetti.

- **Testa in pianta.** Testa isolata del Luigi di riferimento. Proiezione ortografica a circa 64° sopra l’orizzontale, naso verso destra, cranio rasato e lineamenti fedeli. Vinile satinato, sfondo trasparente, senza vestiti o ombre esterne.
- **Pose 03, 07, 12, 13.** Rimuovere solo il cappellino già dipinto. Ricostruire il cranio rasato dal ritratto di Luigi, conservando occhiali, espressione, vestiti, accessori e posa intera su fondo trasparente.
- **Cappellino blu.** Cappellino di stoffa blu visto da tre quarti, con visiera all’indietro, cinturino e cuciture visibili. Accessorio isolato su fondo trasparente.

## Autoradio della 500

Il fondale `bg.autoradio-500` è creato con ImageGen. Prompt di produzione: inquadratura larga dall’interno di una Fiat 500 F degli anni Sessanta, con volante avorio a due razze e tachimetro tondo a sinistra, pannello in lamiera crema libero sulla destra, rivestimenti vinilici bordeaux e luce dell’alba sui palazzi dell’EUR. Resa da set in miniatura, con metallo e riflessi controllati. I comandi e il display sono disegnati dal gioco. [Riferimento per l’abitacolo](https://www.autobelle.it/en/archive/Fiat_500_F_interior_and_dashboard_of_a_1967_car_49567.xhtml)
