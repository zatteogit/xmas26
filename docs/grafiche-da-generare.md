# Grafiche da generare

Queste grafiche oggi sono segnaposto disegnati dal codice (forme, avatar tondi, guantoni a cerchio). Il gioco funziona già: quando un file con l'ID giusto arriva nell'inbox, prende il posto del segnaposto senza toccare il codice.

Vanno generate fuori da qui (Nano Banana, GPT Image o simili) partendo dalle foto del cast in Figma XXXmas26, così i personaggi restano riconoscibili.

> **Stato (10/12/2026): consegnate tutte.** Le 52 grafiche sono nella tavola Figma «Grafiche di gioco · 52 asset» (pagina Grafiche, nodo 588:2), ogni riquadro col nome dell'ID. Sono state scaricate in `assets/sorgenti-gioco/inbox/` e collegate: pugilato e bici (`trials/sfida-daniele`), fondale e auto del Gran Premio, officina (layout `officina`), icone dei ricambi, cappello di Natale, 23 abiti in alta risoluzione. Il resto di questa pagina resta come riferimento per rigenerarle.

## Come consegnarle

1. Salva il file con il nome indicato in tabella (PNG con trasparenza, tranne i fondali che possono essere WebP o JPG).
2. Mettilo in `assets/sorgenti-gioco/inbox/` e lancia `npm run sync:assets`. In alternativa caricalo dallo Studio, scheda **Asset**.
3. Per le figure delle prove fisiche, apri lo Studio → **Prove** → «La sfida di Daniele» e scegli il file nel campo indicato nell'ultima colonna. Le icone dei ricambi e i fondali con ID già esistente si aggiornano da soli.

## Stile comune (da incollare in ogni prompt)

> Stesso stile delle figure del cast: action figure anni '80 in plastica e vinile, giunture visibili, vestiti in tessuto vero, fotografata in studio con luce morbida. Sfondo trasparente (oppure verde uniforme #00ff00 da scontornare). Nessuna scritta, nessun logo, nessun marchio. Figura intera, non tagliata, centrata, con margine attorno.

Allegare sempre come riferimento la foto della figura del personaggio (Figma, pagina del cast), altrimenti il viso cambia.

## 1. Pugilato — Daniele visto di fronte

Bozza attuale: la posa «braccia incrociate» di Daniele al centro del ring, con due guantoni rossi disegnati ai lati che si alzano per annunciare il colpo. Inquadratura: figura intera frontale, alta circa 720 px sul palco 1920×1080, i piedi a 120 px dal bordo basso. Tutte le figure devono avere la **stessa altezza e gli stessi piedi nello stesso punto**, altrimenti nel passaggio da una all'altra la figura salta.

Formato per tutte: PNG trasparente, 900×1400 px, piedi al centro in basso.

| File | Cosa mostra | Prompt (dopo lo stile comune) | Campo nello Studio |
|---|---|---|---|
| `char.daniele.box.guardia.png` | In guardia | Daniele in canotta e pantaloncini da pugile, guantoni rossi, di fronte, in guardia: guantoni davanti al mento, ginocchia appena piegate, sguardo di sfida divertito. | Incontro di pugilato → Figure → In guardia |
| `char.daniele.box.sinistro.png` | Carica il sinistro | Stessa figura, stessa inquadratura: carica un gancio con il suo braccio sinistro (a destra per chi guarda), spalla arretrata, guantone alto e ben visibile, busto inclinato da quel lato. | … → Carica il sinistro |
| `char.daniele.box.destro.png` | Carica il destro | Come sopra ma con il braccio destro (a sinistra per chi guarda). | … → Carica il destro |
| `char.daniele.box.montante.png` | Carica il montante | Stessa figura: si abbassa sulle gambe, entrambi i guantoni bassi all'altezza dei fianchi, pronto a salire con un montante. | … → Carica il montante |
| `char.daniele.box.colpo.png` | Colpo sferrato | Stessa figura: braccio teso verso la camera, guantone enorme in primo piano per la prospettiva, espressione soddisfatta. | … → Colpo sferrato |
| `char.daniele.box.scoperto.png` | Scoperto | Stessa figura: sbilanciato in avanti dopo aver mancato il colpo, guantoni bassi, occhi sgranati, bocca aperta. | … → Scoperto dopo la schivata |
| `char.daniele.box.colpito.png` | Colpito | Stessa figura: testa girata di lato, smorfia comica, un guantone davanti al viso. Niente sangue, niente lividi. | … → Colpito |
| `prop.guantoni.png` | Guantoni di chi gioca | Due guantoni da boxe azzurro polvere visti da dietro, in soggettiva, come li vede chi li indossa: polsi in basso, pugni verso l'alto. 1800×840 px, trasparente. | … → Guantoni di chi gioca |
| `bg.ring.webp` | Fondale | Ring di pugilato in miniatura, come un giocattolo, visto dal centro del quadrato verso l'angolo: tre corde bianche orizzontali, tappeto chiaro, palestra buia sullo sfondo con un fascio di luce dall'alto. Nessuna persona. 1920×1080. | … → Fondale |

## 2. Bici — Luigi e Daniele di profilo

Bozza attuale: bicicletta stilizzata a linee con l'avatar tondo del personaggio al posto del ciclista. Inquadratura: di profilo, rivolti **verso destra**, alti circa 420 px sul palco. Le ruote girano solo nel segnaposto: con la figura generata la bici è ferma, basta la strada che scorre.

Formato: PNG trasparente, 1000×800 px, ruote appoggiate al bordo basso.

| File | Cosa mostra | Prompt (dopo lo stile comune) | Campo nello Studio |
|---|---|---|---|
| `char.luigi.bici.png` | Luigi in bici | Luigi su una bici da corsa azzurro polvere, di profilo rivolto a destra, piegato sul manubrio, in camicia con le maniche arrotolate e casco, espressione concentrata. Bici intera visibile. | Gara in bici → Chi gioca in bici |
| `char.daniele.bici.png` | Daniele in bici | Daniele su una bici da corsa gialla, di profilo rivolto a destra, in piedi sui pedali, completo da ciclista, sorriso da chi sa di vincere. Bici intera visibile. | Gara in bici → Avversario in bici |
| `bg.ciclabile.webp` | Fondale | Cielo e orizzonte dell'EUR al mattino visti da una strada: pini, il profilo del Palazzo della Civiltà in lontananza, luce calda. La metà bassa dell'immagine resta vuota (ci va la strada). 1920×1080. | Gara in bici → Fondale |

## 3. Icone dei ricambi e della casa

Bozza attuale: quadrato colorato con un'emoji. Formato: PNG trasparente 512×512, oggetto singolo, tre quarti dall'alto, stesso stile «giocattolo fotografato».

| File (ID già in uso: si aggiorna da solo) | Prompt |
|---|---|
| `item.marmitta.png` | Marmitta cromata sportiva per una Fiat 500 d'epoca, con una nuvoletta di fumo. |
| `item.gomme.png` | Pila di quattro gomme larghe da auto giocattolo. |
| `item.ammortizzatori.png` | Coppia di ammortizzatori a molla, molla gialla. |
| `item.trombe.png` | Trombe da stadio cromate a tre canne, da montare sul tetto. |
| `item.vernice.png` | Barattolo di vernice rosa aperto con pennello appoggiato sopra. |
| `item.portapacchi.png` | Portapacchi cromato da tetto con una valigia di cuoio legata sopra. |
| `item.casa.png` | Modellino di monolocale dentro la cupola del Fungo dell'EUR, con una finestra accesa. |

## 4. Negozi e garage

Il garage usa la vista dall'alto della 500 (`vehicle.auto`, già presente) su una pedana disegnata dal codice. Se vuoi un'insegna o un interno d'officina dietro, il fondale è quello del layout della scena (`poi-design`): si cambia dallo Studio come ogni altro fondale.

| File | Prompt |
|---|---|
| `bg.officina.webp` | Interno di un'officina giocattolo vista dall'ingresso: ponte sollevatore vuoto a sinistra, parete di attrezzi ordinatissimi, luce al neon. La metà destra più scura e sgombra (ci va il catalogo). 1920×1080. |

## 5. Cappello di Babbo Natale

Oggi è un disegno vettoriale segnaposto (`prop.cappello-natale`, 480×400). Serve la versione nello stile delle bambole.

- **File:** `prop.cappello-natale.png`, 960×800, fondo trasparente, cappello visto di tre quarti con il bordo di pelliccia in basso che tocca il margine inferiore e il pon-pon a destra.
- **Prompt:** «Cappello di Babbo Natale di feltro rosso con bordo e pon-pon di pelliccia bianca, giocattolo in scala bambola, fotografato in studio, luce morbida dall'alto a sinistra, fondo trasparente, nessuna testa, nessun testo.»
- Dopo la consegna, se serve, si regola come calza da Studio → Oggetti → Cappello → «fit» (grandezza, altezza, spostamento).

## 6. Abiti di Luigi in alta risoluzione

I 23 abiti in `assets/sorgenti-gioco/outfit/luigi/` vengono da fogli Figma piccoli (832×1248 con 4 figure l'uno): ogni figura è alta circa 600 px, mentre le pose normali sono a 1440.

- **File:** `outfit.luigi.pose.NN.png` (NN da 01 a 23, stessi numeri di oggi), una figura per file, alta almeno 1440 px, fondo trasparente, piedi sul margine inferiore.
- Basta rigenerare o esportare da Figma ogni figura da sola a 3× e rimetterla nell'inbox: l'ID non cambia, quindi non va toccato nient'altro. Poi `npm run sync:assets` e `npm run teste`.

## 7. Gran Premio

Oggi pista, auto e luci sono disegnate dal codice. Grafiche facoltative:

- **Fondo del circuito:** `bg.gran-premio.png`, 1920×1080, vista dall'alto notturna dell'EUR senza strade al centro (la pista la disegna il gioco sopra). Si collega da Studio → Prove → Gran Premio → `background`.
- **Auto viste dall'alto:** `vehicle.gp-<nome>.png`, 128×64, muso a destra, una per avversario.
- **Icone ricambi nuovi:** `item.carburatore`, `item.candele`, `item.turbo`, `item.alettone`, 256×256, stesso stile delle altre icone (sezione 3).

## 8. Scaletta GigiGTA: fondali e figure che mancano

Oggi queste scene usano un fondale vicino o un disegno del codice. Con lo stesso ID nell'inbox si sostituiscono senza toccare altro.

- **Obelisco, Circuito Formula P:** `bg.eur.obelisco.png`, 1920×1080, piazza con l'obelisco al tramonto, spazio libero in basso per due figure. Oggi la tappa Copy usa un fondale generico.
- **Riva del laghetto:** `bg.eur.laghetto-riva.png`, 1920×1080, per boutique e ring di Daniele. Il fondale importato da Figma è quadrato (1080×1080) e non copre il 16:9.
- **Muro della Metro P:** `bg.metro-p.muro.png`, 1920×1080, parete chiara con molto spazio vuoto al centro (sopra ci va il post). Si collega da Studio → Prove → «Il post alla Metro P» → «Fondale: il muro». Oggi il muro è un colore pieno.
- **Bomboletta:** `prop.bomboletta.png`, 256×512, su trasparente. Stessa scheda, campo «Bomboletta».
- **Pierpaolo Cito:** avatar e una posa, come gli altri del cast (`char.pierpaolo.avatar.png`, `char.pierpaolo.pose.rilassata.png`), per affiancarlo ad Andrea S in boutique.
- **Palazzo dei Congressi e Nuvola:** citati negli appunti come scenari, oggi senza scena. Servono solo se si aggiunge una tappa.

## Verifica dopo la consegna

- Le figure del pugilato hanno tutte la stessa altezza e i piedi nello stesso punto.
- Le due bici guardano a destra.
- Nessuna scritta leggibile, nessun marchio.
- `npm run validate` non segnala asset mancanti.
