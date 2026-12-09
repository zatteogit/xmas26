// Segnaposto vettoriali: ogni grafica mancante ha già il suo ID logico definitivo.
// Per sostituirne uno basta un asset con lo stesso ID da Figma o da assets/sorgenti-gioco/inbox.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from './lib/assets.mjs';

export const PLACEHOLDER_DIR = path.join(ROOT, 'assets/sorgenti-gioco/segnaposto');
const label = (t, w, h) => `<text x="${w / 2}" y="${h - 24}" font-family="sans-serif" font-size="${Math.max(14, w / 48)}" fill="#fff" fill-opacity=".55" text-anchor="middle">SEGNAPOSTO · ${t}</text>`;
const svg = (w, h, body, t) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}${t ? label(t, w, h) : ''}</svg>\n`;
const icon = (fill, glyph) => svg(256, 256, `<rect x="16" y="16" width="224" height="224" rx="48" fill="${fill}"/><text x="128" y="170" font-family="sans-serif" font-size="130" text-anchor="middle" fill="#fff">${glyph}</text>`);

export const PLACEHOLDERS = {
  'bg.fungo': { role: 'background', svg: svg(1920, 1080, `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7eb3"/><stop offset=".6" stop-color="#ffb37e"/><stop offset="1" stop-color="#3b2a5c"/></linearGradient></defs><rect width="1920" height="1080" fill="url(#g)"/><circle cx="1500" cy="330" r="150" fill="#fff3c4" fill-opacity=".8"/><rect x="900" y="420" width="120" height="520" fill="#2b2140"/><ellipse cx="960" cy="420" rx="330" ry="70" fill="#2b2140"/><rect y="900" width="1920" height="180" fill="#1d1630"/>`, 'bg.fungo') },
  'bg.eur.mappa': { role: 'background', svg: svg(1920, 1080, `<rect width="1920" height="1080" fill="#2f6f5e"/><g fill="#3f8a75">${Array.from({ length: 40 }, (_, i) => `<rect x="${(i * 197) % 1860}" y="${(i * 311) % 1020}" width="${90 + (i * 37) % 120}" height="${70 + (i * 53) % 110}" rx="10"/>`).join('')}</g><rect x="1500" y="640" width="300" height="300" rx="20" fill="#f4e9d0"/>`, 'bg.eur.mappa') },
  'bg.poi.copy': { role: 'background', svg: svg(1920, 1080, `<rect width="1920" height="1080" fill="#23395b"/><rect y="760" width="1920" height="320" fill="#162338"/><g fill="#f4e9d0" fill-opacity=".9"><rect x="160" y="140" width="420" height="260" rx="12"/><rect x="1340" y="140" width="420" height="260" rx="12"/></g>`, 'bg.poi.copy') },
  'vehicle.auto': { role: 'prop', svg: svg(96, 160, `<rect x="8" y="4" width="80" height="152" rx="26" fill="#ff3d81"/><rect x="18" y="34" width="60" height="34" rx="8" fill="#1d1630"/><rect x="18" y="104" width="60" height="26" rx="8" fill="#1d1630"/>`) },
  'prop.credito': { role: 'prop', svg: svg(96, 96, `<circle cx="48" cy="48" r="44" fill="#ffd23f" stroke="#b8860b" stroke-width="6"/><text x="48" y="64" font-family="sans-serif" font-size="46" font-weight="700" text-anchor="middle" fill="#7a5600">I</text>`) },
  'prop.petalo': { role: 'prop', svg: svg(64, 64, `<path d="M32 4C52 18 58 40 32 60 6 40 12 18 32 4Z" fill="#ffc2d9"/>`) },
  'item.vocabolario': { role: 'prop', svg: icon('#3d8bff', 'A') },
  'item.caffe': { role: 'prop', svg: icon('#8a5a3c', '☕') },
  'item.penna-rossa': { role: 'prop', svg: icon('#e23d3d', '✎') },
  'reward.badge': { role: 'prop', svg: svg(400, 400, `<path d="M200 20 248 130 368 142 278 222 304 340 200 280 96 340 122 222 32 142 152 130Z" fill="#ffd23f" stroke="#b8860b" stroke-width="10"/>`) },
};

export async function writePlaceholders() {
  await mkdir(PLACEHOLDER_DIR, { recursive: true });
  const out = [];
  for (const [id, p] of Object.entries(PLACEHOLDERS)) {
    const file = path.join(PLACEHOLDER_DIR, `${id}.svg`); await writeFile(file, p.svg);
    out.push({ id, src: file, role: p.role, status: 'placeholder', source: { type: 'generated', origin: 'scripts/make-placeholders.mjs' } });
  }
  return out;
}
