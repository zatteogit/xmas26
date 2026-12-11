// Fotografa i frame di scena così come sono ora, accanto ai valori del gioco (scene-data.svg, vedi gen-scene-data.ts).
// Da eseguire con use_figma dopo aver caricato scene-data.svg nella pagina «2 · Scene e filmati».
// Scrive il livello nascosto «impronte scene (non toccare)»: il plugin confronta con quello e calcola i nuovi valori.
const page = figma.root.children.find((p) => p.name.includes('Scene e filmati')); await figma.setCurrentPageAsync(page);
const data = page.children.find((n) => n.name.startsWith('scene-data'));
if (!data) throw new Error('Manca il frame «scene-data»: caricare prima scene-data.svg');
const SCENES = JSON.parse(decodeURIComponent(data.findAll((n) => n.type === 'TEXT').sort((a, b) => Number(a.name.split('-')[1]) - Number(b.name.split('-')[1])).map((n) => n.characters).join('')));
const r = (n) => Math.round(n * 10) / 10;
const geo = (c, f) => { const b = c.absoluteBoundingBox, o = f.absoluteBoundingBox; return [r(b.x - o.x), r(b.y - o.y), r(b.width), r(b.height), r(c.rotation), r(c.opacity * 100) / 100]; };
const base = {}, missing = [];
for (const [title, scene] of Object.entries(SCENES)) {
  const f = page.children.find((n) => n.type === 'FRAME' && n.name === title);
  if (!f) { missing.push(title); continue; }
  const els = {};
  for (const [name, e] of Object.entries(scene.els)) {
    const c = f.children.find((x) => x.name === name);
    if (!c) { missing.push(title + ' › ' + name); continue; }
    els[name] = { id: e.id, a: e.a, el: e.el, fig: geo(c, f), text: c.type === 'TEXT' ? c.characters : undefined, asset: e.asset };
  }
  base[title] = { id: scene.id, els };
}
await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
const stale = page.children.find((c) => c.name === 'impronte scene (non toccare)'); if (stale) stale.remove();
const t = figma.createText(); t.name = 'impronte scene (non toccare)'; t.fontSize = 1; t.characters = JSON.stringify(base); t.x = 120; t.y = 40; t.visible = false; t.locked = true; page.appendChild(t);
data.remove();
return { scenes: Object.keys(base).length, elements: Object.values(base).reduce((n, s) => n + Object.keys(s.els).length, 0), missing };
