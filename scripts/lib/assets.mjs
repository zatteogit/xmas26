// Normalizzazione asset: sorgente (PNG/SVG/audio) → assets/game + voce di manifest.
// Gli originali non vengono mai modificati.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

export const ROOT = path.resolve(import.meta.dirname, '../..');
export const GAME_ASSETS = path.join(ROOT, 'assets/game');
export const MANIFEST = path.join(ROOT, 'content/assets.manifest.json');
export const FIGMA_MAP = path.join(ROOT, 'content/figma-map.json');

/** Regole per ruolo: altezza massima a runtime, ritaglio dell'alfa, anchor. */
export const ROLES = {
  pose: { maxHeight: 1440, trim: true, anchor: { x: 0.5, y: 1 } }, // anchor ai piedi
  frame: { maxHeight: 1080, trim: false, anchor: { x: 0.5, y: 1 } }, // figure animate (pugilato, bici): stessa tela per tutti i fotogrammi, quindi niente ritaglio
  avatar: { maxHeight: 512, trim: false, anchor: { x: 0.5, y: 0.5 } },
  background: { maxHeight: 1080, trim: false, anchor: { x: 0.5, y: 0.5 } },
  map: { maxHeight: 5400, trim: false, anchor: { x: 0.5, y: 0.5 } }, // mappe della guida: si vedono ingrandite
  sprite: { maxHeight: 1440, trim: false, anchor: { x: 0.5, y: 1 } },
  prop: { maxHeight: 512, trim: true, anchor: { x: 0.5, y: 0.5 } },
};

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
export const readJson = async (file, fallback) => { try { return JSON.parse(await readFile(file, 'utf8')); } catch { return fallback; } };
export const writeJson = (file, data) => writeFile(file, JSON.stringify(data, null, 2) + '\n');

export async function normalize({ id, src, role = 'prop', status, source }) {
  const rule = ROLES[role] ?? ROLES.prop;
  const ext = path.extname(src).toLowerCase();
  const rel = id.replaceAll('.', '/');
  if (['.mp3', '.ogg', '.wav', '.m4a'].includes(ext)) {
    const out = `${rel}${ext}`; await mkdir(path.dirname(path.join(GAME_ASSETS, out)), { recursive: true });
    await copyFile(src, path.join(GAME_ASSETS, out));
    return { id, path: out, kind: 'audio', width: 0, height: 0, anchor: { x: 0.5, y: 0.5 }, status, source, sha256: sha256(await readFile(src)) };
  }
  if (ext === '.svg') { // i vettoriali restano vettoriali
    const out = `${rel}.svg`; await mkdir(path.dirname(path.join(GAME_ASSETS, out)), { recursive: true });
    await copyFile(src, path.join(GAME_ASSETS, out));
    const meta = await sharp(src).metadata();
    return { id, path: out, kind: 'image', width: meta.width, height: meta.height, anchor: rule.anchor, status, source, sha256: sha256(await readFile(src)) };
  }
  let img = sharp(src);
  if (!(await img.metadata()).hasAlpha && role !== 'background') console.warn(`  ! ${id}: PNG senza canale alfa`);
  if (rule.trim) img = sharp(await img.trim({ threshold: 1 }).toBuffer());
  const buf = await img.resize({ height: rule.maxHeight, withoutEnlargement: true }).webp({ quality: 90, alphaQuality: 95 }).toBuffer();
  const meta = await sharp(buf).metadata();
  const out = `${rel}.webp`; await mkdir(path.dirname(path.join(GAME_ASSETS, out)), { recursive: true });
  await writeFile(path.join(GAME_ASSETS, out), buf);
  return { id, path: out, kind: 'image', width: meta.width, height: meta.height, anchor: rule.anchor, status, source, sha256: sha256(buf) };
}
