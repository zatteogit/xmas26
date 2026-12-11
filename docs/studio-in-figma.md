# Studio in Figma

Lo Studio gira nello stesso file Figma di Grafiche e Cast. Il [Code Layer Studio interattivo](https://www.figma.com/design/pyP9uaGT9tfmgsfX7I6dj0?node-id=630-3&autoplay-code-preview=630-3) usa il ramo [`codex/studio-figma`](https://github.com/zatteogit/xmas26/tree/codex/studio-figma). La configurazione è in `.figma/make/`.

La scaletta e la ricerca portano a scene, prove, risorse e contenuti. La vista Grafo mostra le diramazioni. Dal canvas si modificano i layout, dall'ispettore i parametri e i testi, dalla timeline i clip. «Gioca da qui» avvia il gioco dalla scena selezionata. Su una scena di guida, «Prova di guida» apre camera, traffico e collisioni.

## Portare una modifica nel gioco

1. Nel Code Layer apri la scena o il documento, modifica e prova il risultato.
2. Quando è disponibile la versione del ramo con il trasferimento, «Esporta» scarica `xmas26-modifiche.json` con i documenti cambiati e le loro versioni di partenza.
3. Nello Studio collegato a GitHub, apri «Altre opzioni → Importa modifiche». Se un documento è già cambiato, il pacchetto viene respinto e Studio mostra i file interessati. Se l'importazione passa, esamina la bozza, provala e salvala con il normale flusso di revisione. Puoi usare «Annulla» per ripristinare lo stato prima dell'importazione.
4. Per nuovi file grafici o audio usa la sorgente Figma e il flusso asset del progetto. Il pacchetto JSON trasporta contenuti, layout, timeline e impostazioni. Gli allegati binari si importano con il flusso «Asset».

Per verificare la configurazione locale senza aprire Figma, con le dipendenze già installate usa `PORT=5197 FIGMA_DEV_SERVER_HOST=127.0.0.1 .figma/make/dev` e apri `http://127.0.0.1:5197/?scene=autoradio`.
