// Gioco → .studio/figma/: i dati per la pagina «6 · Libreria (component e variant)» e per ciò che la usa.
//   library.json       un component set per personaggio (proprietà «Posa»), più «Fondale» e «Oggetto di scena»
//   library-files.json  asset → file da caricare dentro ogni variante (upload_assets con nodeIds)
//   scene-assets.json   per ogni scena, quale asset mostra ogni elemento (per trasformarli in istanze)
//   poses.json          i campi posa dei contenuti: [puntatore, personaggio, posa] (per le righe «posa» sulle tavole)
import { mkdirSync, writeFileSync } from 'node:fs';
import { POSE_PROP, poseFields, setName } from '../../src/figma/poses';
import { OUT, loadBag, read } from './lib';

const bag = loadBag(), manifest = read('content/assets.manifest.json').assets as Record<string, { path: string; width: number; height: number }>;
// Dentro un set tutte le varianti hanno lo stesso riquadro (l'immagine ci sta dentro adattata): così in Figma cambiare
// variante non sposta e non deforma nulla. Le proporzioni vere dell'immagine il plugin le legge dall'immagine stessa.
const widest = (ids: string[], h: number) => Math.max(...ids.map((id) => Math.round((manifest[id].width * h) / manifest[id].height)));
const sets: unknown[] = [], files: Record<string, string> = {}, inPose = new Set<string>();
for (const c of Object.values(bag.characters).sort((a, b) => a.id.localeCompare(b.id))) {
  const names = Object.keys(c.poses);
  const w = widest(names.map((p) => c.poses[p]), 720);
  sets.push([setName(c.name), POSE_PROP, c.id, names.map((p) => [p, c.poses[p], w, 720])]);
  for (const p of names) inPose.add(c.poses[p]);
}
// Fondali e oggetti: tutti quelli del manifest (così in Figma si può scegliere anche fra quelli non ancora usati) più ciò che sta nelle scene.
const scenes: Record<string, Record<string, string>> = {}, other = new Set<string>(Object.keys(manifest).filter((id) => /^(bg|prop)\./.test(id) && (manifest[id] as { kind?: string }).kind !== 'audio'));
for (const l of Object.values(bag.layouts)) {
  scenes[l.title] = {};
  for (const e of l.elements) if (e.kind === 'image' && e.assetId) { scenes[l.title][e.name] = e.assetId; if (!inPose.has(e.assetId)) other.add(e.assetId); }
}
const label = (id: string) => id.split('.').slice(1).join(' · ');
const bg = [...other].filter((id) => id.startsWith('bg.')).sort(), props = [...other].filter((id) => !id.startsWith('bg.')).sort();
sets.push(['Fondale', 'Luogo', 'bg', bg.map((id) => [label(id), id, 960, 540])]);
sets.push(['Oggetto di scena', 'Oggetto', 'prop', props.map((id) => [id.split('.').join(' · '), id, 360, 360])]);
for (const s of sets as [string, string, string, [string, string][]][]) for (const [, id] of s[3]) files[id] = 'assets/game/' + manifest[id].path;

mkdirSync(OUT, { recursive: true });
const out = { 'library.json': sets, 'library-files.json': files, 'scene-assets.json': scenes, 'poses.json': poseFields(bag).map((f) => [f.pointer, f.character, f.pose]) };
for (const [name, data] of Object.entries(out)) writeFileSync(OUT + name, JSON.stringify(data));
console.log(`${sets.length} set, ${Object.keys(files).length} varianti, ${Object.keys(scenes).length} scene, ${out['poses.json'].length} campi posa`);
