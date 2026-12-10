// Ritaglia le figure dai fogli outfit di Figma (più bambole per immagine, fondo trasparente).
// Uso: node scripts/outfit/ritaglia.mjs <cartella-con-i-png> <prefisso-id> [cartella-uscita]
// Ogni figura diventa <prefisso>.NN.png nell'inbox degli asset; poi `npm run sync:assets`.
import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const [src, prefix, out = 'assets/sorgenti-gioco/inbox'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
/** Tratti consecutivi «pieni», tollerando buchi fino a `gap` (una borsa staccata resta con la sua bambola). */
const runs = (full, gap, min) => { const r = []; let a = -1, last = -1; full.forEach((on, i) => { if (!on) return; if (a < 0) a = i; else if (i - last > gap) { r.push([a, last + 1]); a = i; } last = i; }); if (a >= 0) r.push([a, last + 1]); return r.filter(([x, y]) => y - x >= min); };
let n = 0;
for (const f of (await readdir(src)).filter((x) => x.endsWith('.png')).sort()) {
  const img = sharp(path.join(src, f)).ensureAlpha(); const { data, info: { width: w, height: h } } = await img.raw().toBuffer({ resolveWithObject: true });
  const on = (x, y) => data[(y * w + x) * 4 + 3] > 40;
  const rows = runs(Array.from({ length: h }, (_, y) => { for (let x = 0; x < w; x++) if (on(x, y)) return true; return false; }), Math.round(h * 0.02), h * 0.2);
  for (const [y0, y1] of rows) {
    // Le bambole in fila quasi si toccano: tra l'una e l'altra la colonna è quasi vuota, non vuota del tutto.
    const count = Array.from({ length: w }, (_, x) => { let c = 0; for (let y = y0; y < y1; y++) if (on(x, y)) c++; return c; });
    // Un tratto troppo largo per una bambola sola si taglia nel punto più sottile, finché serve.
    const split = ([x0, x1]) => { if ((x1 - x0) / (y1 - y0) < 0.48) return [[x0, x1]]; let cut = -1; for (let x = Math.round(x0 + (x1 - x0) * 0.25); x < x0 + (x1 - x0) * 0.75; x++) if (cut < 0 || count[x] < count[cut]) cut = x; return [...split([x0, cut]), ...split([cut, x1])]; };
    const cols = runs(count.map((c) => c > (y1 - y0) * 0.035), 1, w * 0.06).flatMap(split);
    for (const [x0, x1] of cols) {
      let top = y1, bottom = y0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (on(x, y)) { if (y < top) top = y; if (y > bottom) bottom = y; }
      const id = `${prefix}.${String(++n).padStart(2, '0')}`;
      await sharp(path.join(src, f)).extract({ left: x0, top, width: x1 - x0, height: bottom - top + 1 }).png().toFile(path.join(out, `${id}.png`));
      console.log(id, f, `${x1 - x0}×${bottom - top + 1}`);
    }
  }
}
