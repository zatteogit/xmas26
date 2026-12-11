/**
 * API locale dello Studio (solo `vite dev`, mai in produzione).
 * Legge e scrive esclusivamente dentro content/. Scrittura atomica con backup.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Plugin } from 'vite';

const ROOT = path.resolve(import.meta.dirname, '..');
const CONTENT = path.join(ROOT, 'content');
const BACKUPS = path.join(ROOT, '.studio/backups');
const SAFE = /^(?:[a-z]+\/)?[a-z0-9][a-z0-9._-]*\.json$/;

const ASSETS = path.join(ROOT, 'assets');
const INBOX = path.join(ASSETS, 'sorgenti-gioco/inbox');
const ASSET_ID = /^[a-z0-9]+(?:\.[a-z0-9-]+)+$/;
const TYPES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4' };
/** Stessa regola di sync-assets: il ruolo si legge dall'ID. */
const roleOf = (id: string) => (id.endsWith('.mappa') ? 'map' : id.startsWith('bg.') ? 'background' : id.includes('.pose.') ? 'pose' : id.endsWith('.avatar') ? 'avatar' : 'prop');
/** Percorso dentro assets/ (mai fuori, mai negli asset già normalizzati). */
const inAssets = (rel: string) => { const file = path.resolve(ASSETS, rel); return file.startsWith(ASSETS + path.sep) && !file.startsWith(path.join(ASSETS, 'game') + path.sep) && existsSync(file) ? file : null; };
/** Galleria: tutte le immagini e gli audio del repository che non sono ancora asset del gioco. */
async function gallery(dir = ASSETS, out: { path: string; size: number }[] = []) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (p !== path.join(ASSETS, 'game') && p !== path.join(ASSETS, 'sorgenti-gioco')) await gallery(p, out); }
    else if (TYPES[path.extname(e.name).toLowerCase()] && out.length < 3000) out.push({ path: path.relative(ASSETS, p).replaceAll('\\', '/'), size: (await stat(p)).size });
  }
  return out;
}
const run = (script: string, ...args: string[]) => new Promise<{ ok: boolean; log: string }>((resolve) => {
  const child = spawn(process.execPath, [path.join(ROOT, 'scripts', script), ...args], { cwd: ROOT });
  let log = ''; child.stdout.on('data', (d) => (log += d)); child.stderr.on('data', (d) => (log += d));
  child.on('close', (code) => resolve({ ok: code === 0, log }));
});

async function readAll(dir = CONTENT, out: Record<string, unknown> = {}) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await readAll(p, out);
    else if (e.name.endsWith('.json')) out[path.relative(CONTENT, p).replaceAll('\\', '/')] = JSON.parse(await readFile(p, 'utf8'));
  }
  return out;
}
const body = (req: any) => new Promise<any>((resolve, reject) => {
  let raw = ''; req.on('data', (c: Buffer) => (raw += c)); req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch (e) { reject(e); } });
});

export function studioApi(): Plugin {
  return {
    name: 'xmas26-studio-api',
    configureServer(server) {
      server.middlewares.use('/api', async (req, res) => {
        const send = (code: number, data: unknown) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(data)); };
        try {
          if (req.method === 'GET' && req.url === '/content') return send(200, await readAll());
          if (req.method === 'POST' && req.url === '/save') {
            // { write: { "nodes/x.json": "<json>" }, remove: ["nodes/y.json"] }
            const { write = {}, remove = [] } = await body(req) as { write: Record<string, string>; remove: string[] };
            const names = [...Object.keys(write), ...remove];
            for (const n of names) if (!SAFE.test(n) || n === 'assets.manifest.json' || n === 'figma-map.json') return send(400, { error: `Percorso non consentito: ${n}` });
            for (const text of Object.values(write)) JSON.parse(text); // niente file corrotti su disco
            const stamp = new Date().toISOString().replace(/[:.]/g, '-');
            for (const n of names) {
              const file = path.join(CONTENT, n);
              if (existsSync(file)) { const b = path.join(BACKUPS, stamp, n); await mkdir(path.dirname(b), { recursive: true }); await cp(file, b); }
            }
            for (const [n, text] of Object.entries(write)) {
              const file = path.join(CONTENT, n); await mkdir(path.dirname(file), { recursive: true });
              await writeFile(`${file}.tmp`, text); await rename(`${file}.tmp`, file); // atomica
            }
            for (const n of remove) await rm(path.join(CONTENT, n), { force: true });
            return send(200, { saved: Object.keys(write).length, removed: remove.length, backup: names.length ? stamp : null });
          }
          if (req.method === 'POST' && (req.url === '/sync-assets' || req.url === '/sync-figma')) {
            const script = req.url === '/sync-figma' ? 'sync-figma.mjs' : 'sync-assets.mjs';
            const child = spawn(process.execPath, [path.join(ROOT, 'scripts', script)], { cwd: ROOT });
            let log = ''; child.stdout.on('data', (d) => (log += d)); child.stderr.on('data', (d) => (log += d));
            child.on('close', (code) => send(code === 0 ? 200 : 500, { ok: code === 0, log }));
            return;
          }
          if (req.method === 'GET' && req.url === '/gallery') return send(200, { files: await gallery() });
          if (req.method === 'GET' && req.url?.startsWith('/gallery-file?')) {
            const file = inAssets(new URLSearchParams(req.url.split('?')[1]).get('path') ?? ''); if (!file) return send(400, { error: 'Percorso non consentito' });
            res.setHeader('content-type', TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream'); res.setHeader('cache-control', 'max-age=600'); return void res.end(await readFile(file));
          }
          if (req.method === 'POST' && req.url === '/import') {
            // { id, from: 'file' | 'url' | 'gallery' | 'figma', name?, data? (base64), url?, path? }
            const q = await body(req) as { id: string; from: string; name?: string; data?: string; url?: string; path?: string };
            if (!ASSET_ID.test(q.id ?? '')) return send(400, { error: 'ID non valido: minuscole, numeri e punti, per esempio bg.piazza o char.luigi.pose.saluto' });
            if (q.from === 'figma') {
              const m = /figma\.com\/(?:design|file)\/([A-Za-z0-9]+)\/.*[?&]node-id=([0-9]+[-:][0-9]+)/.exec(q.url ?? ''); if (!m) return send(400, { error: 'Link Figma non riconosciuto: copia il link al frame o al livello (deve contenere node-id).' });
              const mapFile = path.join(CONTENT, 'figma-map.json'); const map = JSON.parse(await readFile(mapFile, 'utf8'));
              const entry = { id: q.id, role: roleOf(q.id), nodeId: m[2].replace('-', ':'), status: 'da-sistemare', name: q.id, ...(m[1] !== map.fileKey ? { fileKey: m[1] } : {}) };
              map.entries = [...map.entries.filter((e: { id: string }) => e.id !== q.id), entry];
              await writeFile(mapFile, JSON.stringify(map, null, 2) + '\n');
              return send(200, await run('sync-figma.mjs', q.id));
            }
            let buf: Buffer, ext: string;
            if (q.from === 'file') { buf = Buffer.from(q.data ?? '', 'base64'); ext = path.extname(q.name ?? '').toLowerCase(); }
            else if (q.from === 'gallery') { const file = inAssets(q.path ?? ''); if (!file) return send(400, { error: 'Percorso non consentito' }); buf = await readFile(file); ext = path.extname(file).toLowerCase(); }
            else if (q.from === 'url') {
              const u = new URL(q.url ?? ''); if (u.protocol !== 'https:' && u.protocol !== 'http:') return send(400, { error: 'Serve un indirizzo http o https' });
              const r = await fetch(u); if (!r.ok) return send(400, { error: `L'indirizzo ha risposto ${r.status}` });
              buf = Buffer.from(await r.arrayBuffer()); const type = (r.headers.get('content-type') ?? '').split(';')[0];
              ext = Object.entries(TYPES).find(([, t]) => t === type)?.[0] ?? path.extname(u.pathname).toLowerCase();
            } else return send(400, { error: 'Origine sconosciuta' });
            if (!TYPES[ext]) return send(400, { error: `Formato non gestito (${ext || 'sconosciuto'}): servono PNG, JPG, WebP, SVG o audio` });
            if (!buf.length || buf.length > 30e6) return send(400, { error: 'File vuoto o oltre 30 MB' });
            await mkdir(INBOX, { recursive: true });
            for (const f of await readdir(INBOX)) if (path.parse(f).name === q.id) await rm(path.join(INBOX, f)); // un solo sorgente per ID
            const placed = path.join(INBOX, `${q.id}${ext}`); await writeFile(placed, buf);
            const done = await run('sync-assets.mjs');
            // Un file che non si riesce a leggere non resta in giro a bloccare le sincronizzazioni successive.
            if (!done.ok) { await rm(placed, { force: true }); return send(400, { error: 'Il file non è un\'immagine o un audio leggibile: non è stato importato.' }); }
            return send(200, done);
          }
          send(404, { error: 'Non trovato' });
        } catch (e) { send(500, { error: String(e) }); }
      });
    },
  };
}
