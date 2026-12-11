// Sincronizza gli asset di gioco: segnaposto → mappa Figma → inbox manuale.
// L'ordine conta: chi viene dopo sostituisce chi viene prima a parità di ID.
import { existsSync } from 'node:fs';
import { readFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { FIGMA_MAP, GAME_ASSETS, MANIFEST, ROLES, ROOT, normalize, readJson, sha256, writeJson } from './lib/assets.mjs';
import { writePlaceholders } from './make-placeholders.mjs';

const SRC = path.join(ROOT, 'assets/sorgenti-gioco/figma');     // download da Figma (sync:figma)
const INBOX = path.join(ROOT, 'assets/sorgenti-gioco/inbox'); // file manuali: il nome è l'ID logico

const jobs = new Map();
for (const p of await writePlaceholders()) jobs.set(p.id, p);

// Fondali illustrati generati (scripts/fondali/genera.mjs): meglio del segnaposto, cedono a Figma e all'inbox.
const DRAWN = path.join(ROOT, 'assets/sorgenti-gioco/illustrati');
if (existsSync(DRAWN)) for (const f of await readdir(DRAWN)) {
  if (!f.endsWith('.svg')) continue;
  const id = path.parse(f).name;
  jobs.set(id, { id, src: path.join(DRAWN, f), role: id.startsWith('bg.') ? 'background' : 'prop', status: 'da-sistemare', source: { type: 'generated', origin: 'scripts/fondali/genera.mjs' } });
}

const map = await readJson(FIGMA_MAP, { entries: [] });
for (const e of map.entries) {
  const downloaded = path.join(SRC, `${e.id}.png`);
  const src = existsSync(downloaded) ? downloaded : path.join(ROOT, e.local ?? '');
  if (!existsSync(src)) { console.warn(`  ! ${e.id}: sorgente mancante`); continue; }
  jobs.set(e.id, { id: e.id, src, role: e.role, status: e.status, source: { type: 'figma', fileKey: e.fileKey ?? map.fileKey, nodeId: e.nodeId, origin: path.relative(ROOT, src) } });
}
const previous = await readJson(MANIFEST, { assets: {} });
if (existsSync(INBOX)) for (const f of await readdir(INBOX)) {
  if (f.startsWith('.')) continue;
  const id = path.parse(f).name;
  const fixedCanvas = /^char\.[^.]+\.(box\.|bici$)/.test(id) || id === 'prop.guantoni' || id.startsWith('vehicle.gp-');
  const role = fixedCanvas ? 'sprite' : id.endsWith('.mappa') ? 'map' : id.startsWith('bg.') ? 'background' : id.includes('.pose.') ? 'pose' : id.endsWith('.avatar') ? 'avatar' : 'prop';
  jobs.set(id, { id, src: path.join(INBOX, f), role, status: previous.assets[id]?.status === 'approvato' ? 'approvato' : 'da-sistemare', source: { type: 'local', origin: `assets/sorgenti-gioco/inbox/${f}` } });
}

const assets = {}; let changed = 0;
for (const job of [...jobs.values()].sort((a, b) => a.id.localeCompare(b.id))) {
  // Sorgente identico all'ultima volta e file già pronto: non si rielabora (un import dura un attimo).
  const hash = `${job.role ?? 'prop'}@${(ROLES[job.role] ?? ROLES.prop).maxHeight}:${sha256(await readFile(job.src))}`; const old = previous.assets[job.id];
  const entry = old?.source?.hash === hash && existsSync(path.join(GAME_ASSETS, old.path))
    ? { ...old, status: job.status, source: { ...job.source, hash } }
    : await normalize({ ...job, source: { ...job.source, hash } });
  if (previous.assets[job.id]?.sha256 !== entry.sha256) changed++;
  assets[job.id] = entry;
}
await writeJson(MANIFEST, { schemaVersion: 1, assets });
// I file caricati dallo Studio online stanno in assets/game/caricati/ finché non passano di qui: una volta normalizzati, la copia provvisoria si toglie.
const UPLOADED = path.join(GAME_ASSETS, 'caricati');
if (existsSync(UPLOADED)) for (const f of await readdir(UPLOADED)) if (assets[path.parse(f).name]?.path !== `caricati/${f}`) await rm(path.join(UPLOADED, f), { force: true });
console.log(`Manifest: ${Object.keys(assets).length} asset, ${changed} nuovi o cambiati`);
