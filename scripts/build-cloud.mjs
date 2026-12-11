// Costruisce la copia online per Cloudflare (vedi wrangler.jsonc): gioco in dist/, Studio in dist/studio/.
// Gli asset stanno una volta sola, alla radice: lo Studio li chiede sotto /studio/ e il Worker li ritrova lì.
import { spawnSync } from 'node:child_process';
import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
// VITE_PUBLIC: niente musiche «Solo in locale». VITE_LIVE: il gioco legge i contenuti salvati dallo Studio.
const env = { ...process.env, VITE_PUBLIC: '1', VITE_LIVE: '1' };
const run = (...args) => { const r = spawnSync('npx', args, { cwd: ROOT, env, stdio: 'inherit' }); if (r.status !== 0) process.exit(r.status ?? 1); };

run('tsc', '--noEmit');
run('vite', 'build');
run('vite', 'build', '--mode', 'demo');

const dist = path.join(ROOT, 'dist'), studio = path.join(ROOT, 'dist-studio');
await mkdir(path.join(dist, 'studio/assets'), { recursive: true });
await cp(path.join(studio, 'studio.html'), path.join(dist, 'studio/index.html'));
await cp(path.join(studio, 'assets'), path.join(dist, 'studio/assets'), { recursive: true });
// File che non vanno online: registrazioni non pubblicabili (README, «Licenze»).
await rm(path.join(dist, 'music/outrun'), { recursive: true, force: true });
const count = async (dir) => { let n = 0; for (const e of await readdir(dir, { withFileTypes: true })) n += e.isDirectory() ? await count(path.join(dir, e.name)) : 1; return n; };
console.log(`Copia online pronta: ${await count(dist)} file in dist/ (gioco) e dist/studio/ (Studio).`);
