// Genera content/figma-map.json dall'istantanea Figma (assets/figma-attuale/livelli.csv).
// Si esegue una volta e poi si corregge a mano: è la mappa nodo Figma → ID logico.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { FIGMA_MAP, ROOT, writeJson } from './lib/assets.mjs';

const FILE_KEY = 'pyP9uaGT9tfmgsfX7I6dj0';
const STATUS = { OK: 'approvato' };
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const NAMED = { 'Posa rilassata': 'rilassata', 'Braccia incrociate': 'braccia-incrociate', Saluto: 'saluto' };

const rows = (await readFile(path.join(ROOT, 'assets/figma-attuale/livelli.csv'), 'utf8')).trim().split('\n').slice(1).map((l) => l.split(','));
const entries = []; const count = {};
for (const [person, esito, tipo, layer, nodeId, png] of rows) {
  if (tipo !== 'avatar' && tipo !== 'pose') continue; // le toppe «dettagli» sono già composte nelle pose
  const who = slug(person);
  const status = STATUS[esito] ?? 'da-sistemare';
  if (tipo === 'avatar') { entries.push({ id: `char.${who}.avatar`, role: 'avatar', nodeId, local: png, status, character: who, name: person }); continue; }
  count[who] = (count[who] ?? 0) + 1;
  const pose = NAMED[layer] ?? `posa-${count[who]}`;
  entries.push({ id: `char.${who}.pose.${pose}`, role: 'pose', nodeId, local: png, status, character: who, name: person, pose });
}
await writeJson(FIGMA_MAP, { fileKey: FILE_KEY, note: 'Mappa nodo Figma → ID logico. «local» è l’export di riserva usato se manca il download da Figma.', entries });
console.log(`figma-map.json: ${entries.length} voci`);

// Schede personaggio: create solo se mancano, per non sovrascrivere modifiche fatte nello Studio.
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
const dir = path.join(ROOT, 'content/characters'); await mkdir(dir, { recursive: true });
const people = {};
for (const e of entries) {
  const c = (people[e.character] ??= { id: e.character, name: e.name, role: '', avatar: '', poses: {}, defaultPose: '' });
  if (e.role === 'avatar') c.avatar = e.id; else { c.poses[e.pose] = e.id; c.defaultPose ||= e.pose; }
}
for (const c of Object.values(people)) { const f = path.join(dir, `${c.id}.json`); if (!existsSync(f)) await writeJson(f, c); }
