# Piano di sviluppo · Xmas26

Stato: **approvato il 9 dicembre 2026.** Fasi 0–3 fatte, vedi [Stato](#8-stato). Integra [AGENTS.md](../AGENTS.md) e [game-authoring.md](game-authoring.md) con due vincoli aggiuntivi: massima editabilità e integrazione con Figma. Dove questo piano e la specifica divergono, la divergenza è dichiarata.

## 1. Audit: cosa c'è davvero

### Repository
- Nessun codice. Solo documentazione, 4 font e ~660 MB di PNG del cast (archivio, prove, istantanea Figma del 4 dicembre).
- Il repository è **pubblico**. Contiene già ritratti e nomi dei colleghi.
- `.gitignore` esclude tutti i PNG fuori da `assets/`: gli asset di gioco devono stare sotto `assets/`.

### Figma (letto il 9 dicembre via MCP, sola lettura)
Il file è cambiato rispetto a Handoff e istantanea:

| Voce | Documentato | Reale oggi |
|---|---|---|
| Pagina del cast | «Scontornati», frame `201:373` | Pagina «Cast» `8:10`, sezione «Set personaggi» `277:40` |
| Righe | 21 | 23: ci sono anche Andrea M `277:106` e Francesco `306:2` |
| Mancanti | 5 | 3: Danilo, Marina V, Fabio |

Cose che condizionano il motore:
- **Struttura delle righe non uniforme.** Contenitori a volte `section`, a volte `frame`; avatar chiamati `avatar`, `Avatar`, `Avatar · Nome`, `Avatar · Neutra`; pose dentro `pose`, `Frame 1`, `Frame 4` o sciolte nella riga. Non si può importare per nome senza una mappa.
- **Varianti disuguali.** Luigi 6 pose, Matteo 7 (tre con toppe «Occhi e fronte» sovrapposte), gli altri 3. Espressioni avatar: 1 per quasi tutti, 2 per Andrea M, 3 per Francesco. Il sistema dialoghi deve avere fallback di posa/espressione, non può presumere il set completo.
- **Pose non quadrate e non omogenee.** Altezza 1536 (Paola 1546), larghezze da 485 a 856; le nuove sono 768×1536. L'anchor piedi va calcolato dall'alfa all'import, non assunto.
- **Avatar.** 1254×1254, disco colore separato quasi ovunque (Luigi no), figura spesso con offset y=38 e maschera ellittica.
- **Grafiche di gioco: non esistono.** La pagina «Grafiche» contiene slide 1280×720 (Title, Logo, Cast01/02, Bg01, Texture01–06) e un logo. Mancano fondali EUR, POI, veicoli, oggetti, UI kit, le quattro copie GG e i dieci avatar storici di Paolo.

**Conseguenza:** il rischio principale non è il codice, è il materiale. Il gioco nasce con placeholder e la pipeline Figma deve rendere banale sostituirli.

## 2. Principi

1. **Un solo modello dati.** `content/*.json` validato da Zod. Editor e gioco montano gli stessi componenti di rendering; l'editor non ha una sua «anteprima».
2. **Tutto ciò che si vede o si legge è dato.** Testi, posizioni, durate, colori, prezzi, percorsi. Il motore conosce solo tipi di nodo, condizioni ed effetti in whitelist.
3. **Ogni campo editabile ha un controllo.** I form dell'inspector sono generati dagli schemi: un campo nuovo nello schema compare nell'editor senza scrivere UI.
4. **Figma possiede i pixel, lo Studio possiede regia e contenuti.** Mai Figma a runtime: la build legge solo file locali.
5. **Asset per ID logico, mai per percorso.** `char.luigi.pose.rilassata`, non `assets/.../01-bambola….png`. Sostituire un asset non tocca i contenuti.

## 3. Integrazione Figma

### 3.1 Pipeline
```
Figma ──(adapter)──▶ assets/sorgenti-gioco/ ──(normalizza)──▶ assets/game/*.webp
                          │                                    │
                          └────────▶ content/assets.manifest.json ◀── Studio / gioco
```
Tre adapter, stesso formato in uscita, così il resto della pipeline non sa da dove arrivano i file:

| Adapter | Uso | Requisiti | Quando |
|---|---|---|---|
| **REST** (`npm run sync:figma`, pulsante «Sincronizza» nello Studio) | Batch ripetibile, anche da CI locale | Token personale Figma in `.env.local`, mai nel repo | Fase 1 |
| **Manuale** (cartella `assets/sorgenti-gioco/inbox/` con nomi = ID logici) | Fallback, asset non Figma, audio | Nessuno | Fase 1 |
| **Plugin locale** «Invia al gioco» | Dal canvas Figma allo Studio aperto su localhost, senza token | Plugin di sviluppo consentiti dall'organizzazione | Fase 4, se serve |

Durante lo sviluppo un agente può fare la stessa sincronizzazione via MCP: utile per partire, ma non è una soluzione per il designer.

### 3.2 Mappa, non rinomina
Il cast approvato non si tocca, nemmeno nei nomi dei layer. `content/figma-map.json` associa `fileKey + nodeId → ID logico` con ruolo (`avatar.figura`, `avatar.disco`, `pose`, `toppa`). La mappa iniziale viene generata dalla struttura reale e corretta a mano una volta. Per le pose con toppe (Matteo) l'import esporta il gruppo composto.

Per le **grafiche nuove** si usa invece una convenzione, perché lì si parte da zero: pagina Figma «Gioco», nomi layer = ID logici (`bg.eur.fungo`, `prop.petalo`, `ui.btn.primary`). Niente mappa da mantenere.

### 3.3 Manifest
Per ogni asset: ID logico, `fileKey`, `nodeId`, versione del file Figma, percorso, SHA-256, dimensioni native, bounding box dell'alfa, anchor (piedi per le pose, centro per gli avatar), stato (`approvato` / `da-sistemare` / `placeholder`), licenza/origine. Lo stato arriva dal registro del cast: lo Studio segnala quando una scena usa un asset non approvato.

Normalizzazione all'import: verifica canale alfa, ritaglio trasparente, anchor calcolato, WebP alpha a risoluzione nativa più una variante ridotta per il runtime. Gli originali non vengono modificati.

### 3.4 Layout di scena da Figma
Il passo che dà più editabilità: un frame 1920×1080 nella pagina «Gioco» chiamato `scene/<id>` diventa un layout. Ogni layer con nome = ID logico diventa un elemento con posizione, dimensione, rotazione, opacità e ordine. Il designer compone in Figma, anima e rifinisce nello Studio.

**Regola di conflitto (tre vie, per elemento).** Il layout salva la geometria ricevuta da Figma (`figmaBase`) accanto a quella corrente.
- Elemento mai toccato nello Studio → la nuova sincronizzazione lo aggiorna.
- Elemento modificato nello Studio → resta la modifica locale; lo Studio mostra «cambiato in Figma» con accetta/ignora per elemento.
- Elemento rimosso in Figma ma usato in timeline → non viene cancellato, viene segnalato.

Timeline, keyframe, dialoghi e logica non vengono mai sovrascritti dalla sincronizzazione.

### 3.5 Token
Variabili Figma (colori, spaziature, raggi, tipografia) → `content/themes/*.json` → variabili CSS per React e stessa sorgente per Phaser. Token globali separati dagli override di scena. Da verificare: il file oggi ha variabili? L'API REST delle variabili richiede piano Enterprise sul file; in alternativa si leggono via plugin o MCP.

### 3.6 Fuori perimetro
Studio → Figma (scrivere indietro posizioni o testi) **non** è nell'MVP: raddoppia i casi di conflitto e non serve al test di accettazione. Si può aggiungere dopo come export one-shot.

## 4. Architettura

```
content/        JSON dichiarativi (game, missions, dialogues, quizzes, puzzles, shops,
                items, characters, routes, locations, galleries, layouts, themes, timelines)
                + assets.manifest.json, figma-map.json
assets/game/    asset normalizzati dal sync (versionati: la build è offline)
schemas/        Zod, versionati, con migrazioni
src/engine/     StoryRunner, store unico, clock, eventi, condizioni, effetti, salvataggi
src/gameplay/   moduli: drive, dialogue, quiz, choice, puzzle, shop, reward, cutscene, gallery
src/render/     componenti di scena condivisi da gioco e Studio (layout + timeline → Phaser)
src/ui/         HUD, dialoghi, quiz, shop, regia, token
src/editor/     Xmas26 Studio (entry Vite separata, esclusa dalla release)
scripts/        sync-figma, validate, package
tests/          unit, integration, e2e
```

Scelte da fissare in ADR:
- **Phaser + React + TS + Vite**, template ufficiale, versioni bloccate nel lockfile.
- **Store unico** (Zustand vanilla, usabile da Phaser e React). Stato di gioco serializzabile separato dallo stato dell'editor.
- **Due clock.** Clock di gioco per lo stato; clock di preview per lo scrub. Lo scrub rende una scena come funzione pura di `(layout, timeline, t)` e non applica effetti: è ciò che rende sicuro trascinare il playhead.
- **Effetti come transazioni con ID.** Lo StoryRunner li applica una volta sola; restart e checkpoint riapplicano da snapshot.
- **Studio = dev server locale.** Un middleware Vite espone lettura/scrittura atomica limitata a `content/` e `assets/game/`, backup prima di ogni salvataggio, diff prima della pubblicazione. Nessun backend in produzione.
- **Undo/redo a istantanee** del documento immutabile (le parti non modificate sono condivise); un trascinamento è una sola voce.
- **Budget di tempo nei dati.** Ogni nodo ha `targetDurationSec` e `timeoutSec`; `validate` calcola percorso nominale e massimo e fallisce oltre 600 s. Il tributo ha `skippable: false` imposto dallo schema.

## 5. Fasi

Ogni fase si chiude con `validate`, test, build e screenshot ispezionati. Niente fase «solo motore»: dalla fase 2 c'è sempre qualcosa da giocare, dalla 3 qualcosa da editare.

| Fase | Contenuto | Uscita verificabile |
|---|---|---|
| **0 · Fondamenta** | Scaffold, ADR, schemi base, `validate`, CI locale, prima `figma-map.json` e manifest del cast OK | `npm run validate` e `npm run sync:figma` funzionano; manifest con gli 11 personaggi OK |
| **1 · Pipeline asset** | Adapter REST e manuale, normalizzazione, anchor, stati, asset browser minimale | Cambio un PNG in Figma, sincronizzo, lo vedo cambiato senza toccare JSON |
| **2 · Vertical slice** | Guida su spline → dialogo → quiz → shop → reward → cutscene, con placeholder; regia base (pausa, skip, restart, mute, fullscreen) | Una missione giocabile da inizio a fine, e2e verde |
| **3 · Studio MVP** | Canvas con selezione/sposta/ridimensiona/ruota/z-order/sostituisci, timeline con drag e trim, form generati per dialoghi/quiz/shop, tema globale, riordino scene, salva, undo, preview reale | **Test di accettazione del designer** (game-authoring.md) superato ed eseguito in e2e |
| **4 · Completamento** | Puzzle, scelte, galleria, checkpoint, autopilot e modalità Show/Autoplay, audio per traccia, editor del percorso, story graph, layout da frame Figma, eventuale plugin | Tutte le missioni giocabili con placeholder, run nominale ≤ 600 s |
| **5 · Contenuti e consegna** | Asset definitivi, testi, tributo, finale approvato, QA, packaging offline Mac/Windows, fallback video, prova sul computer reale | Definition of done di AGENTS.md |

**Divergenza dalla specifica:** «layout di scena da Figma» è in fase 4, non nell'MVP. Prima serve che il layout sia editabile nello Studio; l'import da frame è un secondo modo di produrre lo stesso JSON.

### Se il tempo stringe: ordine dei tagli
1. Plugin Figma (resta REST + manuale).
2. Story graph visuale (resta la lista scene con outcome nei form).
3. Waveform audio, particelle, parallasse.
4. Editor del tema completo (resta la modifica dei token principali).
5. Puzzle di associazione/selezione (resta ordinamento + quiz + scelte).

Non si tagliano: validazione, undo, salvataggio atomico, regia, fallback video, round-trip editor → JSON → gioco.

## 6. Decisioni aperte

| # | Decisione | Perché blocca | Default se non arriva risposta |
|---|---|---|---|
| 1 | ~~Data della presentazione e macchina~~ **Decisa: 16 dicembre 2026, MacBook Pro + proiettore.** Vedi [presentazione.md](presentazione.md) | Chiusura contenuti lunedì 14 | Windows esce dal perimetro; resta da sapere la risoluzione del proiettore |
| 2 | **Repository pubblico.** Testi su persone reali, tributo, nuovi asset del cast | AGENTS.md vieta nuovi asset personali/aziendali senza autorizzazione | Nel repo solo placeholder e contenuti neutri; contenuti reali in una cartella locale ignorata da git |
| 3 | **Token Figma** per l'adapter REST (e se l'organizzazione lo consente) | Senza, il sync ripetibile è solo manuale o via agente | Adapter manuale + sync via MCP durante lo sviluppo |
| 4 | **Chi produce fondali, POI, veicoli, UI kit** e quando | Oggi non esistono | Placeholder geometrici con ID logici definitivi |
| 5 | **Finale** e contenuto del tributo (dieci avatar storici) | Decisione narrativa | Nodo finale segnaposto, tributo con slot vuoti |
| 6 | **Licenze** dei font in `font/` e uso del logo in stile GTA VI nella pagina «Grafiche» | Uso interno e distribuzione sono casi diversi; non verificato | I font non entrano nella build finché non confermati; il logo non viene importato |

## 7. Cosa non è stato verificato
- Contenuto delle pagine Figma «Foto sorgente», «Prove», «Inspiration» (non necessarie al gioco).
- Presenza di variabili e stili nel file Figma.
- Qualità e alfa dei PNG oltre a quanto riportato nei registri esistenti.
- Disponibilità di token REST e di plugin di sviluppo nell'organizzazione.
- Licenze dei font.

## 8. Stato

Aggiornato il 9 dicembre 2026.

| Fase | Stato | Note |
|---|---|---|
| 0 · Fondamenta | fatta | Schemi, validazione, test, [decisioni](decisioni.md) |
| 1 · Pipeline asset | fatta in parte | Adapter locale e inbox provati. Adapter REST scritto ma **mai eseguito**: manca il token |
| 2 · Vertical slice | fatta | Prologo + missione Copy |
| 3 · Studio MVP | fatta | Test di accettazione del designer automatizzato in `tests/e2e/studio.spec.ts` |
| 4 · Completamento | fatta in parte | Fatti: puzzle (ordina, associa, seleziona), scelte, galleria/tributo, effetti sonori sintetizzati. Mancano: story graph, layout da frame Figma, audio reale, plugin |
| 5 · Contenuti e consegna | prelavorato | Gioco completo dall'inizio alla fine con grafica e testi **segnaposto**. Mancano asset definitivi, testi approvati, tributo vero, finale, launcher, fallback video |

### Prelavorato
Tutte le scene esistono e sono giocabili: prologo, quattro missioni (guida → dialogo → prova → premio → chiusura), tributo, finale. Percorso nominale 540 s, massimo 600 s.

| Missione | Luogo | Prova |
|---|---|---|
| GG Copy | Palazzo della Civiltà | quiz + shop |
| GG Design | Palazzo dei Congressi | puzzle di ordinamento + shop |
| GG Social | Laghetto | scelta + puzzle di selezione |
| GG Analytics | Palazzo dello Sport | puzzle di associazione + shop |

**Guida:** città libera dell'EUR vista dall'alto, con una utilitaria azzurro polvere: sterzo, freno, freno a mano e sgommate, palazzi contro cui si sbatte, traffico, linea del GPS, minimappa con la mappa illustrata del file Figma, tachimetro. Strade, laghetto, parchi e luoghi stanno in `content/cities/eur.json`.

Cosa è stato preso dai giochi fatti bene (meccaniche, non contenuti): camera che segue l'auto con minimappa, combo sulle raccolte con numeri che volano, battute che si scrivono da sole e si completano al clic, cartello d'ingresso di missione, indicatori di avanzamento nell'HUD, feedback sonoro su ogni azione, errori che fanno ridere e non bloccano.

**Tutti i testi e le dieci schede del tributo sono segnaposto** da sostituire dallo Studio; il finale resta da approvare.

### Verificato
- `validate`, 20 test unitari, 6 test e2e, `build`.
- Guida libera: si guida a mano, gli urti non bloccano, in Show il GPS porta a destinazione entro il margine anche senza toccare nulla.
- Autoplay dall'inizio al finale senza intervento, a tempo accelerato ×6 (`?speed=6`): quattro missioni completate, tributo non saltato, 540–600 s di tempo di gioco, nessun errore di console né richiesta esterna.
- Run intera in Autoplay a velocità reale (`npm run record`): 536 s di gioco in 537 s reali, nessun errore di console.
- A mano nei test: i tre tipi di puzzle (giusto e sbagliato), la scelta, il tributo che la regia non può saltare.
- Regia: pausa, salta, ricomincia scena, checkpoint. Errore al quiz non bloccante. Acquisto annullato dal ricomincia.
- Studio: sostituzione asset, spostamento e ridimensionamento sul canvas, colore globale, battuta e posa, riordino scene, trim di un clip, risposta e prezzo, salvataggio su disco, riapertura, undo/redo, anteprima giocabile, bozza automatica, blocco del salvataggio con errori.
- Screenshot ispezionati: guida, dialogo, puzzle, scelta, shop, tributo, finale.

### Non verificato
- `sync:figma` contro l'API reale. La mappa dell'EUR è stata presa da Figma a mano in questa sessione e messa in `assets/sorgenti-gioco/inbox/`.
- La sensazione di guida su un computer vero: provata solo in un browser senza scheda grafica.
- Provenienza e licenza della mappa illustrata dell'EUR: da confermare.
- Audio: gli effetti sono sintetizzati dal browser e non sono stati ascoltati (ambiente senza audio); nessun file audio provato.
- Schermo intero, proiettore, MacBook della presentazione, Safari. Launcher `Avvia Xmas26.command`: scritto e provato solo su Linux tramite `npm run presenta`, mai su macOS.
- Rotazione sul canvas, editor del percorso e form «Gioco» dello Studio: funzionano a mano, non hanno un test automatico.
