// Trova la testa nelle figure intere: serve ad appoggiare i cappelli al posto giusto.
// Aggiorna `head` negli oggetti «vestito» con una figura (look) e `heads` nelle pose di chi gioca (game.player).
// Uso: npm run teste   (dopo npm run sync:assets). I valori restano modificabili a mano nello Studio.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '../..');
const json = async (f) => JSON.parse(await readFile(path.join(ROOT, f), 'utf8'));
const save = (f, d) => writeFile(path.join(ROOT, f), `${JSON.stringify(d, null, 2)}\n`);
const manifest = (await json('content/assets.manifest.json')).assets;
const r3 = (n) => Math.round(n * 1000) / 1000;

async function head(assetId) {
  const a = manifest[assetId]; if (!a || !a.path.match(/\.(webp|png)$/)) return undefined;
  const { data, info: { width: w, height: h } } = await sharp(path.join(ROOT, 'assets/game', a.path)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const on = (x, y) => data[(y * w + x) * 4 + 3] > 60;
  let top = 0; scan: for (; top < h; top++) for (let x = 0; x < w; x++) if (on(x, top)) break scan;
  let bottom = h - 1; while (bottom > top) { let any = false; for (let x = 0; x < w; x++) if (on(x, bottom)) { any = true; break; } if (any) break; bottom--; }
  const tall = bottom - top;
  // La testa di una figura in piedi è larga circa un undicesimo dell'altezza: la si misura poco sotto la sommità, dove non ci sono spalle né braccia alzate.
  let x0 = w, x1 = 0; for (let yy = top + Math.round(tall * 0.03); yy < top + tall * 0.075; yy++) for (let x = 0; x < w; x++) if (on(x, yy)) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
  const wide = Math.min(x1 - x0, tall * 0.12);
  return { x: r3((x0 + x1) / 2 / w), y: r3(top / h), w: r3(wide / w) };
}

let n = 0;
for (const f of (await readdir(path.join(ROOT, 'content/items'))).filter((x) => x.endsWith('.json'))) {
  const item = await json(`content/items/${f}`); if (!item.look) continue;
  const hd = await head(item.look); if (!hd) continue;
  item.head = hd; await save(`content/items/${f}`, item); n++;
}
const game = await json('content/game.json');
if (game.player) {
  const f = `content/characters/${game.player}.json`, ch = await json(f); ch.heads = {};
  for (const [pose, id] of Object.entries(ch.poses)) { const hd = await head(id); if (hd) { ch.heads[pose] = hd; n++; } }
  await save(f, ch);
}
console.log(`Teste trovate: ${n}`);
