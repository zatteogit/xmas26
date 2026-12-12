// Costruisce la pagina «Mappa e guida»: il frame «Mappa · <città>» con luoghi e percorsi (coordinate della mappa del gioco)
// e l'impronta da cui il plugin capisce che cosa è stato spostato. Va preceduto da `const DATA = <npx tsx scripts/figma/map-data.ts>`
// e dal contenuto di scripts/figma/map-read.js. Rifà il frame da zero: lo sfondo si carica dopo con upload_assets sul nodo «sfondo».
const COLORS = [[0.95, 0.3, 0.25], [0.2, 0.6, 1], [0.95, 0.7, 0.1], [0.65, 0.35, 0.95], [0.2, 0.8, 0.45], [1, 0.45, 0.75]];
const rgb = ([r, g, b]) => ({ r, g, b });
let page = figma.root.children.find((p) => p.name.includes('Mappa e guida'));
if (!page) { page = figma.createPage(); page.name = 'Mappa e guida'; const i = figma.root.children.findIndex((p) => /Scaletta e comuni|Contenuti del gioco/.test(p.name)); figma.root.insertChild(i + 1, page); }
await figma.setCurrentPageAsync(page);
for (const f of [{ family: 'Inter', style: 'Regular' }, { family: 'Inter', style: 'Bold' }]) await figma.loadFontAsync(f);
const C = DATA.city, title = `${MAP_PREFIX}${C.id} (corsia ${C.laneWidth})`;
let old = page.children.find((n) => n.name.startsWith(MAP_PREFIX + C.id + ' '));
const keepFill = old ? (old.findOne((n) => n.name === 'sfondo') || {}).fills : null;
const at = old ? { x: old.x, y: old.y } : { x: 0, y: 0 };
if (old) old.remove();
const map = figma.createFrame(); page.appendChild(map); map.name = title; map.resize(C.width, C.height); map.x = at.x; map.y = at.y; map.clipsContent = true; map.fills = [{ type: 'SOLID', color: { r: 0.12, g: 0.12, b: 0.16 } }];
const bg = figma.createRectangle(); map.appendChild(bg); bg.name = 'sfondo'; bg.resize(C.width, C.height); if (keepFill) bg.fills = keepFill; else bg.fills = [{ type: 'SOLID', color: { r: 0.2, g: 0.2, b: 0.24 } }]; bg.locked = true;
const label = (text, size, color, bold) => { const t = figma.createText(); t.fontName = { family: 'Inter', style: bold ? 'Bold' : 'Regular' }; t.fontSize = size; t.characters = text; t.fills = [{ type: 'SOLID', color }]; t.effects = [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.9 }, offset: { x: 0, y: 1 }, radius: 3, spread: 0, visible: true, blendMode: 'NORMAL' }]; return t; };
const dot = (d, color, stroke) => { const e = figma.createEllipse(); e.name = 'punto'; e.resize(d, d); e.fills = [{ type: 'SOLID', color }]; e.strokes = [{ type: 'SOLID', color: stroke || { r: 1, g: 1, b: 1 } }]; e.strokeWeight = Math.max(1, d / 8); return e; };
// Un segnaposto: punto centrato su (x, y), etichetta a destra; si sposta trascinando il gruppo.
const pin = (parent, name, x, y, d, color, text, size) => {
  const e = dot(d, color); parent.appendChild(e); e.x = x - d / 2; e.y = y - d / 2;
  const nodes = [e];
  if (text) { const t = label(text, size || 11, { r: 1, g: 1, b: 1 }, false); t.name = 'nome'; parent.appendChild(t); t.x = x + d / 2 + 3; t.y = y - t.height / 2; nodes.push(t); }
  const g = figma.group(nodes, parent); g.name = name; return g;
};
const places = figma.createFrame(); map.appendChild(places); places.name = 'Luoghi'; places.resize(C.width, C.height); places.fills = []; places.clipsContent = false;
for (const l of DATA.landmarks) pin(places, 'luogo:' + l.id, l.x, l.y, l.featured ? 18 : 12, l.featured ? { r: 1, g: 0.8, b: 0.1 } : { r: 0.9, g: 0.9, b: 0.95 }, l.label, l.featured ? 13 : 11);
DATA.routes.forEach((r, i) => {
  const col = rgb(COLORS[i % COLORS.length]);
  const f = figma.createFrame(); map.appendChild(f); f.name = 'percorso:' + r.id; f.resize(C.width, C.height); f.fills = []; f.clipsContent = false;
  const v = figma.createVector(); f.appendChild(v); v.name = 'tracciato';
  v.vectorPaths = [{ windingRule: 'NONE', data: r.path.map((p, k) => `${k ? 'L' : 'M'} ${p.x} ${p.y}`).join(' ') }];
  v.strokes = [{ type: 'SOLID', color: col }]; v.strokeWeight = 5; v.strokeCap = 'ROUND'; v.strokeJoin = 'ROUND'; v.opacity = 0.85; v.locked = true;
  for (const p of r.pickups) pin(f, 'credito:' + p.id, p.x, p.y, 9, { r: 1, g: 0.85, b: 0.2 }, '', 0);
  for (const q of r.quests) pin(f, 'incontro:' + q.id, q.x, q.y, 16, { r: 1, g: 0.3, b: 0.6 }, 'Sfida: ' + q.name, 12);
  if (r.toward) pin(f, 'a piedi verso', r.toward.x, r.toward.y, 10, { r: 0.4, g: 1, b: 1 }, 'a piedi: ' + (r.walk || ''), 10);
  pin(f, 'arrivo', r.end.x, r.end.y, 16, col, '■ ' + (r.destination || 'Arrivo'), 13);
  pin(f, 'partenza', r.start.x, r.start.y, 16, { r: 1, g: 1, b: 1 }, '▶ ' + r.title, 13);
  const n = f.findOne((x) => x.name === 'partenza'); n.findOne((x) => x.name === 'punto').strokes = [{ type: 'SOLID', color: col }];
});
// L'impronta: la mappa come la legge il plugin adesso. Da qui in poi «spostato» vuol dire «diverso da questa».
let base = page.children.find((n) => n.name === MAP_BASE && n.type === 'TEXT');
if (!base) { base = figma.createText(); base.name = MAP_BASE; base.fontSize = 1; page.appendChild(base); base.x = map.x; base.y = map.y - 40; }
base.locked = false; base.visible = true; const read = readMap(map); base.characters = JSON.stringify({ [read.city]: read }); base.visible = false; base.locked = true;
return { page: page.id, map: map.id, sfondo: bg.id, routes: Object.keys(read.routes).length, landmarks: Object.keys(read.landmarks).length, sample: read.routes[DATA.routes[1].id] };
