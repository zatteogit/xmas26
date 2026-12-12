// Figma ordinato come il gioco: una pagina per capitolo, una riga per ogni passo (scaletta e diramazioni) con vicino tutto
// ciò che usa: card dei contenuti, scena, filmato, schermate. Va preceduto da `const DATA = <npx tsx scripts/figma/organize-data.ts>`.
// Rilanciabile: trova le cose ovunque siano (per contenuto, non per pagina) e rifà le righe. Non cambia nomi dei campi né impronte.
// Figma non sposta i livelli che usano font non installati dove gira lo script (es. Pricedown fuori dal Mac): quelli restano
// dove sono e nel capitolo ne compare una copia-immagine «cattura · …»; se lo lanci dove i font ci sono, si spostano davvero.
const SEP = '——— GIOCO';
const pageOf = (n) => { let p = n; while (p && p.type !== 'PAGE') p = p.parent; return p; };
const byName = (part) => figma.root.children.find((p) => p.name.includes(part));
for (const p of figma.root.children) await p.loadAsync();
// 1 · pagine nell'ordine del gioco
const order = [DATA.common, ...DATA.chapters.map((c) => c.page)];
// la vecchia pagina delle scene diventa l'Intro: i titoli d'apertura ci stanno già e non sempre si possono spostare
const oldStage = byName('Scene e filmati'); if (oldStage && !figma.root.children.some((p) => p.name === order[1])) oldStage.name = order[1];
const common = byName('Contenuti del gioco') || byName(DATA.common); common.name = DATA.common;
const sep = figma.root.children.findIndex((p) => p.name.startsWith(SEP));
const pages = {};
order.forEach((name, i) => { let p = figma.root.children.find((x) => x.name === name); if (!p) { p = figma.createPage(); p.name = name; } figma.root.insertChild(sep + 1 + i, p); pages[name] = p; });
const mapPage = byName('Mappa e guida'); if (mapPage) { mapPage.name = '7 · Mappa e guida'; figma.root.insertChild(sep + 1 + order.length, mapPage); }
for (const [part, name] of [['Prove interattive', '8 · Prove interattive'], ['Da sistemare', '9 · Da sistemare nel gioco'], ['Libreria', '10 · Libreria (component e variant)']]) { const p = byName(part); if (p) p.name = name; }
await figma.setCurrentPageAsync(common);
await figma.loadFontAsync({ family: 'Inter', style: 'Regular' }); await figma.loadFontAsync({ family: 'Inter', style: 'Bold' });
const fontsOf = (n) => { const out = []; for (const t of 'findAllWithCriteria' in n ? n.findAllWithCriteria({ types: ['TEXT'] }) : []) for (const f of t.characters.length ? t.getRangeAllFontNames(0, t.characters.length) : [t.fontName]) if (typeof f !== 'symbol') out.push(f); if (n.type === 'TEXT') out.push(...(n.characters.length ? n.getRangeAllFontNames(0, n.characters.length) : [n.fontName]).filter((f) => typeof f !== 'symbol')); return out; };
const fontOk = new Map();
const movable = async (n) => { let ok = true; for (const f of fontsOf(n)) { const k = f.family + '|' + f.style; if (!fontOk.has(k)) { try { await figma.loadFontAsync(f); fontOk.set(k, true); } catch { fontOk.set(k, false); } } if (!fontOk.get(k)) ok = false; } return ok; };
// 2 · dove sta ogni cosa: le card si riconoscono dal primo campo che contengono
const game = figma.root.children.filter((p) => { const i = figma.root.children.indexOf(p); return i > sep && !p.name.startsWith('———'); });
const cards = new Map(), frames = new Map(), screens = new Map();
const NAME = { nodes: 'Scena', layouts: 'Testi in scena', timelines: 'Sottotitoli' };
for (const p of figma.root.children) for (const f of p.findAllWithCriteria({ types: ['FRAME'] })) {
  if (f.layoutMode === 'VERTICAL' && f.parent && (f.parent.type === 'PAGE' || /^\d+ · /.test(f.parent.name))) {
    const field = f.findOne((n) => n.name.startsWith('@')), m = field && field.name.match(/^@([a-z]+)(?:\/([^#]+))?#/);
    if (m && !f.name.startsWith('@') && !/^\d+ · /.test(f.name) && !f.name.startsWith('Sfidanti a scelta · ')) { const key = m[2] ? m[1] + '/' + m[2] : m[1]; if (!cards.has(key)) { cards.set(key, f); if (NAME[m[1]]) f.name = NAME[m[1]] + ' · ' + m[2]; } }
  }
}
for (const p of figma.root.children) for (const f of p.children.filter((n) => n.type === 'FRAME')) {
  frames.set(f.name, f);
  const s = f.name.match(/\((@?[a-z0-9-]+)\)$/); if (s) { const id = s[1] === '@titolo' ? 'sigla-intro' : s[1]; if (!screens.has(id)) screens.set(id, []); screens.get(id).push(f); }
}
// 3 · righe
const moved = [], missing = [], copied = [];
const vars = (await figma.variables.getLocalVariablesAsync('STRING'));
const text = (page, chars, size, bold, color) => { const t = figma.createText(); page.appendChild(t); t.fontName = { family: 'Inter', style: bold ? 'Bold' : 'Regular' }; t.fontSize = size; t.characters = chars; t.fills = [{ type: 'SOLID', color: color || { r: 1, g: 1, b: 1 } }]; return t; };
const mapFrame = mapPage && mapPage.children.find((n) => n.name.startsWith('Mappa · '));
const placed = new Set(), bottom = {};
for (const ch of DATA.chapters) {
  const page = pages[ch.page];
  for (const n of [...page.children]) if (n.name.startsWith('passo · ') || n.name.startsWith('cattura · ') || n.name === 'capitolo') n.remove();
  const head = text(page, ch.title, 120, true); head.name = 'capitolo'; head.x = 0; head.y = -360;
  let y = 0;
  for (const s of ch.steps) {
    const items = [];
    for (const k of s.cards) { const c = cards.get(k); if (c) items.push(c); else missing.push(k); }
    for (const t of [...s.frames, ...s.motions]) { const f = frames.get(t); if (f) items.push(f); else missing.push(t); }
    for (const f of (screens.get(s.id) || []).sort((a, b) => a.name.localeCompare(b.name))) items.push(f);
    const label = text(page, s.title, 64, true, s.branch ? { r: 0.75, g: 0.75, b: 0.85 } : { r: 1, g: 1, b: 1 }); label.name = 'passo · ' + s.id; label.x = 0; label.y = y;
    const v = vars.find((x) => x.name === 'Tappe/' + s.id); if (v) label.setBoundVariable('characters', v);
    const sub = text(page, s.id === '@altro' ? 'Contenuti di questo capitolo che oggi non sono in scaletta' : (s.branch ? 'Diramazione · ' : 'Scaletta · ') + s.id + (s.route ? ' · la strada, i crediti e le sfide si spostano sulla mappa (pagina «7 · Mappa e guida»)' : ''), 24, false, { r: 0.7, g: 0.7, b: 0.8 });
    sub.name = 'passo · ' + s.id + ' · nota'; sub.x = 0; sub.y = y + label.height + 8;
    if (s.route && mapFrame) sub.setRangeHyperlink(0, sub.characters.length, { type: 'NODE', value: mapFrame.id });
    let x = 0, top = y + label.height + 70, h = 0;
    for (let it of items) {
      if (pageOf(it) !== page || it.parent !== page) {
        if (await movable(it)) page.appendChild(it);
        else if (pageOf(it) !== page) { const png = await it.exportAsync({ format: 'PNG', constraint: { type: 'SCALE', value: 0.5 } }); const r = figma.createRectangle(); page.appendChild(r); r.resize(it.width, it.height); r.fills = [{ type: 'IMAGE', imageHash: figma.createImage(png).hash, scaleMode: 'FILL' }]; r.name = 'cattura · ' + it.name; r.locked = true; copied.push(it.name); it = r; }
      }
      it.x = x; it.y = top; x += it.width + 80; h = Math.max(h, it.height); placed.add(it.id); moved.push(it.id);
    }
    // il selettore degli sfidanti sta sotto la prima card del passo (la scena)
    for (const name of s.pickers || []) { const f = frames.get(name), first = items[0]; if (!f || !first) continue; if (f.parent !== page) page.appendChild(f); f.x = first.x; f.y = top + first.height + 140; h = Math.max(h, first.height + 140 + f.height); placed.add(f.id); moved.push(f.id); }
    y = top + h + 260;
  }
  bottom[ch.page] = y;
}
// 4 · le memorie nascoste vanno coi contenuti, i vecchi schemi della scaletta in archivio; quel che resta nei capitoli va in fondo
const backup = figma.root.children.find((p) => p.name === 'Backup'), shots = byName('Schermate di gioco') || byName('Catture originali');
for (const ch of DATA.chapters) {
  const page = pages[ch.page], rest = [];
  for (const n of [...page.children]) {
    if (n.name.endsWith('(non toccare)')) common.appendChild(n);
    else if (/^Scaletta/.test(n.name) && backup && await movable(n)) backup.appendChild(n);
    else if (n.type === 'TEXT' && /^Tappa · /.test(n.name)) n.remove();
    else if (!placed.has(n.id) && !n.name.startsWith('passo · ') && n.name !== 'capitolo') rest.push(n);
  }
  let x = 0, top = bottom[ch.page] + 140;
  if (rest.length) { const t = text(page, 'Altro su questa pagina', 64, true, { r: 0.75, g: 0.75, b: 0.85 }); t.name = 'passo · @resto'; t.x = 0; t.y = bottom[ch.page]; }
  for (const n of rest) { n.x = x; n.y = top; x += n.width + 80; }
}
// le schermate originali che non si sono potute spostare (font mancanti) vanno in archivio; se non ne restano, la pagina sparisce
const leftovers = {};
if (shots) { for (const n of [...shots.children]) if (n.type === 'TEXT' && /^Tappa · /.test(n.name)) n.remove(); leftovers[shots.name] = shots.children.length; if (!shots.children.length) shots.remove(); else {
  // una pagina con font mancanti non si può spostare: si spostano le altre davanti e le si mette sopra un separatore
  shots.name = 'Catture originali delle schermate (le copie sono nei capitoli)';
  for (const part of ['Prove interattive', 'Da sistemare', 'Libreria']) { const p = byName(part); if (p && figma.root.children.indexOf(p) > figma.root.children.indexOf(shots)) figma.root.insertChild(figma.root.children.indexOf(shots), p); }
  const SEP2 = '——— CATTURE · solo riferimento ———'; const s2 = figma.root.children.find((p) => p.name === SEP2) || figma.createPage(); s2.name = SEP2;
  figma.root.insertChild(figma.root.children.indexOf(shots), s2);
} }
// 5 · bacheche dei comuni senza più card: via
for (const b of [...common.children]) if (b.type === 'FRAME' && /^\d+ · /.test(b.name) && b.children.every((c) => c.type === 'TEXT')) b.remove();
return { moved: moved.length, copied, missing, leftovers, pages: figma.root.children.map((p) => p.name) };
