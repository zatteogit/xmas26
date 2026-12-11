// Trasforma gli elementi immagine delle scene in ISTANZE dei component della libreria (pagina «6 · Libreria»):
// da lì in poi posa, fondale e oggetto si cambiano dal pannello di destra di Figma (proprietà Posa / Luogo / Oggetto).
// Uso (use_figma): anteporre `const ASSETS = <.studio/figma/scene-assets.json>;` (npm run figma:library) e incollare.
// Si può rilanciare: salta ciò che è già un'istanza. Non tocca i frame «Motion · …». Annota l'asset di ogni elemento
// nel livello «impronte scene (non toccare)», così il plugin riconosce un cambio di variante.
const lib = figma.root.children.find((p) => p.name.includes('Libreria')); await lib.loadAsync();
const byAsset = Object.fromEntries(lib.findAllWithCriteria({ types: ['COMPONENT'] }).map((c) => [c.description, c]));
const page = figma.root.children.find((p) => p.name.includes('Scene e filmati')); await figma.setCurrentPageAsync(page);
const baseLayer = page.children.find((c) => c.name === 'impronte scene (non toccare)'), BASE = JSON.parse(baseLayer.characters);
const r = (n) => Math.round(n * 10) / 10;
const geo = (c, f) => { const b = c.absoluteBoundingBox, o = f.absoluteBoundingBox; return [r(b.x - o.x), r(b.y - o.y), r(b.width), r(b.height), r(c.rotation), Math.round(c.opacity * 100) / 100]; };
const made = [], skipped = [], drift = [], widened = [];
for (const [title, els] of Object.entries(ASSETS)) {
  const f = page.children.find((n) => n.type === 'FRAME' && n.name === title);
  if (!f) { skipped.push(title + ': frame non trovato'); continue; }
  for (const [name, asset] of Object.entries(els)) {
    const c = f.children.find((x) => x.name === name), comp = byAsset[asset], b = BASE[title] && BASE[title].els[name];
    if (!c || !comp || !b) { skipped.push(`${title} › ${name}: ${!c ? 'livello non trovato' : !comp ? 'asset fuori libreria ' + asset : 'non è nelle impronte'}`); continue; }
    b.asset = asset;
    let i = c;
    if (c.type !== 'INSTANCE') {
      const fills = c.fills === figma.mixed ? [] : c.fills;
      if (c.type !== 'RECTANGLE' || fills.length !== 1 || fills[0].type !== 'IMAGE' || fills[0].scaleMode !== 'FIT') { skipped.push(`${title} › ${name}: non è un rettangolo con immagine adattata`); continue; }
      const before = geo(c, f);
      i = comp.createInstance(); f.insertChild(f.children.indexOf(c), i);
      i.name = name; i.resize(c.width, c.height); i.relativeTransform = c.relativeTransform;
      i.opacity = c.opacity; i.effects = c.effects; i.blendMode = c.blendMode; i.constraints = c.constraints; i.visible = c.visible; i.locked = c.locked;
      c.remove();
      const after = geo(i, f);
      if (before.some((v, k) => Math.abs(v - after[k]) > 0.11)) drift.push([title, name, before, after]);
      made.push(i.id);
    }
    // Personaggi: il riquadro è quello del component (uguale per tutte le pose, più largo della figura), col centro dov'era.
    const m = await i.getMainComponentAsync(), kind = m && m.parent.type === 'COMPONENT_SET' ? m.parent.description : '';
    if (m && kind !== 'bg' && kind !== 'prop') {
      const w = r((i.height * m.width) / m.height), mid = () => i.absoluteBoundingBox.x + i.absoluteBoundingBox.width / 2, was = mid();
      if (Math.abs(w - i.width) > 0.5) { i.resize(w, i.height); i.x += was - mid(); widened.push(i.id); }
    }
    b.fig = geo(i, f);
  }
}
const font = baseLayer.fontName; await figma.loadFontAsync(font);
baseLayer.locked = false; baseLayer.characters = JSON.stringify(BASE); baseLayer.locked = true;
return { made: made.length, widened: widened.length, skipped, drift, withAsset: Object.values(BASE).reduce((n, s) => n + Object.values(s.els).filter((e) => e.asset).length, 0) };
