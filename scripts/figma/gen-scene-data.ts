// Layout del gioco → .studio/figma/scene-data.json: per ogni scena, i valori degli elementi al momento dello scatto.
// Poi: node scripts/figma/data-svg.mjs .studio/figma/scene-data.json .studio/figma/scene-data.svg, caricare l'SVG nella
// pagina «2 · Scene e filmati» ed eseguire snapshot-scenes.figma.js: da lì in poi il plugin sa che cosa è stato spostato.
import { mkdirSync, writeFileSync } from 'node:fs';
import { Layout } from '../../schemas';
import { OUT, loadBag } from './lib';

const out: Record<string, unknown> = {};
for (const raw of Object.values(loadBag().layouts)) {
  const l = Layout.parse(raw);
  out[l.title] = { id: l.id, els: Object.fromEntries(l.elements.map((e) => [e.name, { id: e.id, a: [e.anchorX, e.anchorY], el: [e.x, e.y, e.width, e.height, e.rotation, e.opacity], text: e.kind === 'text' ? e.text ?? '' : undefined, asset: e.kind === 'image' ? e.assetId : undefined }])) };
}
mkdirSync(OUT, { recursive: true });
writeFileSync(OUT + 'scene-data.json', JSON.stringify(out));
console.log(OUT + 'scene-data.json', Object.keys(out).length, 'scene');
