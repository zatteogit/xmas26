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
