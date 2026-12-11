// Fondali illustrati delle scene (SVG 1920×1080), generati da codice: nessun file esterno, nessuna licenza.
// Uso: node scripts/fondali/genera.mjs && npm run sync:assets
// Per sostituirne uno con un disegno vero basta mettere in inbox/ un file con lo stesso ID: vince quello.
// Le palette stanno in cima: la luce avanza dall'alba (Fungo) al crepuscolo (Palasport).
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OUT = path.resolve(import.meta.dirname, '../../assets/sorgenti-gioco/illustrati');
const W = 1920, H = 1080, HORIZON = 800;

const PALETTE = {
  fungo:     { sky: ['#ff7eb6', '#ffb37a', '#ffe3a8'], sun: '#fff1c9', far: '#c9779a', mid: '#8d4f86', ground: ['#3a2a55', '#241a3a'], stone: '#f6e6d6', shade: '#d9b9b0', dark: '#7c5a86', glass: '#ffd9a0', tree: '#4a2f5e' },
  copy:      { sky: ['#8fd3ff', '#cfeeff', '#fff3d6'], sun: '#fffbe6', far: '#a9cfe6', mid: '#6fa7c4', ground: ['#e9dcc0', '#cdbb98'], stone: '#fffaf0', shade: '#e3d6bd', dark: '#5b4a6b', glass: '#3a3350', tree: '#2f6b45' },
  design:    { sky: ['#3fa9f5', '#8fd0ff', '#e8f6ff'], sun: '#ffffff', far: '#9cc7e8', mid: '#5f93bd', ground: ['#e6e0d2', '#bdb6a4'], stone: '#ffffff', shade: '#d9dfe6', dark: '#3b4a66', glass: '#2c3a55', tree: '#2c6e4a' },
  social:    { sky: ['#ff9a6b', '#ffc98a', '#ffe9b8'], sun: '#fff3d0', far: '#d98a7a', mid: '#a85f78', ground: ['#5a3d63', '#3a2748'], stone: '#ffe9d2', shade: '#e2b79b', dark: '#5a3558', glass: '#ffd27a', tree: '#3d2a52', water: ['#ffb07a', '#3aa0b8'] },
  analytics: { sky: ['#2a1b5e', '#6a3a8f', '#ff7a8a'], sun: '#ffd0a0', far: '#4a2f7a', mid: '#2f1f55', ground: ['#2a1f47', '#17102b'], stone: '#cfc3e6', shade: '#8f7fb8', dark: '#1c1436', glass: '#ffd23f', tree: '#140e28' },
};

// --- mattoncini ---
const rnd = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const sky = (p, sunX, sunY, sunR) => `
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${p.sky.map((c, i) => `<stop offset="${i / (p.sky.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>
  <radialGradient id="glow"><stop offset="0" stop-color="${p.sun}" stop-opacity=".9"/><stop offset="1" stop-color="${p.sun}" stop-opacity="0"/></radialGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  <circle cx="${sunX}" cy="${sunY}" r="${sunR * 3}" fill="url(#glow)"/><circle cx="${sunX}" cy="${sunY}" r="${sunR}" fill="${p.sun}"/>`;
const clouds = (color, list) => list.map(([x, y, s]) => `<g fill="${color}" opacity=".55" transform="translate(${x} ${y}) scale(${s})"><ellipse rx="150" ry="26"/><ellipse cx="-70" cy="-18" rx="70" ry="24"/><ellipse cx="50" cy="-26" rx="90" ry="30"/></g>`).join('');
/** Profilo di città: palazzi razionalisti, tutti tetti piatti. */
function skyline(color, baseY, seed, minH, maxH, opacity = 1) {
  const r = rnd(seed); let x = -40, out = '';
  while (x < W + 40) { const w = 60 + r() * 150, h = minH + r() * (maxH - minH); out += `<rect x="${x.toFixed(0)}" y="${(baseY - h).toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}"/>`; x += w + r() * 30; }
  return `<g fill="${color}" opacity="${opacity}">${out}</g>`;
}
/** Pino a ombrello: l'albero di Roma. */
const pine = (x, y, s, color) => `<g fill="${color}" transform="translate(${x} ${y}) scale(${s})"><path d="M-7 0 L-4 -150 L4 -150 L7 0Z"/><path d="M-4 -120 L-60 -170 L-52 -176 L0 -134Z"/><path d="M4 -115 L55 -165 L48 -172 L0 -130Z"/><ellipse cx="-10" cy="-190" rx="120" ry="34"/><ellipse cx="50" cy="-172" rx="80" ry="24"/><ellipse cx="-70" cy="-170" rx="70" ry="22"/></g>`;
const ground = (p, y = HORIZON) => `
  <defs><linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.ground[0]}"/><stop offset="1" stop-color="${p.ground[1]}"/></linearGradient></defs>
  <rect y="${y}" width="${W}" height="${H - y}" fill="url(#gr)"/>
  <g stroke="${p.ground[1]}" stroke-width="3" opacity=".35">${[-1400, -900, -500, -180, 180, 500, 900, 1400].map((d) => `<line x1="${W / 2 + d * 0.35}" y1="${y}" x2="${W / 2 + d * 1.6}" y2="${H}"/>`).join('')}${[0.12, 0.3, 0.55, 0.85].map((k) => `<line x1="0" y1="${y + (H - y) * k}" x2="${W}" y2="${y + (H - y) * k}"/>`).join('')}</g>`;
const arch = (x, y, w, h, fill) => `<path fill="${fill}" d="M${x} ${y + h} V${y + w / 2} a${w / 2} ${w / 2} 0 0 1 ${w} 0 V${y + h}Z"/>`;
const stairs = (cx, y, w, n, p) => Array.from({ length: n }, (_, i) => `<rect x="${cx - w / 2 - i * 14}" y="${y + i * 12}" width="${w + i * 28}" height="12" fill="${i % 2 ? p.shade : p.stone}"/>`).join('');
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${body}</svg>\n`;

// --- scene ---
/** Terrazza in cima al Fungo all'alba: ringhiera, e sotto tutto l'EUR. */
function fungo() {
  const p = PALETTE.fungo;
  const quadrato = (x, y, s) => { let a = ''; for (let r = 0; r < 6; r++) for (let c = 0; c < 9; c++) a += arch(c * 14 + 4, r * 16 + 6, 8, 12, p.far); return `<g transform="translate(${x} ${y}) scale(${s})"><rect width="130" height="104" fill="${p.mid}"/>${a}</g>`; };
  return svg(`${sky(p, 1430, 520, 120)}${clouds('#fff', [[300, 170, 1.3], [1100, 110, 0.9], [1700, 260, 1.1]])}
    ${skyline(p.far, 700, 7, 40, 150, 0.8)}${quadrato(330, 500, 1.5)}
    <path fill="${p.mid}" d="M0 700 Q480 640 960 690 T1920 670 V820 H0Z"/>${skyline(p.mid, 730, 21, 30, 110)}
    <ellipse cx="1250" cy="745" rx="330" ry="22" fill="${p.sky[1]}" opacity=".7"/>
    ${[90, 560, 700, 1080, 1620, 1790].map((x, i) => pine(x, 800 + (i % 2) * 14, 0.75 + (i % 3) * 0.12, p.tree)).join('')}
    <rect y="800" width="${W}" height="280" fill="${p.ground[0]}"/>
    <g opacity=".5" stroke="${p.dark}" stroke-width="3">${Array.from({ length: 17 }, (_, i) => `<line x1="${960 + (i - 8) * 90}" y1="830" x2="${960 + (i - 8) * 260}" y2="1080"/>`).join('')}<line x1="0" y1="900" x2="${W}" y2="900"/><line x1="0" y1="990" x2="${W}" y2="990"/></g>
    <rect y="800" width="${W}" height="30" fill="${p.ground[1]}"/>
    <g fill="${p.dark}"><rect y="640" width="${W}" height="12" rx="6"/><rect y="716" width="${W}" height="6"/>${Array.from({ length: 13 }, (_, i) => `<rect x="${20 + i * 156}" y="640" width="10" height="170"/>`).join('')}</g>`);
}

/** Palazzo della Civiltà Italiana: il cubo degli archi, sei file per nove. */
function copy() {
  const p = PALETTE.copy; const x0 = 590, y0 = 150, cw = 82, ch = 96, cols = 9, rows = 6;
  let front = '';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) front += arch(x0 + c * cw + 17, y0 + 54 + r * ch + 14, 48, 74, p.glass);
  }
  const w = cols * cw, h = rows * ch + 70;
  return svg(`${sky(p, 330, 240, 70)}${clouds('#fff', [[1500, 150, 1.4], [260, 420, 0.9], [1750, 380, 0.8]])}
    ${skyline(p.far, HORIZON, 11, 60, 190, 0.9)}${skyline(p.mid, HORIZON, 33, 30, 100, 0.55)}
    ${[110, 300, 1560, 1790].map((x, i) => pine(x, HORIZON + 6, 1.25 + (i % 2) * 0.25, p.tree)).join('')}
    ${ground(p)}
    <rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="${p.stone}"/><rect x="${x0}" y="${y0}" width="${w}" height="40" fill="${p.shade}" opacity=".6"/>${front}
    <rect x="${x0 - 50}" y="${y0 + h}" width="${w + 100}" height="26" fill="${p.shade}"/>${stairs(x0 + w / 2, y0 + h + 26, w + 60, 5, p)}
    <ellipse cx="${x0 + w / 2}" cy="${y0 + h + 100}" rx="${w * 0.75}" ry="26" fill="${p.dark}" opacity=".18"/>`);
}

/** Palazzo dei Congressi: colonnato lungo e, dietro, il salone con la volta ribassata. */
function design() {
  const p = PALETTE.design; const base = HORIZON + 20;
  const cols = Array.from({ length: 15 }, (_, i) => `<rect x="${350 + i * 87}" y="${base - 300}" width="20" height="300" fill="${p.stone}"/><rect x="${370 + i * 87}" y="${base - 300}" width="6" height="300" fill="${p.shade}"/>`).join('');
  return svg(`${sky(p, 1560, 190, 64)}${clouds('#fff', [[420, 190, 1.5], [1200, 120, 1], [1780, 420, 0.9]])}
    ${skyline(p.far, HORIZON, 5, 50, 170, 0.9)}${[70, 240, 1690, 1850].map((x, i) => pine(x, HORIZON + 8, 1.2 + (i % 2) * 0.3, p.tree)).join('')}
    ${ground(p)}
    <path fill="${p.shade}" d="M650 ${base - 560} Q960 ${base - 690} 1270 ${base - 560}Z"/>
    <rect x="650" y="${base - 560}" width="620" height="270" fill="${p.stone}"/><rect x="1170" y="${base - 560}" width="100" height="270" fill="${p.shade}"/>
    <g fill="${p.glass}" opacity=".85">${Array.from({ length: 7 }, (_, i) => `<rect x="${690 + i * 70}" y="${base - 520}" width="44" height="200"/>`).join('')}</g>
    <rect x="320" y="${base - 300}" width="1280" height="300" fill="${p.glass}"/>${cols}
    <rect x="300" y="${base - 340}" width="1320" height="44" fill="${p.stone}"/><rect x="300" y="${base - 300}" width="1320" height="8" fill="${p.shade}"/>
    ${stairs(960, base, 1340, 5, p)}`);
}

/** Laghetto: acqua con i riflessi del tramonto, ciliegi della Passeggiata del Giappone, il pedalò. */
function social() {
  const p = PALETTE.social; const shore = 640, quay = 850;
  const cherry = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-8 0 Q-2 -70 -30 -130 L-18 -134 Q6 -80 8 0Z" fill="${p.dark}"/><g fill="#ffb3d1"><circle cx="-40" cy="-170" r="70"/><circle cx="40" cy="-190" r="80"/><circle cx="-90" cy="-120" r="50"/><circle cx="100" cy="-130" r="55"/></g><g fill="#ffd6e7"><circle cx="-20" cy="-200" r="45"/><circle cx="70" cy="-170" r="40"/></g></g>`;
  return svg(`${sky(p, 760, 500, 100)}${clouds('#fff', [[300, 150, 1.3], [1350, 220, 1.1]])}
    ${skyline(p.far, shore, 17, 50, 210, 0.85)}
    <rect x="1340" y="${shore - 330}" width="92" height="330" fill="${p.mid}"/><g fill="${p.glass}" opacity=".6">${Array.from({ length: 12 }, (_, i) => `<rect x="1350" y="${shore - 318 + i * 26}" width="72" height="10"/>`).join('')}</g>
    <path fill="${p.mid}" d="M0 ${shore} Q300 ${shore - 50} 620 ${shore - 12} T1250 ${shore - 30} T1920 ${shore - 8} V${shore + 10} H0Z"/>
    ${[160, 470, 1100, 1640].map((x, i) => pine(x, shore, 0.7 + (i % 2) * 0.2, p.tree)).join('')}
    <defs><linearGradient id="wt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.water[0]}"/><stop offset="1" stop-color="${p.water[1]}"/></linearGradient></defs>
    <rect y="${shore}" width="${W}" height="${quay - shore}" fill="url(#wt)"/>
    <g fill="${p.sun}" opacity=".75">${Array.from({ length: 9 }, (_, i) => `<rect x="${760 - (40 + i * 26) / 2 + ((i * 37) % 30) - 15}" y="${shore + 14 + i * 21}" width="${40 + i * 26}" height="7" rx="3.5"/>`).join('')}</g>
    <g fill="#fff" opacity=".28">${Array.from({ length: 16 }, (_, i) => `<rect x="${(i * 263) % 1800 + 40}" y="${shore + 24 + ((i * 53) % 170)}" width="${50 + (i % 4) * 30}" height="4" rx="2"/>`).join('')}</g>
    <g transform="translate(1180 ${shore + 96})"><path d="M-70 0 H70 L52 24 H-52Z" fill="#fff"/><path d="M-30 0 V-34 H26 L40 0Z" fill="${p.sky[0]}"/><ellipse cy="30" rx="80" ry="6" fill="${p.dark}" opacity=".3"/></g>
    <rect y="${quay}" width="${W}" height="${H - quay}" fill="${p.ground[0]}"/><rect y="${quay}" width="${W}" height="16" fill="${p.stone}"/>
    <g stroke="${p.ground[1]}" stroke-width="3" opacity=".5">${Array.from({ length: 15 }, (_, i) => `<line x1="${960 + (i - 7) * 110}" y1="${quay + 16}" x2="${960 + (i - 7) * 300}" y2="${H}"/>`).join('')}</g>
    <g fill="${p.dark}"><rect y="${quay - 92}" width="${W}" height="9" rx="4"/>${Array.from({ length: 17 }, (_, i) => `<rect x="${10 + i * 118}" y="${quay - 92}" width="8" height="96"/>`).join('')}</g>
    ${cherry(150, quay + 20, 1.9)}${cherry(1780, quay + 30, 2.1)}`);
}

/** Palazzo dello Sport al crepuscolo: tamburo di vetro acceso e cupola ribassata. */
function analytics() {
  const p = PALETTE.analytics; const base = HORIZON + 10, cx = 960, rx = 620;
  const mull = Array.from({ length: 31 }, (_, i) => { const k = (i - 15) / 15, x = cx + Math.sin(k * 1.35) * rx * 0.975; return `<line x1="${x.toFixed(1)}" y1="${base - 250}" x2="${x.toFixed(1)}" y2="${base}"/>`; }).join('');
  const stars = (() => { const r = rnd(99); return Array.from({ length: 70 }, () => `<circle cx="${(r() * W).toFixed(0)}" cy="${(r() * 420).toFixed(0)}" r="${(0.8 + r() * 1.8).toFixed(1)}"/>`).join(''); })();
  return svg(`${sky(p, 1520, 760, 90)}<g fill="#fff" opacity=".7">${stars}</g>${clouds(p.sky[1], [[380, 330, 1.4], [1500, 240, 1.1]])}
    ${skyline(p.far, HORIZON, 3, 50, 190)}${[80, 230, 1700, 1860].map((x, i) => pine(x, HORIZON + 8, 1.25 + (i % 2) * 0.3, p.tree)).join('')}
    ${ground(p)}
    <path fill="${p.shade}" d="M${cx - rx} ${base - 262} Q${cx} ${base - 520} ${cx + rx} ${base - 262}Z"/>
    <path fill="${p.stone}" opacity=".35" d="M${cx - rx * 0.7} ${base - 300} Q${cx - 120} ${base - 470} ${cx + 60} ${base - 392} Q${cx - 200} ${base - 400} ${cx - rx * 0.7} ${base - 300}Z"/>
    <rect x="${cx - 14}" y="${base - 420}" width="28" height="36" fill="${p.stone}"/><rect x="${cx - 2}" y="${base - 470}" width="4" height="52" fill="${p.stone}"/>
    <rect x="${cx - rx}" y="${base - 250}" width="${rx * 2}" height="250" fill="${p.glass}"/>
    <rect x="${cx - rx}" y="${base - 250}" width="${rx * 2}" height="250" fill="${p.sky[2]}" opacity=".35"/>
    <g stroke="${p.dark}" stroke-width="7">${mull}</g><g stroke="${p.dark}" stroke-width="5"><line x1="${cx - rx}" y1="${base - 165}" x2="${cx + rx}" y2="${base - 165}"/><line x1="${cx - rx}" y1="${base - 82}" x2="${cx + rx}" y2="${base - 82}"/></g>
    <rect x="${cx - rx - 26}" y="${base - 276}" width="${rx * 2 + 52}" height="30" rx="6" fill="${p.stone}"/>
    <ellipse cx="${cx}" cy="${base + 40}" rx="${rx * 1.1}" ry="40" fill="${p.glass}" opacity=".16"/>
    ${stairs(cx, base, rx * 2 + 30, 4, { stone: p.shade, shade: p.mid })}`);
}

/** La 500 azzurro polvere vista dall'alto, muso in su: tetto in tela, cromature, griglia del motore dietro. */
function auto() {
  const c = { body: '#a9c4d6', light: '#c8dbe7', dark: '#7f9fb5', roof: '#f3ead6', rib: '#d9cdb3', glass: '#22313c', chrome: '#e9eef2', lamp: '#fff3c4', tail: '#d9483b' };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 150" width="100" height="150">
    <ellipse cx="52" cy="78" rx="44" ry="70" fill="#000" opacity=".18"/>
    <rect x="16" y="6" width="68" height="5" rx="2.5" fill="${c.chrome}"/><rect x="18" y="140" width="64" height="5" rx="2.5" fill="${c.chrome}"/>
    <path d="M50 8 C78 8 88 22 88 46 V112 C88 132 76 143 50 143 C24 143 12 132 12 112 V46 C12 22 22 8 50 8Z" fill="${c.dark}"/>
    <path d="M50 12 C74 12 83 25 83 47 V111 C83 128 73 138 50 138 C27 138 17 128 17 111 V47 C17 25 26 12 50 12Z" fill="${c.body}"/>
    <path d="M50 14 C68 14 77 22 79 40 Q50 32 21 40 C23 22 32 14 50 14Z" fill="${c.light}"/>
    <line x1="50" y1="14" x2="50" y2="36" stroke="${c.dark}" stroke-width="1.5"/>
    <circle cx="27" cy="20" r="7" fill="${c.chrome}"/><circle cx="27" cy="20" r="5" fill="${c.lamp}"/><circle cx="73" cy="20" r="7" fill="${c.chrome}"/><circle cx="73" cy="20" r="5" fill="${c.lamp}"/>
    <path d="M22 50 Q50 38 78 50 L74 64 Q50 56 26 64Z" fill="${c.glass}"/><path d="M27 51 Q40 46 50 45 L48 55 Q38 56 29 60Z" fill="#fff" opacity=".18"/>
    <rect x="24" y="66" width="52" height="44" rx="9" fill="${c.roof}"/><g stroke="${c.rib}" stroke-width="2">${[76, 86, 96].map((y) => `<line x1="26" y1="${y}" x2="74" y2="${y}"/>`).join('')}</g>
    <path d="M27 113 Q50 119 73 113 L76 122 Q50 128 24 122Z" fill="${c.glass}"/>
    <g stroke="${c.dark}" stroke-width="1.6">${[40, 45, 50, 55, 60].map((x) => `<line x1="${x}" y1="128" x2="${x}" y2="136"/>`).join('')}</g>
    <rect x="20" y="133" width="11" height="5" rx="2.5" fill="${c.tail}"/><rect x="69" y="133" width="11" height="5" rx="2.5" fill="${c.tail}"/>
    <rect x="6" y="52" width="8" height="6" rx="3" fill="${c.dark}"/><rect x="86" y="52" width="8" height="6" rx="3" fill="${c.dark}"/>
  </svg>\n`;
}

await mkdir(OUT, { recursive: true });
const scenes = { 'vehicle.auto': auto, 'bg.fungo': fungo, 'bg.poi.copy': copy, 'bg.poi.design': design, 'bg.poi.social': social, 'bg.poi.analytics': analytics };
for (const [id, make] of Object.entries(scenes)) await writeFile(path.join(OUT, `${id}.svg`), make());
console.log(`Illustrazioni: ${Object.keys(scenes).length} in ${path.relative(process.cwd(), OUT)}`);
