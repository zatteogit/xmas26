// Da eseguire con lo strumento MCP `use_figma` (Plugin API), così com'è.
// Prima: `npm run figma:motion` (rigenera .studio/figma/motion.json dalle timeline), poi
// `node scripts/figma/data-svg.mjs .studio/figma/motion.json .studio/figma/motion-data.svg` e caricare l'SVG
// nella pagina «2 · Scene e filmati» con upload_assets: lo script legge i dati da lì e poi toglie il frame.
// Per ogni filmato clona il frame della scena, gli applica i fotogrammi chiave della timeline e aggiunge i sottotitoli.
// I frame «Motion · …» già presenti con lo stesso nome vengono sostituiti.
const page = figma.root.children.find((p) => p.name.includes('Scene e filmati')); await figma.setCurrentPageAsync(page);
const ORDER = ['sigla-intro', 'intro-varco', 'prologo', 'colosseo-quadrato-chiusura', 'obelisco-chiusura', 'laghetto-chiusura', 'fungo-chiusura', 'varco-chiuso', 'finale-varco', 'finale-ingresso'];
const data = page.children.find((n) => n.name.startsWith('motion-data'));
if (!data) throw new Error('Manca il frame «motion-data»: caricare prima motion-data.svg');
const ALL = JSON.parse(decodeURIComponent(data.findAll((n) => n.type === 'TEXT').sort((a, b) => Number(a.name.split('-')[1]) - Number(b.name.split('-')[1])).map((n) => n.characters).join('')));
const results = [];
for (const T of ALL) {
  const SLOT = ORDER.includes(T.id) ? ORDER.indexOf(T.id) : ORDER.length;
  const NAME = 'Motion · ' + T.title;
  const old = page.children.find((n) => n.name === NAME); if (old) old.remove();
  const src = page.children.find((n) => n.type === 'FRAME' && n.name === T.layout);
  if (!src) throw new Error('Frame del layout non trovato: ' + T.layout);
  const f = src.clone(); f.name = NAME; f.x = 8700; f.y = 120 + SLOT * 1210; f.clipsContent = true;
  const kf = (pts, vec) => ({ keyframes: pts.map(([t, v]) => ({ timelinePosition: t, easing: { type: 'LINEAR' }, value: vec ? { type: 'VECTOR', value: { x: v, y: v } } : { type: 'FLOAT', value: v } })) });
  const apply = (node, fields) => { for (const [field, pts] of Object.entries(fields)) node.applyManualKeyframeTrack({ type: 'PROPERTY', name: field }, kf(pts, field === 'SCALE_XY')); };
  const missing = [], done = [];
  let world = f;
  if (T.tracks['@camera']) { // la camera muove tutto il mondo: un contenitore che avvolge i livelli
    world = figma.createFrame(); world.name = 'Mondo (camera)'; world.resize(f.width, f.height); world.fills = []; world.clipsContent = false;
    for (const c of [...f.children]) world.appendChild(c);
    f.appendChild(world); apply(world, T.tracks['@camera']); done.push(world.id);
  }
  for (const [name, fields] of Object.entries(T.tracks)) {
    if (name === '@camera') continue;
    const n = world.children.find((c) => c.name === name);
    if (!n) { missing.push(name); continue; }
    apply(n, fields); done.push(n.id);
  }
  if (T.captions.length) {
    await figma.loadFontAsync({ family: 'Inter', style: 'Bold' });
    const box = figma.createFrame(); box.name = 'Sottotitoli'; box.resize(f.width, f.height); box.fills = []; box.clipsContent = false; f.appendChild(box);
    for (const [a, b, who, text] of T.captions) {
      const c = figma.createAutoLayout('VERTICAL', { name: (who ? who + ' · ' : '') + text.slice(0, 40), itemSpacing: 4 });
      c.paddingLeft = c.paddingRight = 36; c.paddingTop = c.paddingBottom = 20; c.cornerRadius = 20; c.counterAxisAlignItems = 'CENTER';
      c.fills = [{ type: 'SOLID', color: { r: 0.114, g: 0.086, b: 0.188 }, opacity: 0.92 }];
      if (who) { const w = figma.createText(); w.fontName = { family: 'Inter', style: 'Bold' }; w.fontSize = 26; w.characters = who.toUpperCase(); w.fills = [{ type: 'SOLID', color: { r: 1, g: 0.24, b: 0.506 } }]; c.appendChild(w); }
      const t = figma.createText(); t.fontName = { family: 'Inter', style: 'Bold' }; t.fontSize = 38; t.characters = text; t.textAlignHorizontal = 'CENTER'; t.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
      c.appendChild(t); if (t.width > 1500) { t.resize(1500, t.height); t.textAutoResize = 'HEIGHT'; }
      box.appendChild(c); c.x = Math.round((f.width - c.width) / 2); c.y = f.height - 60 - c.height;
      const e = 0.001, pts = [[Math.max(0, a - e), 0], [a, 1], [b - e, 1], [Math.min(T.d, b), 0]];
      if (a <= e) pts.shift();
      c.applyManualKeyframeTrack({ type: 'PROPERTY', name: 'OPACITY' }, kf(pts)); done.push(c.id);
    }
  }
  const tl = f.timelines[0]; if (tl) f.setTimelineDuration(tl.id, T.d);
  results.push({ frame: f.id, name: NAME, animated: done.length, missing, seconds: T.d });
}
data.remove();
return results;
