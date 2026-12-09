# Decisioni di architettura

Una riga per decisione: cosa, perché, cosa costa. Si aggiunge in fondo.

| # | Decisione | Perché | Costo accettato |
|---|---|---|---|
| 1 | **Il palco (layout + timeline) è DOM/CSS, non Phaser.** Phaser disegna solo la guida. | Lo stesso componente serve gioco e Studio; selezione, maniglie e testo sono banali nel DOM; lo scrub è una funzione pura `(layout, timeline, t)`. | Niente shader o particelle GPU nelle cutscene. Se serviranno, si aggiunge un elemento `kind: "phaser"`. |
| 2 | **Sequenza lineare + diramazioni opzionali.** `game.json.sequence` dà l'ordine; `outcomes` su una scena devia. | Riordinare due scene è spostare una riga. Il grafo completo resta esprimibile. | Lo story graph visuale non c'è ancora: le diramazioni si editano nel form della scena. |
| 3 | **Asset per ID logico** (`char.luigi.pose.posa-1`), risolti dal manifest. | Sostituire un file non tocca i contenuti. Figma, inbox e segnaposto producono lo stesso formato. | Un passo di sync prima di vedere un asset nuovo. |
| 4 | **Mappa Figma (`figma-map.json`) invece di rinominare i layer del cast.** | Il cast approvato non si tocca e i nomi dei layer non sono uniformi. | La mappa va aggiornata a mano quando si aggiunge una riga. Per le grafiche nuove varrà la convenzione nome layer = ID. |
| 5 | **Form generati dagli schemi Zod** via JSON Schema, con metadati `title`, `widget`, `ref`. | Un campo nuovo è editabile senza scrivere interfaccia. | I form sono uniformi, non «su misura». |
| 6 | **Effetti come transazioni con ID legato alla visita** (`scena#visita:azione`). | Idempotenza: doppio clic o doppio evento non raddoppiano premi e acquisti. Ricominciare una scena riparte dal checkpoint. | Lo stato porta con sé l'elenco delle transazioni applicate. |
| 7 | **Ogni modulo riceve `complete()` valido solo per la propria visita.** | Un timer in ritardo non può concludere la scena successiva (bug trovato e corretto durante la slice). | — |
| 8 | **Timeout solo in Show e Autoplay.** In Play decide chi gioca. | In presentazione nessuna scena può bloccarsi; in gioco libero non si viene cacciati. | — |
| 9 | **Lo Studio vive nel dev server** (middleware Vite), scrive solo in `content/`, con backup in `.studio/backups/`. | Nessun backend, nessun servizio; il JSON resta la sorgente versionata. | Lo Studio richiede Node sul computer di chi edita. |
| 10 | **Sostituendo un asset si conservano posizione, altezza e anchor; la larghezza segue le proporzioni.** | Le pose hanno larghezze molto diverse: conservare il riquadro le deformerebbe. | Diverge dalla lettera della specifica («mantenendo geometria»). |
| 11 | **Scaffold scritto a mano**, non dal template ufficiale Phaser. | Il template porta un bridge React↔Phaser che qui non serve (decisione 1). | Versioni fissate nel lockfile comunque. |
| 12 | **Interfaccia dello Studio con stile proprio**, separato dai token del gioco. | Cambiare il tema non deve rendere illeggibile l'editor. | Due fogli di stile. |
| 13 | **Scala del tempo unica** (`?speed=N`, `src/engine/time.ts`) rispettata da clock, timeline e guida. | Permette di provare i 10 minuti in meno di due nei test. | Solo per prove: in presentazione resta 1. |
| 14 | **La guida usa l'orologio reale**, non il delta di Phaser. | A frame rate basso Phaser appiattisce il delta e la guida durava il triplo, sforando il budget. | — |
| 15 | **Effetti sonori sintetizzati** con WebAudio (`src/ui/sfx.ts`), nessun file. | Feedback immediato senza asset né licenze; restano offline. | Da sostituire o affiancare con audio vero. |
| 16 | **Il tributo è una galleria a tempo, non saltabile**: avanza da sola, si può solo scorrere avanti e indietro. | AGENTS.md: nessun salto automatico del tributo. | Chi presenta può accelerarlo solo sfogliando. |
| 17 | **Figma è la sorgente di grafica, scene e animazioni; il gioco resta un'app offline.** Niente Figma Make per la presentazione. | Il 16 dicembre non si può dipendere da rete e account in sala. | Lo Studio si riduce a ciò che Figma non fa: sequenza, quiz, negozio, tempi. L'import dei layout dai frame è ancora da fare. |
| 18 | **Guida libera in città vista dall'alto**, al posto dell'auto sul binario. Il GPS indica la strada e in Show/Autoplay prende il volante se il tempo stringe. | La guida su spline era piatta. L'arrivo resta garantito e la scena non sfora. | In Play nessun traino: decide chi gioca (decisione 8). |
| 19 | **La città è una collezione a sé** (`content/cities/`), condivisa dai percorsi: strade, luoghi, aree, traffico. Strade ricalcate a occhio sulla mappa dell'EUR del file Figma; palazzi generati attorno. | La mappa illustrata ingrandita alla scala dell'auto sarebbe sfocata: la si usa per minimappa e Studio, il terreno di gioco è disegnato nitido dai dati. | Il ricalco è approssimato, non un rilievo. |
| 20 | **Niente grafica, logo o mappe di Grand Theft Auto** (kit UI della community, poster di Leonida). Del genere si tengono solo le convenzioni: radar, GPS, cartello di missione. | Sono marchi e opere di terzi; il gioco ha la sua identità (EUR, 500 azzurro polvere). | Il logo «VI» presente nel file Figma non entra nel gioco. |
