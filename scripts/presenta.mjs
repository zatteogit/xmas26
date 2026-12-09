// Avvio per la presentazione: compila, serve `dist/` in locale e apre il browser. Nessuna dipendenza, nessuna rete.
import { spawnSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name, fallback) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback;

if (!flag('no-build')) {
  const build = spawnSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
  if (build.status !== 0) {
    if (!existsSync(join(dist, 'index.html'))) { console.error('\nBuild fallita e nessuna build precedente: impossibile partire.'); process.exit(1); }
    console.warn('\nATTENZIONE: build fallita, uso la build precedente in dist/.');
  }
}
if (!existsSync(join(dist, 'index.html'))) { console.error('Manca dist/: esegui senza --no-build.'); process.exit(1); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  let file = join(dist, path);
  if (!file.startsWith(dist)) { res.writeHead(403).end(); return; }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) { res.writeHead(404).end('Non trovato'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
  createReadStream(file).pipe(res);
});

const listen = (port) => new Promise((ok, ko) => server.once('error', ko).listen(port, '127.0.0.1', () => ok(server.address().port)));
const port = await listen(Number(opt('port', 4173))).catch(() => listen(0));
const query = opt('mode', '') ? `?mode=${opt('mode')}` : '';
const url = `http://127.0.0.1:${port}/${query}`;
console.log(`\nXmas26 pronto: ${url}\nF = schermo intero · H = regia · Ctrl+C qui per chiudere.\n`);
if (!flag('no-open')) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  spawn(cmd, process.platform === 'win32' ? ['/c', 'start', '', url] : [url], { stdio: 'ignore', detached: true }).on('error', () => console.log('Apri a mano l\'indirizzo qui sopra.')).unref();
}
