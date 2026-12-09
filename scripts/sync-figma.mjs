// Adapter REST: scarica da Figma i nodi elencati in content/figma-map.json, poi normalizza.
// Richiede FIGMA_TOKEN (token personale, sola lettura) in .env.local o nell'ambiente.
// Mai usato a runtime: il gioco legge solo i file in assets/game.
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { FIGMA_MAP, GAME_ASSETS, ROOT, readJson } from './lib/assets.mjs';

let token = process.env.FIGMA_TOKEN;
if (!token) try { token = (await readFile(path.join(ROOT, '.env.local'), 'utf8')).match(/^FIGMA_TOKEN=(.+)$/m)?.[1]?.trim(); } catch { /* nessun file */ }
if (!token) { console.error('FIGMA_TOKEN mancante. Aggiungilo a .env.local oppure usa assets/sorgenti-gioco/inbox e `npm run sync:assets`.'); process.exit(1); }

const map = await readJson(FIGMA_MAP, { entries: [] });
const only = process.argv[2]; // filtro facoltativo per prefisso di ID
const entries = map.entries.filter((e) => e.nodeId && (!only || e.id.startsWith(only)));
const SRC = path.join(ROOT, 'assets/sorgenti-gioco/figma'); await mkdir(SRC, { recursive: true });

// Un asset può venire da un altro file Figma (fileKey sulla voce): si scarica file per file.
const keys = [...new Set(entries.map((e) => e.fileKey ?? map.fileKey))];
for (const fileKey of keys) for (let all = entries.filter((e) => (e.fileKey ?? map.fileKey) === fileKey), i = 0; i < all.length; i += 20) {
  const batch = all.slice(i, i + 20);
  const url = `https://api.figma.com/v1/images/${fileKey}?ids=${encodeURIComponent(batch.map((e) => e.nodeId).join(','))}&format=png&scale=1`;
  const res = await fetch(url, { headers: { 'X-Figma-Token': token } });
  if (!res.ok) { console.error(`Figma ha risposto ${res.status}: ${await res.text()}`); process.exit(1); }
  const { images } = await res.json();
  for (const e of batch) {
    const link = images[e.nodeId]; if (!link) { console.warn(`  ! ${e.id}: nodo ${e.nodeId} non esportabile`); continue; }
    await writeFile(path.join(SRC, `${e.id}.png`), Buffer.from(await (await fetch(link)).arrayBuffer()));
    console.log(`  ↓ ${e.id}`);
  }
}
spawnSync(process.execPath, [path.join(ROOT, 'scripts/sync-assets.mjs')], { stdio: 'inherit' });
