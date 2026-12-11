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

## Import da Figma dell’11/12/2026

File Figma `pyP9uaGT9tfmgsfX7I6dj0`. I PNG sono in `inbox/` con l’ID logico come nome. Pose, avatar e fondali sono il render del nodo a scala 1 con fondo trasparente, cioè quello che si vede in Figma. Fa eccezione `char.paolo.pose.taichi-saluto`: nel frame la figura è tagliata alle ginocchia, quindi il file è il riempimento originale del nodo, a figura intera.

### Cast

| ID | Nodo Figma | Nome in Figma |
|---|---|---|
| `char.andrea-m.avatar` | 540:133 | Avatar · Andrea M · Baddie |
| `char.andrea-m.pose.frontale` | 369:1470 | Posa · Frontale |
| `char.andrea-m.pose.tre-quarti` | 369:1472 | Posa · Tre quarti |
| `char.andrea-m.pose.variante-02` | 584:388 | Andrea M · Variante 02 |
| `char.francesco.avatar` | 540:137 | Avatar · Francesco · Neutro |
| `char.francesco.pose.frontale` | 306:16 | Posa · Frontale |
| `char.francesco.pose.rilassata` | 306:17 | Posa · Rilassata |
| `char.francesco.pose.con-taccuino` | 306:18 | Posa · Con taccuino |
| `char.danilo.avatar` | 540:145 | Avatar · Danilo · Sorridente |
| `char.danilo.pose.rilassata` | 332:16 | Posa · Rilassata |
| `char.danilo.pose.braccia-incrociate` | 332:17 | Posa · Braccia incrociate |
| `char.danilo.pose.occhiali` | 332:18 | Posa · Occhiali |
| `char.marina-v.avatar` | 540:154 | Avatar · Marina V · Baddie |
| `char.marina-v.pose.rilassata` | 343:16 | Posa · Rilassata |
| `char.marina-v.pose.braccia-incrociate` | 343:17 | Posa · Braccia incrociate |
| `char.marina-v.pose.spallaccio` | 343:18 | Posa · Spallaccio |
| `char.fabio.avatar` | 540:184 | Avatar · Fabio · Sorridente |
| `char.fabio.pose.rilassata` | 349:16 | Posa · Rilassata |
| `char.fabio.pose.braccia-incrociate` | 349:17 | Posa · Braccia incrociate |
| `char.fabio.pose.gesto` | 349:18 | Posa · Gesto |
| `char.edoardo.avatar` | 540:162 | Avatar · Edoardo · Neutro |
| `char.edoardo.pose.frontale` | 364:16 | Posa · Frontale |
| `char.edoardo.pose.rilassata` | 364:17 | Posa · Rilassata |
| `char.edoardo.pose.polsino` | 364:18 | Posa · Polsino |
| `char.matteo.pose.variante-01` | 584:356 | Matteo · Variante 01 |
| `char.gianluca.pose.variante-01` | 584:368 | Gianluca · Variante 01 |
| `char.cristina-p.pose.variante-01` | 584:381 | Cristina P · Variante 01 |

In `content/characters/andrea-m.json` la posa «rilassata» usa `char.andrea-m.pose.variante-02`: il nodo 369:1471 («Posa · Rilassata») contiene un foglio con più figure e non è stato importato.

### Prologo e ambientazioni

| ID | Nodo Figma | Nome in Figma |
|---|---|---|
| `bg.laghetto.cascatelle` | 487:3 | Fondale · Cascatelle e Fungo (stessa immagine di `bg.fungo`) |
| `char.paolo.pose.taichi-saluto` | 489:4 | Paolo · Saluto, piano americano |
| `bg.eur.palasport` | 396:11 | Palazzo dello Sport, nel frame 551:7 (1920×1279) |
| `bg.eur.colosseo-quadrato` | 565:2 | Palazzo della Civiltà Italiana, nel frame 565:7 |
| `bg.eur.viale-europa` | 565:8 | Laghetto con i palazzi scuri, nel frame 570:13 |
| `bg.eur.laghetto-obelisco` | 543:2 | Laghetto con l’obelisco in fondo (1920×1920) |

### Non importati

| Nodo Figma | Motivo |
|---|---|
| 369:1471 | Andrea M · Posa · Rilassata: foglio con più figure |
| 389:8 | «Fungo» dalla strada: è la stessa immagine di `bg.fungo.strada` |
| 584:357–361 | Matteo · Varianti 02–06: fogli con quattro figure |
| 584:369–373 | Gianluca · Varianti 02–06: fogli con più figure |
| 584:375 | Marta · Variante 01: figura singola, ma con capelli lisci lunghi, diversi dalle pose e dall’avatar in gioco |
| 584:376–380 | Marta · Varianti 02–06: fogli con quattro figure |
| 584:397, 584:401–404 | Sabrina · Varianti 01 e 04–07: fogli con più figure |
| 584:399 | Sabrina · Variante 02: figura singola, ma con volto e capelli diversi dalle pose e dall’avatar in gioco |
| 584:400 | Sabrina · Variante 03: il nodo non ha contenuto visibile |
| 584:382–384 | Cristina P · Varianti 02–04: fogli con più figure, la 03 tagliata ai lati |
| 584:385 | Cristina P · Variante 05: il nodo non ha contenuto visibile |
| 584:386 | Andrea M · Variante 01: foglio con più figure |
| 584:389–393 | Andrea M · Varianti 03–07: fogli con due figure |
