# Il gioco su Figma

Il file Figma XXXmas26 non è solo la sorgente grafica: ci stanno anche i contenuti, le scene, i filmati e le schermate del gioco.
Qui ci sono gli strumenti che li portano su Figma e li riportano indietro. La pagina «Inizia qui» del file spiega a chi disegna dove mettere le mani.

## Che cosa c'è su Figma e chi comanda

| Pagina Figma | Che cosa contiene | Torna nel gioco? |
| --- | --- | --- |
| 0 · Scaletta e comuni | La scaletta (`@game#sequence`), le card che valgono per tutto il gioco (gioco, tema, personaggi, gang…) e le impronte nascoste che il plugin usa per capire cosa è cambiato | **Sì**, col plugin o `npm run figma:pull` |
| 1 · Intro … 6 · Finale | Un capitolo per pagina, nell'ordine del gioco. Ogni passo della scaletta (e ogni diramazione) è una riga con il suo titolo e accanto tutto ciò che usa: card dei contenuti (1232 campi in tutto, con pose e regia), scena 1920×1080, filmato «Motion · …», copia delle schermate. In fondo «Altro di questo capitolo»: contenuti che oggi non sono in scaletta | Testi, pose, regia, ordine delle voci, scene (posizioni, misure, opacità, posa / fondale / oggetto) e filmati (tempi e sottotitoli) **sì**, col plugin; le copie delle schermate no |
| 7 · Mappa e guida | La mappa dell'EUR con luoghi, percorsi, crediti e incontri | **Sì**, col plugin |
| 8 · Prove interattive | Livelli di codice (il gioco dal repo, l'autoradio) | No |
| 10 · Libreria (component e variant) | Un component set per personaggio con la proprietà «Posa» (32 set, 110 pose), più «Fondale» (Luogo, 23) e «Oggetto di scena» (Oggetto, 6) | È da qui che scene e tavole prendono le immagini: non si modifica a mano |
| Variabili «Tema · default», stili «Gioco/…» | Colori, misure e caratteri del tema | Colori e misure **sì**, con `figma:pull` |

Ogni voce di un elenco (battuta, risposta, domanda, effetto, oggetto in vendita…) è un riquadro `@collezione/id#elenco.N` con dentro i suoi campi: si trascina per cambiare l'ordine, si duplica con ⌘D, si cancella. L'ordine dei riquadri è l'ordine nel gioco; le etichette non hanno numeri. Il plugin manda l'ordine come operazione `order` (`src/figma/applyDump.ts`), che il rientro applica ai JSON e rifiuta se nel frattempo l'elenco nel repo ha un numero diverso di voci. Dopo il rientro il plugin rinomina i riquadri con le posizioni nuove. Gli elenchi con voci senza testi da mostrare (gli effetti dei premi) restano piatti: da Figma non si riordinano.

La scaletta (tavola 2) è un frame `@game#sequence` con una riga `tappa:<id>` per ogni tappa (filmati, guide, dialoghi, minigiochi, negozi, premi), senza numeri: l'ordine delle righe è l'ordine del gioco. I titoli delle tappe e dei dialoghi sono variabili della raccolta «Testi del gioco» (`Tappe/<id>`, `Dialoghi/<id>`), agganciate sia alla scaletta sia al campo «Titolo» delle schede: si cambiano una volta. I titoli sono neutri (tappa · tipo): niente persone o luoghi, che possono cambiare.

Il plugin non guarda il nome delle pagine: legge tutte quelle fra il separatore «——— GIOCO» e il separatore successivo, quindi pagine e righe si possono riordinare o spostare liberamente. L'ordine del gioco lo decide solo la scaletta.

Le catture delle schermate del gioco non ci sono più (né nei capitoli né in una pagina a parte): confondevano. Se `organize.figma.js` ne trova ancora, le tratta come prima (copia-immagine «cattura · …» nel capitolo, originale in una pagina «Catture originali»).

Le tavole si rigenerano con `layout-content.figma.js`, poi `group-items.figma.js` (riquadri delle voci, nota sulle pose come unica annotazione) e `scaletta-titles.figma.js` (scaletta a righe e variabili dei titoli, con in testa i dati `const DATA = …`).

### Pose, fondali, oggetti: component e variant

Ogni immagine del gioco che si può scegliere è una **variante** di un component della pagina «10 · Libreria». Nelle scene gli elementi immagine sono istanze; sulle tavole ogni campo posa è una riga con l'istanza del personaggio. Per cambiare posa (o fondale, o oggetto) si seleziona l'istanza e si sceglie la variante nel pannello di destra di Figma: il plugin la riporta nel gioco come le altre modifiche.

- La descrizione di ogni variante è l'ID dell'asset (`char.gianni.pose.saluto`); la descrizione del set è l'ID del personaggio. Sono le chiavi del rientro: non vanno cambiate.
- Dentro un set tutte le varianti hanno lo stesso riquadro e l'immagine ci sta adattata: così cambiando variante Figma non sposta né ridimensiona nulla. Nel gioco l'elemento è l'immagine, non il riquadro: il plugin calcola larghezza e altezza dalle proporzioni vere dell'immagine scelta.
- Nelle battute dei dialoghi la riga «Chi parla e posa» decide anche chi parla: scambiare l'istanza con quella di un altro personaggio (Swap instance) cambia chi dice la battuta. Altrove (negozianti, sfidanti) si cambia solo la posa. Una posa che il personaggio non ha viene rifiutata.
- Ogni scelta del giocatore ha la riga «Posa di chi gioca»: è la posa che prende chi gioca (oggi Gigi) mentre la scelta è evidenziata. Chi gioca resta sempre in scena dal lato libero, anche quando l'altro personaggio parla da solo.

### Mappa e guida

La pagina «7 · Mappa e guida» ha il frame «Mappa · eur (corsia 12)» in coordinate della mappa del gioco (1 px = 1 unità della mappa), con la mappa vera come sfondo. Ci sono i luoghi («luogo:<id>», livello «Luoghi») e un livello per percorso di guida («percorso:<id>») con partenza, arrivo, meta a piedi, crediti («credito:<id>») e sfide per strada («incontro:<id>»). Si trascinano; il plugin confronta con «impronte mappa (non toccare)» e manda al gioco solo ciò che è stato spostato.

- Nel gioco (mappa vettoriale dell'EUR) la strada si calcola sulle vie vere fra partenza e arrivo: i punti intermedi del percorso non contano, per questo in Figma non si toccano. Il «tracciato» colorato è quella strada calcolata, bloccato: serve a rileggere crediti e sfide come avanzamento (0–1) e lato della strada. Sulla mappa lo scostamento laterale è esagerato (1 = una corsia) per vederlo.
- **Strada ricalcolata dal vivo**: con il plugin aperto, appena si lascia una partenza o un arrivo il plugin ridisegna il «tracciato» con la stessa ricerca stradale del gioco (`roadDirections` in `tools/figma-plugin/code.ts`, porting di `eurDirections`; `tests/unit/pluginRoads.test.ts` verifica che sui 5 percorsi dia gli stessi punti) e sposta crediti e sfide allo stesso avanzamento e lato. Lo fa anche all'apertura del plugin (per i punti spostati a plugin chiuso) e prima di «Controlla le modifiche». Figma non fa girare i plugin in background: a pannello chiuso le linee restano ferme finché non lo si riapre. Le strade le scarica la prima volta dal repo pubblico (`eur-vettoriale.json`, nessuna credenziale) e le tiene in `figma.clientStorage`. Se un punto è troppo lontano da una via, avvisa con ⚠ e non ridisegna. Gli estremi già ricalcolati stanno nello shared plugin data `gigigta/ends` del tracciato.
- Per rifare il frame da zero resta `scripts/figma/map.figma.js` (con in testa `const DATA = <npx tsx scripts/figma/map-data.ts>` e il contenuto di `scripts/figma/map-read.js`): tiene lo sfondo e rifà l'impronta.
- La scheda «Guida: tempi, crediti e sfide» accanto alla mappa ha per ogni percorso la durata (`@routes/<id>#durationSec`), i crediti di ogni raccolta (`#pickups.N.credits`) e chi sfida per strada (`#quests.0.character`, scritto come nome del personaggio: «Matteo», non l'id). Un nome che non è un personaggio viene rifiutato.
- Nomi dei luoghi, titoli dei percorsi, arrivo e meta a piedi sono variabili «Luoghi/…» e «Percorsi/…» della collezione «Testi del gioco», legate sia alle card sia alle etichette sulla mappa.
- Le strade del gioco vengono dal rilievo vettoriale (`assets/sorgenti-gioco/eur-vettoriale.json`), non da Figma.

### Campi collegati: {nome}

Dove un testo nomina il personaggio dello stesso oggetto (sfidante, negoziante, chi sfida per strada) nel JSON c'è `{nome}`: «{nome} ti sfida», «Garage di {nome}», «Il ring di {nome}». Il gioco lo riempie con il nome del personaggio (`src/content/links.ts`, `withLinkedNames`), così cambiando lo sfidante cambia anche il titolo. Le chiavi che indicano il personaggio sono `character`, `challenger`, `keeper`, `speaker`, `target`; sotto `ui` le graffe restano segnaposto dell'interfaccia. La validazione segnala un `{nome}` senza personaggio.

In Figma lo sfidante e il negoziante si cambiano con Swap instance sulla riga della posa (come chi parla nelle battute): `swapKey` in `src/figma/applyDump.ts` dice quale chiave cambia. Dopo un invio, «Prendi le novità dal gioco» riporta in Figma i testi cambiati nel gioco, solo dove in Figma nessuno li ha toccati; gli altri li elenca come conflitti.

### Modelli delle schermate: VS e quiz

La presentazione della sfida (VS) e le domande del quiz non sono più impaginate solo dal CSS: seguono due layout-modello, `content/layouts/modello-vs.json` e `content/layouts/modello-quiz.json`, indicati in `content/game.json` → `trials.templates.versus` / `.questions`. In Figma sono i frame «Modello · VS» e «Modello · Quiz» della pagina «Modelli · VS, quiz e interfaccia», e tornano nel gioco come le scene (stessa impronta «impronte scene (non toccare)»).

- Ogni elemento del modello è un **posto**: l'id è fisso (l'elenco è `SLOTS` in `src/content/templates.ts`), il contenuto lo mette il gioco sfida per sfida. VS: `chi-gioca`, `nome-chi-gioca`, `sfidante`, `nome-sfidante`, `argomento`, `titolo`, `vs`, `frase`, `scelta`, `via`, `dal-vivo`. Quiz: `intestazione`, `tempo`, `domanda`, `risposte`, `verdetto`. I testi nel frame sono esempi: le parole vere restano nelle schede delle sfide.
- Di ogni posto tornano nel gioco posizione, larghezza, altezza (nei testi a riquadro fisso), rotazione, opacità e corpo del testo (`fontSize`). I colori sono le variabili del tema. Le figure sono istanze della libreria: conta dove poggiano i piedi.
- Nel gioco `<Slot>` (`src/render/slots.tsx`) mette ogni pezzo nel suo riquadro; senza modello resta l'impaginazione CSS di prima. La validazione segnala un modello a cui manca un posto.
- I testi del modello hanno nello shared plugin data `gigigta/font` il font del gioco che usano (`display` = Pricedown, `heading` / `body` = GTA Art Deco): «Applica i font del gioco» rispetta quello.
- Un posto nuovo (un pezzo di schermata che oggi non c'è) è lavoro da agente: va in `SLOTS`, nel componente e nel modello.

### Sfidanti a scelta: il selettore

Nelle prove con più sfidanti (Analisi `bilancio`, Social `sfida-social`) il passo della sfida ha, sotto la card della scena, il frame «Sfidanti a scelta · <prova>»: è il selettore della schermata VS. Ogni scheda è una voce dell'elenco `roster` (`@trials/<prova>#roster.N`) con l'istanza del personaggio (`….pose`) e la battuta di sfida (`….intro`, `∅` = quella della prova). Le schede che ci sono in Figma sono gli sfidanti del gioco, in quell'ordine:

- **aggiungere**: seleziona una scheda, ⌘D, poi nel pannello a destra scambia l'istanza con un altro «Personaggio / …» e scegli la posa. Il rientro (`applyDump`) vede la copia come voce duplicata e lo scambio come cambio di `character` (test in `tests/unit/figmaApplyDump.test.ts`);
- **togliere**: cancella la scheda; **riordinare**: trascina le schede nell'«elenco».

Il testo «nome» sotto l'avatar non è un campo: lo riscrive il plugin (all'apertura, a ogni scambio d'istanza con il pannello aperto e prima di «Controlla le modifiche»). Per avere in Figma tutti gli sfidanti, `rosterGroup` di queste prove è vuoto e i personaggi che prima arrivavano dal gruppo sono elencati uno per uno (stesso ordine di prima). `organize.figma.js` rimette il selettore sotto la card della scena. Se si rigenerano le tavole dei contenuti, le schede del roster tornano dentro la card della prova: vanno rimesse nel selettore.

### Etichette sulle pagine dei capitoli

Sopra ogni elemento dei capitoli c'è una pillola verde «SI MODIFICA · …», allineata a destra sopra il frame così non copre il nome del frame (è un gruppo, quindi non ha un titolo suo). Le catture delle schermate del gioco sono state tolte dal file. In cima a ogni capitolo c'è la legenda «Come si legge questa pagina». La pagina «Inizia qui» ha l'indice di che cosa si cambia dove e di che cosa serve ancora un agente.

### Interfaccia del gioco: modello e componenti

I pezzi fissi dell'interfaccia (barra in alto, fumetto del dialogo, pannello del premio, sottotitoli) sono componenti Figma nella pagina dei modelli, frame «Componenti dell'interfaccia»: «UI / Barra in alto», «UI / Fumetto del dialogo», «UI / Pannello del premio», «UI / Sottotitoli». I colori sono legati alle variabili «Tema · default» (`colors/bg`, `surface`, `text`, `muted`, `accent`, `accent2`), che tornano nel gioco; i testi sono di prova (nel gioco arrivano dai contenuti) e hanno il suggerimento di font per «Applica i font del gioco».

- **Dove stanno, per tutto il gioco**: frame «Modello · Interfaccia» (layout `content/layouts/modello-interfaccia.json`, in `content/game.json` → `trials.templates.interface`). Le istanze «Barra in alto», «Fumetto del dialogo», «Pannello del premio», «Sottotitoli» tornano nel gioco come gli elementi di una scena (stessa impronta «impronte scene (non toccare)»). Conta: barra → angolo in alto a destra; fumetto → bordo sinistro, bordo basso e larghezza (cresce verso l'alto); premio → centro e larghezza; sottotitoli → centro orizzontale, bordo basso e larghezza massima. L'altezza la decide il contenuto. Codice: `uiPlace` in `src/render/slots.tsx`, test in `tests/unit/templates.test.ts` (con i valori di partenza i pezzi stanno esattamente dove li metteva il CSS).
- **Nelle scene**: il gruppo bloccato «Interfaccia del gioco (solo riferimento …)» ha un'istanza per ogni pezzo che compare in quella scena: la barra sempre accesa, poi un solo momento acceso (fumetto, sottotitoli o premio) e gli altri spenti: si vedono con l'occhio. Il plugin le rimette dove sono nel modello (all'apertura, quando si sposta un pezzo del modello con il pannello aperto, prima di «Controlla le modifiche»); i colori seguono i componenti.
- **Negozio, autoradio, tributo**: stesso meccanismo, un modello ciascuno nella stessa pagina, con i componenti sotto («Componenti del negozio», «… dell'autoradio», «… del tributo», nomi «UI / Negozio · …», «UI / Autoradio · …», «UI / Tributo · …»).
  - «Modello · Negozio» (`modello-negozio.json`, `trials.templates.shop`, vale per tutti i negozi): vetrina, scaffale e scheda → riquadro intero; insegna → angolo in alto a sinistra; portafoglio → angolo in alto a destra; comandi → bordo sinistro, bordo basso e larghezza; uscita → angolo in basso a destra (le due forme dell'uscita, normale e «vai», restano allineate tra loro). Il taglio diagonale segue il bordo destro della vetrina.
  - «Modello · Autoradio» (`modello-autoradio.json`, `trials.templates.radio`): console e riga dei comandi → angolo in alto a sinistra e larghezza. I colori della plancia non sono del tema (sono quelli del disegno dell'abitacolo).
  - «Modello · Tributo» (`modello-tributo.json`, `trials.templates.gallery`): la scheda di ogni avatar (e introduzione e chiusura) sta al centro del riquadro «Scheda dell'avatar»; frecce → centro orizzontale e bordo basso; barra di avanzamento → riquadro intero.
  - Nelle scene i pezzi stanno in un sottogruppo del gruppo «Interfaccia del gioco» («Negozio (durante il negozio)», «Autoradio (prima di partire)», «Tributo (le schede degli avatar)»); il plugin li rimette dove sono nei modelli anche dentro i sottogruppi. Misure di partenza prese dal gioco a 1920 × 1080 con Playwright: con i valori di partenza le posizioni restano quelle di prima (test in `tests/unit/templates.test.ts`).
- **Schermata iniziale e fine**: componenti nel frame «Componenti della schermata iniziale e della fine» («UI / Inizio · titolo», «· sottotitolo», «· pulsanti», «· tasti», «UI / Fine · ricomincia»); i testi sono segnaposto, quelli veri arrivano dai contenuti (titolo, sottotitolo, `ui.title`, `ui.player.restart`).
  - «Modello · Schermata iniziale» (`modello-inizio.json`, `trials.templates.title`): titolo, sottotitolo e pulsanti → angolo in alto a sinistra e larghezza, il testo si centra nel riquadro (se è più lungo va a capo); riga dei tasti → pillola centrata nel riquadro, larga al massimo quanto il riquadro. Con il modello i pezzi non si centrano più in colonna da soli: sta dove li metti. I personaggi nel modello sono solo riferimento (bloccati).
  - «Modello · Fine» (`modello-fine.json`, `trials.templates.end`): il pulsante «Ricomincia» si centra nel riquadro, agganciato al bordo basso.
  - Nelle scene: sottogruppi «Schermata iniziale (titolo, pulsanti, tasti)» e «Fine (il pulsante «Ricomincia»)». Non restano più zone tratteggiate.
- Nulla di ciò che sta in un livello «… solo riferimento» torna nel gioco, e «Applica i font del gioco» lo salta.

### Sequenze a vignette (pilota: pagina «2 · Analisi»)
Una tappa si legge come uno storyboard: tappa → sequenza (dialogo, prova, negozio, epilogo) → vignette.
- **Tutta la pagina è in auto-layout**: il frame «Tappa · …» contiene in colonna l'intestazione (con la legenda) e un frame per passo («passo · <id>»: titolo e nota sopra). Sotto, a sinistra, un solo pannello **«Impostazioni»** con tutte le schede da compilare del passo; a destra **«come si vede nel gioco»**: scene, vignette, quiz, negozio, premio, filmato, ciascuno con la sua etichetta. Per riordinare si trascina un passo o un blocco: niente va spostato a mano sulla tela. Il plugin trova scene, filmati e modelli anche dentro questi frame.
- **Dialogo**: a sinistra la configurazione, cioè la scena 1920 × 1080 con fondale, personaggi e i due posti di chi parla. A destra il frame in auto-layout «Battute · …» con una vignetta per battuta: si trascinano per cambiare ordine, ⌘D duplica, Canc toglie. Nell'anteprima si scrive la battuta nel fumetto e si scambia il personaggio o la posa; sotto ci sono regia, durata e scelte. Fondale e personaggi delle vignette sono copie bloccate della configurazione: il plugin le ricopia quando la configurazione cambia, mette chi parla nel posto del suo lato e allinea il fumetto a «Modello · Interfaccia».
  - **Vignetta come componente** (prima Analisi, poi le altre tappe): la configurazione della scena è il **master** (un componente che si chiama come la scena). Fondale e comparse si spostano lì, liberamente, e il gioco la legge come prima. Ogni battuta è un'istanza del component set **«Vignetta»** (pagina «10 · Libreria»), con queste proprietà:
    - varianti **Piano** e **Lato**: inquadratura, sfocatura e luce sono quelle misurate sul gioco;
    - **Sfondo**: il master della scena;
    - **Chi parla** e **Chi ascolta**: le pose dei personaggi. Si cambia il personaggio con lo scambio e la posa con la sua proprietà Posa;
    - istanze annidate **effetto** (Effetto), **simbolo** (Simbolo) e **fumetto** (Tono).
  - Si cambia una proprietà e la vignetta cambia subito, senza plugin. Il plugin legge le proprietà come i vecchi campi (`…lines.N.shot · side · fx · emote · tone · pose`) e li manda al gioco. Mette anche testo e nome sul fumetto e nasconde nello sfondo i posti del dialogo e l'interfaccia di riferimento.
  - **Scelte**: la battuta con le scelte è una colonna. In cima c'è la domanda, sotto una riga per scelta («Scelta 1 di 2»), con la vignetta di chi gioca che dice la scelta (`…options.N.pose`, testo `…options.N.text`), una freccia e la vignetta della risposta del personaggio (`vignetta risposta`: `…options.N.replyPose`, testo `…options.N.reply`). Le scelte si riordinano trascinando le righe. Il numero nel titolo e i nomi sulle targhette sono solo didascalie.
  - Il plugin trova i livelli dalla proprietà a cui sono legati (Chi parla, Sfondo), non dal nome: Figma, quando si scambia un'istanza, può rinominare il livello.
  - Ingresso e durata restano nella riga sotto. Chi ascolta si sceglie a mano: nel gioco è l'ultimo che ha parlato dall'altro lato.
  - I componenti «Vignetta / Effetto · Simbolo · Fumetto» stanno sotto il set; le figure in ombra usano una maschera dentro un frame, perché lo scambio di un'istanza-maschera la toglie.
  - **Vignette ancora con le pillole** (tappe non ancora convertite): il plugin le ridisegna come prima. Il **piano** cambia inquadratura, sfocatura e luce del fondale e dei personaggi (valori misurati sul gioco). Dall'altro lato c'è **chi ascolta**: l'ultimo che ha parlato da quel lato oppure, se nessuno, Gigi. Sulle battute con scelte c'è **chi gioca**, con la posa della prima scelta. **Effetto di fondo** e **simbolo sopra la testa** usano i componenti «Anteprima / Effetto di fondo» e «Anteprima / Simbolo sopra la testa». Il **tono** cambia il bordo del fumetto. Il **«Catalogo della regia»** in «10 · Libreria» mostra in grande ogni piano, effetto, simbolo e tono. I livelli «(solo riferimento)» li rigenera il plugin.
  - **▶ Prova nel gioco** (in alto a destra) apre il gioco su quella battuta (`?mode=show&from=<scena>&line=<numero>`). Ingresso, scossa e animazioni si vedono solo lì. Il link apre la versione già **inviata**, non le modifiche ancora in Figma.
  - Nell'anteprima non compare l'elenco delle scelte sotto il fumetto: le scelte sono le righe sotto la vignetta.
- **Prove a domande** (pilota: I conti in ordine, pagina Analisi): **la pagina «Modelli» ha solo i modelli, le pagine delle tappe solo istanze**. Nella pagina Modelli c'è un componente per tipo di schermata («Modello · VS», «· Quiz», «· Esito», «· Interfaccia», «· Negozio», «· Autoradio», «· Tributo», «· Schermata iniziale», «· Fine»), ognuno in una scheda con nome e nota, e sotto i pezzi riusati («UI / Barra in alto», «UI / Sfida dal vivo», …). Dentro i modelli non ci sono più zone tratteggiate: ogni pezzo è un'istanza o un livello vero. La scheda «Prova · …» tiene solo ciò che non si vede (tempi, quante domande, soglia, premi); nella riga «schermate della prova · istanze dei modelli» ci sono:
  - **Presentazione (VS)**: un'istanza di «Modello · VS» con gli override: titolo e frase (campi), la posa dello sfidante (pannello a destra), gli sfidanti a scelta negli slot «Sfidante a scelta N» (posa da scambiare, frase quando lo scegli). Gli slot in più sono spenti con l'occhio; nome dello sfidante e argomento li scrive il gioco.
  - **Domande**: una voce per domanda (trascina per riordinare, ⌘D ne aggiunge una), ognuna con un'istanza di «Modello · Quiz» dove si scrivono domanda, le quattro risposte, «giusta?» sì / no (il plugin accende il verde) e la spiegazione; sotto, la fonte (non si vede nel gioco). «Domanda n/tot» e il contatore delle giuste li calcola il gioco.
  - **Esiti**: due istanze di «Modello · Esito» (superata, non superata) con il messaggio come campo. «Modello · Esito» per ora vale solo in Figma: nel gioco l'esito è ancora impaginato dal CSS.
  - Copy (Ma tu lo sai cosa facciamo?) e Social (Sfida social) hanno ancora la struttura precedente: si rifanno allo stesso modo dopo l'approvazione del pilota.
- **Prove d'azione e puzzle** (gran premio, bici, pugilato, bomboletta; puzzle analytics, design, social): per ora restano com'erano. La scheda «Prova · …» è la configurazione; le schermate stanno in una riga, come per i negozi: **il master della prova** (componente «Prova · <titolo> · master»: fondale e presentazione VS con chi gioca, lo sfidante nella sua posa, argomento, titolo, battuta, «Via!» e, dove c'è, la sfida dal vivo), poi la presentazione, **una schermata per domanda o momento del gioco** e gli esiti (superata, non superata), ognuna un'istanza del master con la presentazione spenta. Nelle prove d'azione (gran premio, bici, pugilato, bomboletta) gli elementi del campo di gioco stanno spenti nello sfondo del master e le schermate li accendono; i valori dei contatori sono d'esempio. I puzzle (analytics, design, social) hanno lo stesso trattamento in «passo · @altro» (master con pannello e consegna, poi da risolvere, risolto, esiti) ma non sono nella scaletta del gioco. Limiti: mancano gli sprite in bici, del pugilato e dei veicoli (al loro posto le pose); le schermate nuove si fanno ancora con un agente.
- **Negozio**: la scheda «Negozio · …» è la configurazione. Il frame «… · vetrina e oggetti» mette in fila, come per le scene, **il master del negozio** (componente «Negozio · <nome> · master»: fondale, insegna col nome vero, negoziante in vetrina, fumetto con avatar, nome e battuta d'accoglienza) e **una schermata per reparto**, nell'ordine delle linguette del gioco (garage: Dal meccanico, Reparto speciale, Banco; boutique: Testa, Outfit; botteghe: un solo Banco). Ogni schermata è un'istanza del master più lo scaffale del reparto (linguetta accesa, righe con icona, nome e prezzo; nella boutique la griglia delle grucce) e la scheda del primo oggetto. Il reparto di uno scaffale sta nel dato «items» (id degli oggetti): il plugin ricopia solo quelle voci. Le righe sono bloccate: si cambiano nelle voci sotto, il nome nella scheda dell'oggetto. I testi nuovi sono in Inter con il segno del font del gioco: sul Mac «Applica font del gioco» li converte. Limiti noti: gli outfit non hanno ancora una miniatura in Figma (nella griglia c'è il nome); la griglia della boutique non si ricalcola da sola; se si sposta un oggetto di reparto va rifatta la schermata (oggi lo fa un agente).
- **Epilogo**: «Anteprima del premio · …» mostra la scena finale con il pannello del premio. Titolo e testo si scrivono direttamente sul pannello. Il plugin, dove ci sono i font del gioco, copia il testo nel segnaposto trasparente del componente, così il pannello si allunga come nel gioco. Il filmato resta il frame «Motion · …».

I campi sono gli stessi di prima (stessi nomi `@…`), solo spostati: inviare al gioco funziona come sempre.

### Regia delle battute: tendine

Ogni battuta ha la riga «Regia» con sei istanze dei component set «Regia / Lato · Piano · Ingresso · Effetto · Simbolo · Tono» (pagina «10 · Libreria», descrizione `regia:<campo>`): si seleziona la pillola e si sceglie il valore nel pannello di destra, come per le pose. «come il gioco» lascia il campo vuoto (vale la regia generale del tema). Sotto c'è «Durata in Autoplay (ms)», un testo normale. Le scene «scelta» hanno la tendina «Piano». Le etichette e il loro significato stanno in `src/figma/direction.ts`.
- Un personaggio o una posa nuovi: prima nel gioco (asset e `characters/*.json`), poi `npm run figma:library` e gli script qui sotto.

Restano lavoro da agente nei JSON: nuovi documenti interi (una scena, un negozio, un quiz nuovo), nuovi elementi dentro una scena, nuovi fotogrammi chiave.

## Comandi

| Comando | Che cosa fa |
| --- | --- |
| `npm run figma:pull` | Figma → gioco. Legge le tavole con `FIGMA_TOKEN` (in `.env.local`, mai nel repo) e riporta nei JSON ciò che è cambiato. `-- --dry` mostra soltanto; `-- --from x.json` usa il risultato di `diff-content.figma.js`. Un file viene scritto solo se rispetta ancora lo schema. Poi `npm run validate`. |
| `npm run figma:push` | Gioco → tavole: scrive `.studio/figma/contenuti-N.svg` (ogni testo ha per nome il puntatore al campo, es. `@quizzes/copy-prova#questions.0.options.1.text`). |
| `npm run figma:motion` | Timeline → `.studio/figma/motion.json` (fotogrammi chiave campionati dal motore). |
| `npm run figma:library` | Gioco → `.studio/figma/`: `library.json` (set e varianti), `library-files.json` (file di ogni variante), `scene-assets.json` (asset di ogni elemento di scena), `poses.json` (campi posa: `src/figma/poses.ts`). |

Le variabili del tema via `FIGMA_TOKEN` si leggono solo se il piano Figma espone l'API delle variabili; altrimenti si passa dal connettore (`--from`).

## Script da eseguire in Figma (connettore MCP, `use_figma`)

Caricare in Figma passa dal connettore Figma di Claude o Codex: non serve nessun token nel repo.

| File | Quando |
| --- | --- |
| `tokens.figma.js` | Crea o aggiorna variabili e stili di testo dal tema. |
| `layout-content.figma.js` | Dopo aver caricato i `contenuti-N.svg` (upload_assets) nella pagina dei contenuti: li impagina in schede, lega colori e stili, salva le impronte di partenza. |
| `diff-content.figma.js` | Restituisce solo i testi cambiati dall'ultima impaginazione e le variabili del tema: è l'ingresso di `figma:pull -- --from`. |
| `apply-motion.figma.js` | Dopo aver caricato `motion-data.svg` nella pagina delle scene: crea i frame «Motion · …» con timeline e sottotitoli. |
| `library.figma.js` | Con `library.json`: crea o aggiorna la pagina «10 · Libreria». Torna le varianti nuove ancora senza immagine: si caricano con `upload_assets` (`nodeIds`, `scaleMode: FIT`) dai file di `library-files.json`; gli SVG vanno prima convertiti in PNG, le immagini oltre 4096 px ridotte. |
| `scene-instances.figma.js` | Con `scene-assets.json`: trasforma gli elementi immagine delle scene in istanze della libreria e ne annota l'asset nelle impronte. Non tocca i frame «Motion · …». |
| `pose-rows.figma.js` | Con `poses.json`: aggiunge alle tavole le righe «posa» e le loro impronte. Da rilanciare dopo aver rigenerato le tavole. |
| `regia.figma.js` | Con in testa `const DATA = <npx tsx scripts/figma/regia-data.ts>`: aggiunge a battute e scelte le tendine di regia, la durata e la posa di chi gioca, con le loro impronte. Rilanciabile: fa solo ciò che manca. I component set «Regia / …» devono già esserci in Libreria. |
| `organize.figma.js` | Con in testa `const DATA = <npx tsx scripts/figma/organize-data.ts>` (il piano dei capitoli, dalla scaletta): una pagina per capitolo e una riga per passo con tutto ciò che usa. Rilanciabile; trova le cose per contenuto, ovunque siano. Va rilanciato dopo gli script di bootstrap qui sopra, che lavorano ancora sulla pagina dei contenuti e sulla vecchia pagina delle scene. |
| `map.figma.js` | Con in testa `const DATA = <npx tsx scripts/figma/map-data.ts>` e `map-read.js`: rifà il frame della mappa (tiene lo sfondo) e la sua impronta. |
| `arrange-screens.figma.js` | Dà nome e posto alle schermate importate con `html_to_figma`. |

Di contorno: `capture.mjs` (fotografa le schermate del gioco con Playwright, serve `npm run dev` sulla porta 5199), `build.mjs` (le compone in documenti HTML per `html_to_figma`), `check.mjs` (anteprima locale), `data-svg.mjs` (impacchetta un JSON in un SVG, per dare dati grandi a uno script Figma senza incollarli), `lib.ts` (elenco dei campi esposti; le regole stanno in `src/figma/contentMap.ts`).

## Giro completo: Figma → gioco

Decisione del 11/12: lo Studio non è più la via per modificare; si lavora in Figma. Il rientro si fa in due modi: da soli, col pulsante «Invia al gioco», oppure lasciando il pacchetto a un agente.

1. **Chi modifica** cambia in Figma testi e valori (pagina 1), pose (variante dell'istanza, sulle tavole e nelle scene), fondali e oggetti di scena, voci degli elenchi (col plugin), colori e misure (variabili «Tema · default»), posizioni, misure, opacità e rotazione degli elementi nelle 17 scene, tempi dei fotogrammi chiave e sottotitoli nei frame «Motion · …» (pagina 2).
2. Apre il plugin **«GigiGTA · Invia al gioco»** (libreria dell'organizzazione): «Controlla le modifiche» elenca che cosa è cambiato.

### Da soli: «Invia al gioco»

3. «Invia al gioco» apre nel browser `https://xmas26.zatteo.workers.dev/invia` con il pacchetto nell'indirizzo, dopo `#` (compresso; quella parte non viaggia in rete finché la pagina non la manda). Se è troppo grande il plugin lo copia e la pagina chiede di incollarlo.
4. La pagina lo manda a `/api/figma` con la sessione Access di chi la apre. Il Worker (`worker/figma.ts`) applica il pacchetto ai contenuti del ramo con la stessa logica di `figma:pull` e fa **un commit**, tutto o niente: se una modifica non è applicabile, uno schema la rifiuta o la validazione del progetto trova errori nuovi, non scrive nulla e la pagina elenca i problemi. Workers Builds ripubblica il sito in un paio di minuti.
5. Il plugin chiede a `/api/figma/esito?id=…` (domanda senza credenziali: «questo pacchetto è arrivato?») e, quando la risposta è sì, **riallinea Figma da solo**: nuove impronte per ciò che è stato inviato, righe tolte cancellate e rinumerate, stato «✓ Nel gioco». Quell'indirizzo, e solo quello, è pubblico: in Cloudflare Access è un'applicazione a parte («Xmas26 · esito invio da Figma (pubblico)», regola *bypass*); risponde sì o no per un identificativo casuale e non espone contenuti. Se il plugin non riesce a interrogarlo, si scrive nel plugin il codice che la pagina mostra dopo «Fatto».
6. Ogni pacchetto ha un identificativo, scritto nell'ultima riga del commit (`Figma-Package: …`): rimandarlo non lo applica due volte. Se il pannello viene chiuso durante l'invio, alla riapertura riprende ad aspettare l'esito.

Nel plugin non ci sono credenziali e non fa chiamate autenticate: chi scrive nel gioco è sempre una persona con accesso al sito. Quello che entra così **non passa da una revisione**: resta la validazione automatica, e ogni invio è un commit che si può annullare.

### Con un agente: «Lascia pronto per un agente»

3. «Lascia pronto per un agente» scrive il pacchetto nel livello nascosto `pacchetto per il gioco (non toccare)` della pagina «Inizia qui» e lo stato in chiaro (`Rientro · stato`: «⏳ In attesa dell'agente · N modifiche · …»).
4. **L'agente** (connettore Figma, `use_figma`): `npm run figma:tools`, esegue `.studio/figma/scan.figma.js` (oppure legge il livello del pacchetto), salva il risultato in un file e lancia `npm run figma:pull -- --from <file> --dry`, poi senza `--dry`, poi `npm run validate` e i test. Commit e push.
5. **Riallineamento**: esegue `.studio/figma/aligned.figma.js`, che fa per il pacchetto lasciato nel file ciò che il plugin fa dopo un invio riuscito (impronte, righe tolte, scene, filmati, stato «✓ Allineato col gioco»). Per rigenerare tutto da zero restano `npm run figma:push` (+ `layout-content.figma.js`, poi `pose-rows.figma.js`) e `npm run figma:scenes` (+ `snapshot-scenes.figma.js`, poi `scene-instances.figma.js`).

Che cosa **non** rientra da Figma: livelli aggiunti, cancellati o rinominati, fotogrammi chiave aggiunti o tolti, nuove domande/oggetti/scene. Il plugin e `figma:pull` lo segnalano come problema; lo fa l'agente nei JSON.

Il sorgente del plugin è in `tools/figma-plugin/` (`code.ts`, `ui.html`): si pubblica con `update_generative_plugin`, mandando come `code.ts` il file `.studio/figma/plugin.code.ts` che `npm run figma:tools` ricava togliendo le righe di solo commento (la richiesta ha un tetto di 100 KiB; lo script controlla che il codice resti identico e che il file ci stia) (id `a259b712-9ddb-48f9-9a0f-3e57c21e3b11`); Figma rifiuta `@ts-nocheck`, `any` esplicito e variabili inutilizzate. Niente chiavi nel plugin: il sorgente è leggibile da chi vi accede.

## Caratteri

Nella raccolta «Tema · default» ci sono tre variabili di testo: `fonts/display`, `fonts/heading`, `fonts/body`. Vi sono agganciati 695 livelli delle schermate catturate e gli stili «Gioco/…»: cambiando il valore («Pricedown» per display, «GTAArtDeco» per titoli ed etichette: sono i file della cartella `font/`) cambia tutto. Il connettore non ha quei caratteri: li applica il pulsante «Applica i font del gioco» del plugin, dal computer che li ha installati (variabili, stili e tutti i testi delle pagine del gioco). Dopo, gli agenti da remoto non possono più modificare quei testi: le modifiche si fanno in Figma o rigenerando le tavole. Non rientrano nel gioco: i caratteri del gioco stanno in `content/themes/default.json`. Il plugin lo fa anche da solo ogni volta che si apre (sul computer con i font): i testi nuovi scritti da un agente nascono in Inter e alla prima apertura passano ai font del gioco. Nel gioco anche `fonts.body` è GTAArtDeco: niente più font di sistema.

### Stili di testo (scala «Gioco/…»)

Ogni testo delle pagine del gioco usa uno stile della scala, in tre ruoli e dimensioni fisse (px a 1920×1080):

| Ruolo | Font | Dimensioni |
| --- | --- | --- |
| `Gioco/Display/NN` | Pricedown (`fonts/display`) | 22 · 44 · 52 · 64 · 72 · 92 · 96 · 110 · 130 · 160 · 220 |
| `Gioco/Forte/NN` | GTA Art Deco Bold (`fonts/heading`) | 16 · 18 · 22 · 24 · 26 · 28 · 30 · 34 · 36 · 40 · 46 · 52 · 64 · 72 · 88 |
| `Gioco/Testo/NN` | GTA Art Deco Regular (`fonts/body`) | 11 · 13 · 15 · 18 · 20 · 24 · 28 · 30 · 32 · 34 · 36 · 40 · 48 · 54 |

`Gioco/Display/72`, `Gioco/Forte/72`, `Gioco/Forte/36`, `Gioco/Testo/36` e `Gioco/Testo/30` hanno anche la dimensione legata alle variabili del tema (`sizes/title`, `sizes/text`, `sizes/small`). Gli stili «Tavole/…» restano per le annotazioni delle tavole.

Come si tiene in ordine: il plugin, sul computer con i font (all'apertura, con «Applica i font del gioco» e prima di ogni invio), mette il font del gioco agli stili e li lega alle variabili `fonts/…`, poi **aggancia ogni testo senza stile allo stile del suo ruolo con la dimensione più vicina** (a pari distanza la più grande). Restano fuori i testi dentro le istanze (si agganciano nel component), le zone «solo riferimento», le memorie nascoste e i testi con più font insieme. Un testo che cambia dimensione per agganciarsi (es. 46 → 44) nelle scene torna nel gioco al prossimo invio, come ogni cambio di corpo. Per cambiare un corpo o un font in tutto il file si cambia lo stile, non i testi. Gli agenti da remoto non hanno Pricedown e GTA Art Deco, e Figma non lascia agganciare un testo a uno stile il cui font non è caricato. Finché gli stili non sono convertiti, gli agenti agganciano i testi agli stili «Gioco/…» ancora in Inter (i «Display» in Anton, più stretto e vicino a Pricedown). Sul Mac «Applica i font del gioco» converte una volta gli stili e tutti i testi agganciati seguono. Dopo la conversione, i testi nuovi di un agente nascono in Inter con il segno del ruolo (`gigigta/font`) e il plugin li aggancia alla prima apertura. Con i font condivisi del team (piani Organization / Enterprise) il limite sparirebbe.

### Bordino nero (testi e indicatori)

Come nell'HUD dei GTA, testi e indicatori hanno un bordino nero all'esterno. Nel tema: `colors.outline` (colore) e `sizes.outline` (spessore in px, 0 = niente bordino); in Figma sono le variabili `colors/outline` e `sizes/outline`, legate al tratto esterno dei testi e degli indicatori (puntini, barre, manopole) dei componenti «UI / …», e tornano nel gioco col plugin. Nel gioco vale per tutti i testi (`-webkit-text-stroke` con `paint-order: stroke fill`, così il tratto sta fuori dal carattere) e per barre, puntini e pillole della barra in alto (`outline`). I testi scuri su fondo chiaro (pillole gialle, tasti, fumetti bianchi) restano senza: l'elenco in fondo a `src/ui/styles.css` e `src/gameplay/trial/spray.css` è preso dalle regole con colore scuro; una regola nuova con testo scuro va aggiunta lì.

## Limiti noti

- Pricedown e GTA Art Deco non sono disponibili al connettore: gli stili nuovi della scala nascono in Inter e i testi si agganciano agli stili solo quando il plugin gira sul computer che ha i font.
- I frame «Motion · …» usano ancora immagini proprie, non istanze: un cambio di posa in una scena non si vede nel suo filmato finché non lo si rigenera.
- Le cinque tavole dei titoli di apertura sono frame, non istanze: la loro immagine non si cambia con le varianti.
- La sfocatura del fondale nel prologo non è stata convertita in motion.
- I sottotitoli dei frame «Motion · …» sono copie: quelli che tornano nel gioco sono sulla tavola 7.
