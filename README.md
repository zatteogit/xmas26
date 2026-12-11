# XXXmas26 · Cast

[Stato attuale di Figma](assets/figma-attuale/) · 21 righe classificate secondo gli esiti del 4 dicembre 2026. [Andrea M e Francesco](docs/Esiti_e_priorita.md) sono documentati nel passaggio precedente.

![Anteprima degli esiti di Andrea M, Francesco e Cristina P](assets/anteprima-esiti.jpg)

| Dove | Contenuto |
|---|---|
| [Esiti e priorità](docs/Esiti_e_priorita.md) | Cosa conservare, cosa correggere e nodi Figma. |
| [Checklist](docs/Checklist_XXXmas26.md) | I 13 controlli prima di chiudere una riga. |
| [Registro del cast](docs/Registro_cast.csv) | Stato e nodi Figma delle 26 persone. |
| [Handoff](docs/Handoff.md) | Da qui si riparte. Esiti attuali, righe mancanti, processo e backup. |
| [Approvati](assets/approvati/) | Tavole recenti di Andrea M e Francesco. I ritagli individuali di Andrea M hanno ancora la verifica tecnica aperta. |
| [Bozze](assets/bozze/) | Materiale di lavoro per Cristina P e Danilo. |
| [Archivio](assets/archivio/) | PNG delle versioni Malibu e Ritocchi. |
| [Prove del cast](assets/prove/) | Versioni riuscite e da scartare, con PNG originali, anteprime e pacchetti Figma. |
| [Cast attualmente su Figma](assets/figma-attuale/) | Export per persona, divisi fra OK, correzioni di qualità e capelli sintetici. |
| [Backup Figma](assets/backup-figma/) | Quattro riempimenti precedenti di Cristina P. |
| [Riferimenti di stile](assets/riferimenti-stile/) | Ritratto originale di Cristina P e riferimento del vinile di Luigi. |

Le foto sorgente e il confronto con la foto intera di Cristina si trovano nel [pacchetto completo di handoff](https://chatgpt.com/library?file_id=libfile_598c411946a48191bd474b0c62bc0346&account_id=personal) e in [Foto sorgente](https://www.figma.com/design/pyP9uaGT9tfmgsfX7I6dj0/XXXmas26?node-id=8-2). Le righe di lavoro sono in [Scontornati](https://www.figma.com/design/pyP9uaGT9tfmgsfX7I6dj0/XXXmas26?node-id=8-10).

## Videogioco Xmas26

Presentazione interattiva offline. Tutto ciò che si vede o si legge sta in `content/` come JSON e si modifica da **Xmas26 Studio**, senza toccare il codice. Per gli agenti: [AGENTS.md](AGENTS.md), [specifica](docs/game-authoring.md), [piano e stato](docs/piano-sviluppo.md), [decisioni](docs/decisioni.md).

### Comandi

Serve Node 22. La prima volta: `npm install`.

| Comando | Cosa fa |
|---|---|
| `npm run editor` | Apre lo Studio su `http://localhost:5173/studio.html` |
| `npm run dev` | Avvia il gioco su `http://localhost:5173` |
| `npm run sync:assets` | Normalizza segnaposto, export del cast e file in `assets/sorgenti-gioco/inbox/` dentro `assets/game/`, aggiorna il manifest |
| `npm run sync:figma` | Scarica da Figma i nodi di `content/figma-map.json`, poi esegue `sync:assets`. Richiede `FIGMA_TOKEN` in `.env.local` |
| `npm run validate` | Schemi, riferimenti, grafo, asset e budget di durata |
| `npm test` | Test unitari |
| `npm run test:e2e` | Test nel browser, compreso il test di accettazione del designer |
| `npm run build` | Build statica in `dist/` (solo il gioco, senza Studio) |
| `npm run build:studio-demo` | Costruisce in `dist-studio/` lo Studio di prova per il browser: stessi strumenti, ma salva solo nel browser e non sincronizza gli asset |
| `npm run preview` | Serve `dist/` su `http://localhost:4173` |
| `npm run presenta` | Compila, serve `dist/` in locale e apre il browser. Su macOS: doppio clic su `Avvia Xmas26.command` |
| `npm run record` | Registra il video di riserva (run intera in Autoplay) in `video/` |

URL utili del gioco: `?mode=play|show|autoplay`, `?from=<id scena>` e `?speed=N` (tempo accelerato, solo per le prove).

Stato: **prelavorato**. Il gioco si gioca dall'inizio alla fine, ma grafica, testi e schede del tributo sono segnaposto da sostituire dallo Studio. Dettagli in [docs/piano-sviluppo.md](docs/piano-sviluppo.md#8-stato). Avvio, calendario e checklist per il giorno: [docs/presentazione.md](docs/presentazione.md).

### Dove sta cosa

| Cartella | Contenuto |
|---|---|
| `content/` | Il gioco: `game.json` (ordine delle scene, budget), una cartella per tipo di contenuto, un file per elemento |
| `content/assets.manifest.json` | Elenco degli asset per ID logico. Generato, non si modifica a mano |
| `content/figma-map.json` | Mappa nodo Figma → ID logico |
| `assets/game/` | Asset pronti per il gioco. Generati dal sync, versionati perché la build è offline |
| `assets/sorgenti-gioco/` | Segnaposto e file messi a mano ([istruzioni](assets/sorgenti-gioco/README.md)) |
| `schemas/` | Contratti dei contenuti. I form dello Studio nascono da qui |
| `src/engine/` | Stato, effetti, StoryRunner. Nessun testo, colore o durata |
| `src/gameplay/` | Un modulo per tipo di scena |
| `src/render/` | Palco condiviso da gioco e Studio |
| `src/editor/` | Lo Studio |

### Comandi di guida

| | Tastiera | Joypad |
|---|---|---|
| Sterzo | ← → oppure A D | Levetta sinistra o croce |
| Gas | ↑ oppure W | Grilletto destro o A |
| Freno e retromarcia | ↓ oppure S | Grilletto sinistro o B |
| Freno a mano | Spazio | X o dorsale destro |

Fuori dalla guida il joypad fa da tastiera: A conferma, X/Y/B rispondono 1/2/3, Start mette in pausa, Select attiva l'autopilota. La guida si regola nello Studio: Contenuti → Città → «Guida».

### Cambiare una grafica

1. **Da Figma:** modifica il nodo, poi `npm run sync:figma` (o «⟳ Figma» nello Studio). L'ID logico non cambia, quindi nessun contenuto va toccato.
2. **A mano:** metti il file in `assets/sorgenti-gioco/inbox/` chiamandolo come l'ID logico (`bg.fungo.png`), poi `npm run sync:assets` (o «⟳ Asset»).
3. **Un asset nuovo:** come sopra con un ID nuovo; comparirà nel browser asset dello Studio.
4. **Dallo Studio, senza toccare file:** scheda Asset → «＋ Importa». Si può trascinare un file dal computer, incollare il link di un frame Figma, incollare l'indirizzo di un'immagine (galleria condivisa, repository) o scegliere dalla galleria delle cartelle `assets/`. Basta dare l'ID logico: il resto (ridimensionamento, manifest) è automatico.

### Cambiare musica, voci e volumi

La sintesi Web Audio e i campioni locali della guida EUR funzionano offline. Le fonti dei campioni sono nei crediti della guida.

- **Musiche:** nello Studio, raccolta «Musiche» (`content/music/`). Ogni musica è una base a passi, 16 per battuta: `x` colpo forte, `o` piano, `.` pausa per cassa, rullante e charleston; per basso e melodia il carattere è il grado della scala (`0`–`9`, poi `a`, `b`…), `-` tiene la nota. Gli accordi sono uno per battuta, gradi separati da spazio.
- **Usare un brano vero:** importa un file audio come asset e sceglilo nel campo «File audio» della musica. Se c'è, suona quello al posto della base.
- **A piedi:** fermati e usa **E** o **Y** per scendere, parlare con i passanti o risalire. Usa **WASD**, le frecce o la levetta sinistra per camminare. Il segnale azzurro indica l’ultimo tratto verso il luogo della missione.
- **Cappelli:** in boutique, seleziona un accessorio del reparto Testa per indossarlo o toglierlo. A piedi, **U** o **X** alterna il cappello equipaggiato. Gli outfit si scelgono separatamente.
- **Radio di bordo:** dopo il prologo scegli nella 500 con **←/→** o con le frecce del gamepad. Conferma con **Invio** o **A**. Durante la guida usa `V` (o `Shift+V` per tornare indietro), `R3` sul joypad (premi la levetta destra) o le frecce nel selettore. Le stazioni sono in `game.json` → Audio → «Stazioni della radio di bordo». Le basi della radio possono essere sostituite nello Studio. [Prompt Suno per l’intero gioco](docs/prompt-suno.md)
- **Quale musica in quale scena:** `game.json` → Audio → «Musica per tipo di scena». Una singola scena può sceglierne un'altra dal suo campo «Musica».
- **Voci dei dialoghi:** una nota per sillaba mentre il testo si scrive; l'altezza è nel campo «Voce» del personaggio. Si spengono da `game.json` → Audio.
- **In presentazione:** `M` toglie l'audio; in pausa (`P`) la musica si abbassa da sola.

### Inquadratura, profondità e luce

- **Dialoghi**: Studio → Gioco → «Inquadratura dei dialoghi» (`game.json → shot`): altezza dei personaggi, quanto escono dal basso (0 = figura intera), sfocatura, ingrandimento e scurimento dello sfondo, spostamento di camera.
- **Qualsiasi elemento** di un layout ha «Sfocatura»; nei clip *tween* della timeline la sfocatura si anima (cambio di fuoco). I primi piani di prologo e finale sono fatti così.
- **Guida**: Studio → Città → «Aspetto della guida» (`look`): luce, ombre dei palazzi, vicinanza della camera, fari, bordi scuri.
- **Personaggi e fondali nuovi da Figma**: stanno in `assets/figma-attuale/gioco/` e in `content/figma-map.json`. Per sostituirne uno: stesso ID nell'inbox, poi `npm run sync:assets`.

### Lavorare in più persone (Studio online)

Lo Studio pubblicato salva in un archivio condiviso: la barra in alto mostra «● Condiviso». Ciò che salvi lo vedono subito gli altri; «＋ Carica» nella scheda Asset aggiunge immagini e audio visibili a tutti. Scrive solo chi è collaboratore della pagina. In locale (`npm run editor`) si scrive invece nei file del repository, e la condivisione passa da git.

Le modifiche fatte online **non arrivano da sole nel repository**: prima della presentazione vanno riportate in `content/` (e i file caricati in `assets/sorgenti-gioco/inbox/`).

### Regia dei dialoghi

Studio → Dialoghi: ogni battuta ha piano, cambio di posa, effetto di fondo, simbolo, tono e, se serve, le scelte del giocatore. Nel testo `*così*` mette in evidenza, `_così_` è sottovoce, `~così~` trema. I valori di partenza (piano, velocità del testo, pausa sulla punteggiatura) sono in Gioco → «Dialoghi: regia e testo». Se in una vignetta il viso non è centrato, si corregge in Personaggi → «Dove sta il viso nella posa».

Nel campo lungo chi parla sta sui **posti nel dialogo** del layout: due figure segnaposto tratteggiate (elementi con «Posto nel dialogo» = sinistra o destra) che nello Studio si trascinano e si ridimensionano sul canvas. Piedi e altezza del segnaposto diventano quelli del personaggio; in gioco il segnaposto non si vede.

## Vita di strada

Studio → Città → «Vita di strada»: quanti motorini, autobus, auto in doppia fila, buche e vigili, se si può scendere e prendere le auto degli altri, e tutte le battute. Tasti: frecce o WASD per guidare e camminare, `E` o Invio per scendere e salire, `C` per il clacson, spazio per il freno a mano.

## Negozi, garage e case

Studio → Negozi: ogni voce del catalogo può avere un requisito («si sblocca solo se…») e la frase del negoziante finché è bloccata; il negozio può avere sconti a condizione, ricomprare l'usato e reagire con le sue battute. Con «Tipo: garage» mostra l'auto, i posti e le prestazioni.

Studio → Oggetti: «ricambio» + posto sull'auto + quanto cambia ogni prestazione (punti percentuali) + colore facoltativo. «casa» per gli immobili. Gli oggetti normali possono dare uno sconto o crediti in più alla guida finché li possiedi.

I punti auto sono la somma delle prestazioni montate. Per legare qualcosa all'auto si usa la condizione `carScoreGte` (su una voce di negozio o in «Salta se» di una scena).

## Prove e sfide di strada

Tutte le prove si modificano dallo Studio, scheda **Prove**: giri di domande, sfide fisiche, quiz e puzzle, filtrati per argomento (il nostro lavoro, fisica, bilancio di Poste, prova fisica). «▶» fa provare subito una prova senza cercarla nel gioco. I file sono in `content/trials/`.

- **Giro di domande**: da 2 a 4 risposte per domanda, una sola giusta; spiegazione mostrata dopo; `source` è la fonte del dato (non si vede in gioco). Si sceglie quante domande fare, i secondi a disposizione e quante giuste servono.
- **Bici**: si pedala alternando i grilletti (o ◀ ▶) al ritmo indicato; a ruota dell'avversario si recupera fiato; A (o Spazio) è lo scatto. Lunghezza, salite e scatti dell'avversario sono nei contenuti.
- **Pugilato**: l'avversario annuncia ogni colpo; si schiva dal lato indicato (◀ ▶) o si para (B o ▼), poi si contrattacca (A). Una schivata all'ultimo dà una stella per il colpo speciale (Y). La sequenza dei colpi è nei contenuti.
- **Sfide di strada**: nei percorsi (`routes → quests`) si mette chi aspetta a bordo strada; nella scena di guida si collega l'outcome alla scena della prova, che con «Poi vai a» rientra nella missione. Sono facoltative e non contano nel percorso nominale; compaiono solo se c'è tempo per finirle entro il limite.

- **Gran Premio** (`kind: gran-premio`): il circuito è la lista di punti in `race → track`; giri, durata massima, avversari (con il loro passo) e prove lungo il giro (chicane = frecce al volo, pit stop = quattro tasti in ordine, domanda) sono nei contenuti. Gas **RT/A** o ▲, freno **LT/B** o ▼, corsia ◀ ▶: dietro a qualcuno si carica la scia, cambiando corsia la si spende. Si supera solo arrivando primi.
- **Sfide dal vivo**: nella schermata VS chi è in sala preme un tasto del **secondo joypad** oppure **K** e gioca al posto del computer. Domande: 7 8 9 0. Bici: J/L pedala, K scatto. Gran Premio: I gas, K freno, J/L corsia. Si spegne per prova con `live: false`.

## Guardaroba e boutique

Studio → Negozi → «Tipo: boutique»: manichino a sinistra, abiti sulla rastrelliera. `required` elenca i capi senza i quali non si esce (il cappello di Babbo Natale). Studio → Oggetti → «vestito»: `look` è la figura intera che sostituisce le pose di chi gioca (`game.player`), `overlay` è un capo appoggiato sulla testa, `fit` ne regola grandezza e altezza.

Per aggiungere abiti: figure singole su fondo trasparente nell'inbox come `outfit.luigi.pose.NN.png`, poi `npm run sync:assets` e `npm run teste` (misura dove sta la testa, per il cappello). `node scripts/outfit/ritaglia.mjs` ritaglia le figure da un foglio con più bambole.

## Luce della città

Studio → Città → «look»: `tint` vira la mappa (crepuscolo), `lamps` è la distanza tra i lampioni (0 = nessuno), `lampColor` il loro colore, `glow` l'alone di fari e lampioni. Non è path tracing: è luce additiva su una mappa 2D. Su un proiettore poco luminoso conviene schiarire `tint`.

### Joypad

Schema standard (Xbox, PlayStation, generici). Menu: croce o levetta per spostarsi, **A** conferma, **B** indietro, **Start** pausa, **Select** autopilot. Domande: una risposta per pulsante (**X Y A B**). Negozi: **LB/RB** reparto, **A** compra o monta, **X** vendi, **B** esci. Guida: levetta, grilletti per gas e freno, **X** freno a mano, **Y** scendi/sali/accetta la sfida, **LB** clacson. Puzzle: croce e **A** per le tessere, **Y** conferma.

### Grafiche da generare

Le figure che servono per bici, pugilato, ricambi, cappello di Natale, abiti in alta risoluzione e gran premio sono elencate in [docs/grafiche-da-generare.md](docs/grafiche-da-generare.md) con formato e prompt.

## Font

Tema → Font: `display` solo per titoli e logo, `heading` per intestazioni e numeri, `body` per i testi. Ogni testo di un layout sceglie il suo ruolo dal menu «Font».

### Fondali illustrati

I fondali delle scene e l'auto sono disegnati da `scripts/fondali/genera.mjs` (palette in cima al file). Dopo una modifica: `node scripts/fondali/genera.mjs && npm run sync:assets`. Un file con lo stesso ID da Figma o in `inbox/` li sostituisce.

### Licenze

Dipendenze a runtime: Phaser, React, Zod, Zustand, tutte MIT. La guida usa [P2-es TopDownVehicle](https://github.com/pmndrs/p2-es) v1.2.3. Le licenze del motore e di poly-decomp-es sono incluse in `assets/game/licenses/` e nella build offline. I loghi nella pagina «Grafiche» di Figma **non sono usati dal gioco**: le licenze non sono state verificate. La mappa dell'EUR (`bg.eur.mappa`) è disegnata da `scripts/mappa-eur/` con dati © OpenStreetMap contributors (licenza ODbL, https://www.openstreetmap.org/copyright). L’attribuzione e le licenze di materiali e suoni sono in [Crediti EUR](assets/game/licenses/eur.html), accessibili dalla barra di regia. Il font dei titoli è Pricedown (`font/Pricedown Bl.otf`): licenza da verificare; gli altri font in `font/` non sono usati.
