// Registra il video di riserva: una run intera in Autoplay a velocità reale (circa 10 minuti). Senza audio.
import { spawn } from 'node:child_process';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const root = resolve(import.meta.dirname, '..');
const out = join(root, 'video'); const tmp = join(out, '.tmp');
const speed = Number(process.argv.find((a) => a.startsWith('--speed='))?.split('=')[1] ?? 1);
mkdirSync(tmp, { recursive: true });

const srv = spawn('node', ['scripts/presenta.mjs', '--no-open', '--port=4199'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((ok, ko) => { srv.stdout.on('data', (d) => String(d).includes('pronto') && ok()); srv.on('exit', () => ko(new Error('server non partito'))); });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: tmp, size: { width: 1920, height: 1080 } } });
const page = await ctx.newPage();
const problems = []; page.on('console', (m) => m.type() === 'error' && problems.push(m.text())); page.on('pageerror', (e) => problems.push(String(e)));
const t0 = Date.now();
await page.goto(`http://127.0.0.1:4199/?mode=autoplay&speed=${speed}`);
let last = '';
for (;;) {
  const s = await page.evaluate(() => { const s = window.__runner.state; const n = window.__runner.project.nodes[s.game.currentNode]; return { node: s.game.currentNode, sec: s.game.elapsedSec, ended: s.ended, last: n?.type === 'end' ? n.targetDurationSec ?? 0 : -1 }; });
  if (s.node !== last) { console.log(`${String(Math.round(s.sec)).padStart(4)} s  ${s.node}`); last = s.node; }
  if (s.last >= 0 && !s.ended) { // il finale è una schermata terminale: resta in video per la sua durata, poi si chiude
    await page.waitForTimeout((s.last * 1000) / speed); s.sec += s.last; s.ended = true;
  }
  if (s.ended) { console.log(`Fine: ${Math.round(s.sec)} s di gioco, ${Math.round((Date.now() - t0) / 1000)} s reali.`); break; }
  if (Date.now() - t0 > (900_000 / speed) + 60_000) { console.error('Tempo scaduto: il gioco non è arrivato alla fine.'); process.exitCode = 1; break; }
  await page.waitForTimeout(500);
}
await page.waitForTimeout(1500);
const video = page.video(); await ctx.close(); await browser.close(); srv.kill();
const file = join(out, 'xmas26-riserva.webm'); renameSync(await video.path(), file); rmSync(tmp, { recursive: true, force: true });
if (problems.length) { console.error('Errori di console:', problems); process.exitCode = 1; }
console.log(`Video: ${file}`);
