# Dal gioco a Figma

Strumenti usati per portare su Figma (file XXXmas26) ciò che vive in `content/` e nel gioco.
Gli output intermedi finiscono in `.studio/figma/` (non versionata).

| Script | Cosa fa |
|---|---|
| `capture.mjs` | Apre il gioco (`npx vite --port 5199`) su ogni scena non filmata e ne salva il DOM come HTML autonomo (`shots.json`): CSS e immagini incorporati, canvas Phaser come immagine. Argomento facoltativo: elenco di nodi separati da virgola (`@titolo` = schermata iniziale). |
| `build.mjs` | Compone `shots.json` in documenti HTML (`doc-NN.html`, N schermate ciascuno, ogni schermata è un `.shot` 1920×1080) da inviare a Figma con lo strumento MCP `html_to_figma` (`cssSelector: .shot`): diventano frame con testi e livelli modificabili. |
| `check.mjs` | Riapre un documento generato e ne fotografa alcune schermate, per controllare la fedeltà prima dell'invio. |
| `gen-motion.ts` | Converte le timeline (`content/timelines`) in fotogrammi chiave per Figma Motion campionando `evalStage`, la stessa funzione che disegna le scene nel gioco. Scrive `motion.json`. |

Uso tipico:

```
npx vite --port 5199 &
node scripts/figma/capture.mjs
node scripts/figma/build.mjs shots.json 10 doc
npx tsx scripts/figma/gen-motion.ts
```

L'invio a Figma passa dal connettore MCP di Figma (`html_to_figma`, `use_figma`), non da questi script.
