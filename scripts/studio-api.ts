/**
 * API locale dello Studio (solo `vite dev`, mai in produzione).
 * Legge e scrive esclusivamente dentro content/. Scrittura atomica con backup.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Plugin } from 'vite';

const ROOT = path.resolve(import.meta.dirname, '..');
const CONTENT = path.join(ROOT, 'content');
const BACKUPS = path.join(ROOT, '.studio/backups');
const SAFE = /^(?:[a-z]+\/)?[a-z0-9][a-z0-9._-]*\.json$/;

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
          send(404, { error: 'Non trovato' });
        } catch (e) { send(500, { error: String(e) }); }
      });
    },
  };
}
