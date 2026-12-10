# Xmas26 — istruzioni per tutti gli agenti

## Priorità non negoziabile: editabilità
Il gioco è una presentazione interattiva offline di 10 minuti. Usare Phaser + React + TypeScript + Vite, Zod, Vitest e Playwright, senza backend di produzione o servizi a pagamento obbligatori. Figma XXXmas26 è la sorgente grafica; preservare il cast e leggere docs/Handoff.md e docs/Checklist_XXXmas26.md prima di intervenire. Non pubblicare nuovi asset personali o aziendali senza autorizzazione.

**L'editor visuale è parte dell'MVP, non un extra finale.** Dopo una vertical slice, consegnare subito authoring funzionante. Un designer deve poter modificare grafica, timeline e contenuti senza scrivere codice. Leggere [specifica editor e architettura](docs/game-authoring.md).

## Architettura
Separare content/ (JSON dichiarativi), assets esistenti e manifest, src/engine (StoryRunner, stato, clock, eventi, condizioni, effetti, salvataggi), src/gameplay (moduli riutilizzabili), src/ui (componenti e token), src/editor (entry separata), schemas/, scripts/, tests/. Nessun testo narrativo, percorso, prezzo, colore di tema o durata di scena hardcoded nel motore. ID stabili, schemi versionati, riferimenti validati. Un solo store; effetti atomici e idempotenti; niente eval. Phaser per mondo e guida; React per HUD, dialoghi, quiz, shop e editor.

## Trama
Prologo sul Fungo: Paolo pratica tai chi, dice «Usa l’A.I.» (intende l’intelligenza artificiale), si dissolve in petali di ciliegio; Luigi capisce «ad interim», si fa carico di tutti i ruoli e incontra le proprie copie GG Copy, Design, Social, Analytics nei POI EUR. Tributo ai dieci avatar storici di Paolo. Finale ancora da approvare; non inventare risultati aziendali. Budget nominale 540s + 60s margine: prologo 60, quattro missioni da 75, tributo 120, finale 60. Contenuti sensibili solo in ambiente autorizzato.

## Gameplay
Guida assistita su spline con sterzo laterale, accelerazione, raccolta e arrivo garantito; dialoghi con pose/espressioni; quiz, scelte, puzzle di ordinamento/associazione/selezione; shop con crediti virtuali, inventario, ricompense, cutscene e galleria. Errori comici non bloccanti. Regia: pausa, skip, restart, checkpoint, mute, fullscreen, autopilot; modalità Play, Show e Autoplay. Nessun salto automatico del tributo.

## Workflow
Audit del repo e Figma; non sovrascrivere asset approvati. Branch dedicati, commit piccoli, lockfile, documentare decisioni. Vertical slice con placeholder: guida → dialogo → quiz → shop → reward → cutscene; poi editor MVP, moduli restanti, asset, contenuti, QA. Agenti autonomi sulle decisioni reversibili, chiedere solo per accessi, dati mancanti o decisioni narrative sostanziali. Non dichiarare verifiche mai eseguite.

## Definition of done
Validazione schemi, grafo, asset, test unit/integration/e2e, build offline, screenshot ispezionati, nessun errore console o richiesta esterna in produzione, tutti i percorsi terminabili, run standard entro 600s, regia e checkpoint provati, fallback video. Verificare anche round-trip editor → JSON → gioco, modifica grafica senza codice, riordino timeline senza codice, undo e ripristino. Test sul computer reale della presentazione. README con comandi effettivi e licenze.