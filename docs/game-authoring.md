# Game authoring — specifica operativa

## Obiettivo UX
Xmas26 Studio è un editor locale WYSIWYG per designer, non un IDE. Un unico modello dati alimenta editor e runtime; nessuna duplicazione di stato o rendering. Le modifiche devono essere visibili immediatamente nella preview reale. Il JSON resta la sorgente versionabile; editor con import/export e salvataggio atomico locale limitato alle directory autorizzate. Undo/redo, dirty state, autosave di bozze, diff prima della pubblicazione, backup. Nessun servizio cloud obbligatorio.

## Layout
Sinistra: storyboard, scene, ricerca e asset browser. Centro: canvas 16:9 con preview reale e manipolazione diretta. Destra: inspector contestuale. In basso: timeline multitraccia con zoom, playhead, scrub, snap, drag/drop, trim, duplicazione e riordino. Preview da qualsiasi scena con fixture di stato. Story graph per diramazioni, condizioni e fallback. Timeline e grafo condividono gli stessi ID; non appiattire le diramazioni.

## Grafica
Figma resta sorgente di personaggi, fondali, veicoli, oggetti e UI kit. Import batch tramite API se consentito, plugin locale o file manuali; cache, manifest con ID logico, node ID, path, hash, dimensioni. Mai chiamate Figma a runtime. PNG/SVG sorgenti, WebP alpha dove utile. Frame quadrati coerenti con cast esistente, anchor piedi per pose, maschera circolare UI per ritratti. Non alterare gli asset approvati. Leggere checklist cast esistente.
Canvas: selezione, spostamento, resize, rotazione, flip, opacità, z-order, anchor, crop, safe area, griglia e snap. Inspector con valori numerici. Layer nominati, gruppi, blocco e visibilità. Sostituzione asset mantenendo geometria e ID. Preset layout riutilizzabili e override per scena. Token CSS condivisi con Phaser: palette, font, spaziature, bordi, ombre; editor tema con preview. Distinguere token globali da override locali. Coordinate logiche 1920x1080, scaling uniforme. Evitare rigging; cambio pose, espressioni, tween, zoom, parallasse e particelle.

## Timeline
Tracce: fondali, personaggi, oggetti, camera, dialoghi/sottotitoli, musica, voci, SFX, effetti e trigger. Clip con startMs, durationMs, assetId, proprietà e keyframe opzionali. Timeline relativa alla scena, non al tempo assoluto del gioco. Scene interattive hanno durata nominale, timeout, outcome e fallback; mostrare stima percorso nominale e massimo configurato. Pause e attese input esplicite; scrub non deve assegnare premi o modificare inventario. Separare clock di preview e stato di gioco. Editor di percorso guida con punti spline, oggetti e durata; auto avanza sempre in Show. Audio waveform facoltativa, sincronizzazione e volume per traccia obbligatori. Tributo protetto da skip automatico.

## Contenuti
Form generati da schemi: dialoghi con speaker, pose, expression, text, voice, timing; quiz con opzioni, soluzione e feedback; puzzle con elementi e soluzione; scelte con outcome; shop con catalogo, prezzi, stock, effetti; ricompense; galleria con anni e avatar; cutscene; location e route. Aggiungi, duplica, riordina, elimina con controllo riferimenti. Nessun codice arbitrario nei contenuti. Ricerca e sostituzione testi, anteprima, errori inline. ID immutabili indipendenti dai titoli. Placeholder espliciti per dati aziendali mancanti.

## Contratti
content/game.json definisce entry e configurazione; content/missions, dialogues, quizzes, puzzles, shops, items, characters, routes, locations, galleries, layouts, themes, timelines. Nodo globale: id,type,config,next/outcomes,targetDurationSec,timeoutSec,fallback. Registry schema+handler. Handler restituisce outcome/effects; StoryRunner applica transazioni una sola volta. Stato serializzabile: currentNode, credits, xp, inventory, flags, choices, completedMissions, elapsedSec, schemaVersion. Condizioni/effetti whitelist. Validare grafo, riferimenti, loop senza uscita, asset, budget e migrazioni. Layout e timeline dichiarativi separati da testi e logica. Runtime e editor usano stessi componenti di rendering.

## Roadmap e criteri
1. Audit repository e Figma; ADR e schemi; template ufficiale Phaser/React/TS/Vite con versioni fissate.
2. Vertical slice con placeholder: guida, dialogo, quiz, shop, reward, cutscene.
3. Editor MVP immediato: canvas con selezione/trasformazioni/sostituzione asset, timeline scene e clip con drag/trim, form dialoghi/quiz/shop, preview, salvataggio e undo. Non rimandare a fine progetto.
4. Puzzle, galleria, regia, audio, percorso editor, tema e grafo.
5. Asset approvati, contenuti, tributo e finale approvato. QA e packaging offline.

Test di accettazione obbligatorio: un designer senza codice deve sostituire un personaggio, spostarlo e ridimensionarlo, cambiare un colore globale, cambiare una battuta e relativa posa, riordinare due scene, accorciare un clip, modificare una risposta e un prezzo, salvare, riaprire, annullare una modifica e giocare la versione aggiornata. Nessun intervento su src/engine. Test round-trip e screenshot prima/dopo. Eseguire validate, test, test:e2e, build; verificare offline, durata, regia, audio, proiettore. Documentare ciò che non è verificato.

## Distribuzione
Build statica con launcher localhost Mac/Windows e runtime incluso o prerequisito verificato. Editor separato dalla release. Fallback video registrato. Niente richieste esterne, credenziali o dati personali nuovi in repo pubblico. Comandi previsti: dev, editor, sync:figma, validate, test, test:e2e, build, preview, package. Implementarli e documentarli; non presumerli esistenti.
