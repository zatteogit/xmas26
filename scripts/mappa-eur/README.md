# Mappa dell'EUR dai dati OpenStreetMap

La mappa su cui si guida (`bg.eur.mappa`) è disegnata da questi script a partire dai dati reali di OpenStreetMap: strade, edifici, laghetto, parchi. Dati © OpenStreetMap contributors, licenza ODbL: l'attribuzione va mostrata (è nei crediti del README).

Servono Python 3, Pillow e numpy. Da questa cartella:

```
curl -o map.osm "https://api.openstreetmap.org/api/0.6/map?bbox=12.4540,41.8215,12.4810,41.8405"
python3 parse.py     # legge map.osm
python3 render.py    # disegna eur-osm.webp (5600×5252, con mezzeria tratteggiata sulle strade principali) e named.json (luoghi con nome e posizione)
python3 route.py     # calcola percorsi e strade del traffico in paths.json, anteprima in paths.png
```

Poi: copiare `eur-osm.webp` in `assets/sorgenti-gioco/inbox/bg.eur.mappa.webp` e lanciare `npm run sync:assets`.
Colori e larghezze stanno in cima a `render.py`. Se si cambiano i colori di strade, acqua o edifici, aggiornare `detect` in `content/cities/eur.json`: il gioco riconosce strade, acqua ed edifici dai colori della mappa.
I luoghi (`landmarks`) e i percorsi si ritoccano nello Studio.

## Geometria vettoriale in gioco

Dopo `parse.py`, eseguire `python3 vector.py ../../assets/sorgenti-gioco/eur-vettoriale.json` dalla cartella dello script. L'esportatore usa lo stesso riquadro geografico e la stessa proiezione della mappa WebP. Nel gioco, **Mappa vettoriale EUR** sotto **Aspetto della guida** attiva il disegno Phaser. Gli edifici usano le altezze o il numero di piani OSM, con un'altezza indicativa dove il dato manca. Gli alberi sono decorativi. Nella modalità vettoriale la maschera di strade, cordoli, acqua, edifici e tronchi deriva dalla stessa geometria OSM. La modalità illustrata continua a usare la maschera ricavata dalla WebP.

La rete di guida usa `oneway`, i sensi delle rotatorie e le corsie per direzione di OpenStreetMap. Dove mancano i numeri delle corsie, applica una stima per tipo di strada. Il traffico e il GPS usano gli stessi archi percorribili e le stesse geometrie della mappa.

Sorgente delle geometrie e attribuzione [© OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright).
