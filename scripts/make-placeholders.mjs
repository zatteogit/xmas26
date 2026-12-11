// Segnaposto vettoriali: ogni grafica mancante ha già il suo ID logico definitivo.
// Per sostituirne uno basta un asset con lo stesso ID da Figma o da assets/sorgenti-gioco/inbox.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from './lib/assets.mjs';

export const PLACEHOLDER_DIR = path.join(ROOT, 'assets/sorgenti-gioco/segnaposto');
const label = (t, w, h) => `<text x="${w / 2}" y="${h - 24}" font-family="sans-serif" font-size="${Math.max(14, w / 48)}" fill="#fff" fill-opacity=".55" text-anchor="middle">SEGNAPOSTO · ${t}</text>`;
const svg = (w, h, body, t) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}${t ? label(t, w, h) : ''}</svg>\n`;
const icon = (fill, glyph) => svg(256, 256, `<rect x="16" y="16" width="224" height="224" rx="48" fill="${fill}"/><text x="128" y="170" font-family="sans-serif" font-size="130" text-anchor="middle" fill="#fff">${glyph}</text>`);

const poi = (wall, floor, accent, t) => svg(1920, 1080, `<rect width="1920" height="1080" fill="${wall}"/><rect y="760" width="1920" height="320" fill="${floor}"/><g fill="${accent}" fill-opacity=".85">${[160, 560, 960, 1360].map((x, i) => `<rect x="${x}" y="${120 + (i % 2) * 40}" width="300" height="${420 - (i % 2) * 80}" rx="150"/>`).join('')}</g>`, t);

export const PLACEHOLDERS = {
  'bg.fungo': { role: 'background', svg: svg(1920, 1080, `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7eb3"/><stop offset=".6" stop-color="#ffb37e"/><stop offset="1" stop-color="#3b2a5c"/></linearGradient></defs><rect width="1920" height="1080" fill="url(#g)"/><circle cx="1500" cy="330" r="150" fill="#fff3c4" fill-opacity=".8"/><rect x="900" y="420" width="120" height="520" fill="#2b2140"/><ellipse cx="960" cy="420" rx="330" ry="70" fill="#2b2140"/><rect y="900" width="1920" height="180" fill="#1d1630"/>`, 'bg.fungo') },
  'bg.eur.mappa': { role: 'background', svg: svg(1920, 1080, `<rect width="1920" height="1080" fill="#2f6f5e"/>`, 'bg.eur.mappa') },
  'bg.poi.copy': { role: 'background', svg: svg(1920, 1080, `<rect width="1920" height="1080" fill="#23395b"/><rect y="760" width="1920" height="320" fill="#162338"/><g fill="#f4e9d0" fill-opacity=".9"><rect x="160" y="140" width="420" height="260" rx="12"/><rect x="1340" y="140" width="420" height="260" rx="12"/></g>`, 'bg.poi.copy') },
  'bg.poi.design': { role: 'background', svg: poi('#3a2a5c', '#241a3a', '#ffd23f', 'bg.poi.design') },
  'bg.poi.social': { role: 'background', svg: poi('#1f5d6b', '#123a44', '#ff9ecb', 'bg.poi.social') },
  'bg.poi.analytics': { role: 'background', svg: poi('#5c2a3a', '#3a1a24', '#8fe3c0', 'bg.poi.analytics') },
  'bg.tributo': { role: 'background', svg: svg(1920, 1080, `<defs><radialGradient id="t" cx=".5" cy=".45" r=".7"><stop offset="0" stop-color="#4a2a6b"/><stop offset="1" stop-color="#120a1f"/></radialGradient></defs><rect width="1920" height="1080" fill="url(#t)"/>${Array.from({ length: 60 }, (_, i) => `<circle cx="${(i * 331) % 1920}" cy="${(i * 197) % 1080}" r="${1 + (i % 3)}" fill="#fff" fill-opacity="${0.15 + (i % 5) * 0.08}"/>`).join('')}`) },
  ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`tributo.avatar-${String(i + 1).padStart(2, '0')}`, { role: 'avatar', svg: svg(512, 512, `<circle cx="256" cy="256" r="256" fill="hsl(${i * 36} 60% 45%)"/><circle cx="256" cy="200" r="92" fill="#fff" fill-opacity=".85"/><path d="M76 470a180 150 0 0 1 360 0Z" fill="#fff" fill-opacity=".85"/><text x="256" y="232" font-family="sans-serif" font-size="96" font-weight="700" text-anchor="middle" fill="hsl(${i * 36} 60% 30%)">${i + 1}</text>`) }])),
  'item.righello': { role: 'prop', svg: icon('#f2a33a', '📏') },
  'item.campionario': { role: 'prop', svg: icon('#c13ddc', '🎨') },
  'item.lente': { role: 'prop', svg: icon('#2e9b78', '🔍') },
  'item.grafico': { role: 'prop', svg: icon('#3d5bff', '📈') },
  // Utilitaria tonda azzurro polvere vista dall'alto, muso in su.
  'vehicle.auto': { role: 'prop', svg: svg(100, 150, `<rect x="2" y="44" width="10" height="14" rx="4" fill="#7f9db3"/><rect x="88" y="44" width="10" height="14" rx="4" fill="#7f9db3"/><rect x="9" y="4" width="82" height="142" rx="36" fill="#a9c5d8" stroke="#6f8ea6" stroke-width="4"/><path d="M22 50 Q50 34 78 50 L74 66 Q50 58 26 66Z" fill="#22303c"/><rect x="24" y="68" width="52" height="44" rx="10" fill="#f3ecdc"/><path d="M26 116 Q50 122 74 116 L77 128 Q50 136 23 128Z" fill="#22303c"/><circle cx="26" cy="18" r="7" fill="#fff6d0"/><circle cx="74" cy="18" r="7" fill="#fff6d0"/><rect x="26" y="138" width="12" height="5" rx="2" fill="#d2463c"/><rect x="62" y="138" width="12" height="5" rx="2" fill="#d2463c"/>`) },
  'prop.credito': { role: 'prop', svg: svg(96, 96, `<circle cx="48" cy="48" r="44" fill="#ffd23f" stroke="#b8860b" stroke-width="6"/><text x="48" y="64" font-family="sans-serif" font-size="46" font-weight="700" text-anchor="middle" fill="#7a5600">I</text>`) },
  'prop.petalo': { role: 'prop', svg: svg(64, 64, `<path d="M32 4C52 18 58 40 32 60 6 40 12 18 32 4Z" fill="#ffc2d9"/>`) },
  'item.vocabolario': { role: 'prop', svg: icon('#3d8bff', 'A') },
  'item.caffe': { role: 'prop', svg: icon('#8a5a3c', '☕') },
  'item.penna-rossa': { role: 'prop', svg: icon('#e23d3d', '✎') },
  // Ricambi del garage e casa: icone provvisorie.
  'item.marmitta': { role: 'prop', svg: icon('#5b6472', '💨') },
  'item.gomme': { role: 'prop', svg: icon('#2b2b33', '◎') },
  'item.ammortizzatori': { role: 'prop', svg: icon('#2e7d9b', '🌀') },
  'item.trombe': { role: 'prop', svg: icon('#d9892b', '📯') },
  'item.vernice': { role: 'prop', svg: icon('#ff7eb3', '🖌') },
  'item.portapacchi': { role: 'prop', svg: icon('#8a6a3c', '🧳') },
  'item.carburatore': { role: 'prop', svg: icon('#7a4b2a', '⛽') },
  'item.candele': { role: 'prop', svg: icon('#3d6bd6', '⚡') },
  'item.turbo': { role: 'prop', svg: icon('#12a3a3', '🌪') },
  'item.alettone': { role: 'prop', svg: icon('#c0392b', '🏁') },
  // Cappello di Babbo Natale: bozza vettoriale, si appoggia sulla testa di chi gioca (vedi docs/grafiche-da-generare.md).
  'prop.cappello-natale': { role: 'prop', svg: `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="400" viewBox="0 0 480 400"><path d="M70 300C70 170 150 60 262 44c70-10 128 24 160 92l-58 26c-14-30-38-48-70-46 46 44 76 106 84 184Z" fill="#d81e2c"/><path d="M262 44c70-10 128 24 160 92l-58 26c-14-30-38-48-70-46-12-10-24-18-36-24Z" fill="#b01522"/><path d="M120 250c40-70 100-110 174-134 46 44 76 106 84 184H70c8-18 26-34 50-50Z" fill="#e8323f" opacity=".55"/><circle cx="408" cy="156" r="44" fill="#fff"/><circle cx="396" cy="146" r="14" fill="#f1f3f8"/><rect x="30" y="272" width="400" height="96" rx="48" fill="#fff"/><path d="M60 330c60 22 280 22 340 0v10c-60 26-280 26-340 0Z" fill="#dfe4ee"/></svg>\n` },
  'item.casa': { role: 'prop', svg: icon('#3ddc97', '⌂') },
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
