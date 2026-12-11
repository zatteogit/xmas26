# Il gioco su Figma

Il file Figma XXXmas26 non è solo la sorgente grafica: ci stanno anche i contenuti, le scene, i filmati e le schermate del gioco.
Qui ci sono gli strumenti che li portano su Figma e li riportano indietro. La pagina «Inizia qui» del file spiega a chi disegna dove mettere le mani.

## Che cosa c'è su Figma e chi comanda

| Pagina Figma | Che cosa contiene | Torna nel gioco? |
| --- | --- | --- |
| 1 · Contenuti del gioco | 7 tavole con tutti i testi e i valori (1212 campi): messaggi, dialoghi, quiz e risposte, prezzi, scaletta, sottotitoli, tema | **Sì**, con `npm run figma:pull` |
| 2 · Scene e filmati | Le 17 scene a 1920×1080 e i 10 filmati «Motion · …» con la timeline di Figma | Gli asset sì (`npm run sync:figma`); posizioni e fotogrammi chiave no: si regolano nello Studio |
| 3 · Schermate di gioco | 51 schermate vere del gioco come livelli modificabili, per tappa | No: servono per ridisegnare l'interfaccia, poi si porta nel codice |
| 4 · Prove interattive | Livelli di codice (il gioco dal repo, l'autoradio) | No |
| Variabili «Tema · default», stili «Gioco/…» | Colori, misure e caratteri del tema | Colori e misure **sì**, con `figma:pull` |

Aggiungere o togliere domande, oggetti, scene e battute si fa nello Studio; poi si rigenerano le tavole.

## Comandi

| Comando | Che cosa fa |
| --- | --- |
| `npm run figma:pull` | Figma → gioco. Legge le tavole con `FIGMA_TOKEN` (in `.env.local`, mai nel repo) e riporta nei JSON ciò che è cambiato. `-- --dry` mostra soltanto; `-- --from x.json` usa il risultato di `diff-content.figma.js`. Un file viene scritto solo se rispetta ancora lo schema. Poi `npm run validate`. |
| `npm run figma:push` | Gioco → tavole: scrive `.studio/figma/contenuti-N.svg` (ogni testo ha per nome il puntatore al campo, es. `@quizzes/copy-prova#questions.0.options.1.text`). |
| `npm run figma:motion` | Timeline → `.studio/figma/motion.json` (fotogrammi chiave campionati dal motore). |

Le variabili del tema via `FIGMA_TOKEN` si leggono solo se il piano Figma espone l'API delle variabili; altrimenti si passa dal connettore (`--from`).

## Script da eseguire in Figma (connettore MCP, `use_figma`)

Caricare in Figma passa dal connettore Figma di Claude o Codex: non serve nessun token nel repo.

| File | Quando |
| --- | --- |
| `tokens.figma.js` | Crea o aggiorna variabili e stili di testo dal tema. |
| `layout-content.figma.js` | Dopo aver caricato i `contenuti-N.svg` (upload_assets) nella pagina dei contenuti: li impagina in schede, lega colori e stili, salva le impronte di partenza. |
| `diff-content.figma.js` | Restituisce solo i testi cambiati dall'ultima impaginazione e le variabili del tema: è l'ingresso di `figma:pull -- --from`. |
| `apply-motion.figma.js` | Dopo aver caricato `motion-data.svg` nella pagina delle scene: crea i frame «Motion · …» con timeline e sottotitoli. |
| `arrange-screens.figma.js` | Dà nome e posto alle schermate importate con `html_to_figma`. |

Di contorno: `capture.mjs` (fotografa le schermate del gioco con Playwright, serve `npm run dev` sulla porta 5199), `build.mjs` (le compone in documenti HTML per `html_to_figma`), `check.mjs` (anteprima locale), `data-svg.mjs` (impacchetta un JSON in un SVG, per dare dati grandi a uno script Figma senza incollarli), `lib.ts` (elenco dei campi esposti; le regole stanno in `src/figma/contentMap.ts`).

## Giro completo dei contenuti

1. In Figma si scrive sulle tavole (testo bianco = contenuto; «sì/no» per le caselle; ∅ per vuoto; la scaletta si riordina spostando le righe).
2. `npm run figma:pull -- --dry`, si legge l'elenco, poi senza `--dry`; `npm run validate`.
3. Se nello Studio sono cambiate struttura o testi: `npm run figma:push`, caricare i sette SVG, eseguire `layout-content.figma.js`.

## Limiti noti

- Pricedown e Avenir Next Condensed non sono disponibili al connettore: gli stili «Gioco/…» sono nati con Inter. Su un computer che ha i font basta cambiarli nello stile, una volta.
- La sfocatura del fondale nel prologo non è stata convertita in motion.
- I sottotitoli dei frame «Motion · …» sono copie: quelli che tornano nel gioco sono sulla tavola 7.
