// Crea o aggiorna la pagina «6 · Libreria (component e variant)»: un component set per personaggio (proprietà «Posa»),
// più «Fondale» (Luogo) e «Oggetto di scena» (Oggetto). La descrizione di ogni variante è l'asset del gioco: è la chiave
// con cui scene, tavole e plugin riconoscono l'immagine. La descrizione del set è l'id del personaggio.
// Uso (use_figma): anteporre `const SETS = <.studio/figma/library.json>;` (npm run figma:library) e incollare.
// Si può rilanciare: crea ciò che manca, riallinea nomi e misure, non tocca le immagini già caricate.
// Torna `empty`: le varianti nuove, ancora senza immagine. Caricarle con upload_assets (nodeIds = empty[].node,
// scaleMode FIT) prendendo i file da .studio/figma/library-files.json.
let page = figma.root.children.find((p) => p.name.includes('Libreria'));
if (!page) { page = figma.createPage(); page.name = '6 · Libreria (component e variant)'; }
await figma.setCurrentPageAsync(page);
const have = Object.fromEntries(page.findAllWithCriteria({ types: ['COMPONENT_SET'] }).map((s) => [s.description, s]));
const GREY = [{ type: 'SOLID', color: { r: 0.85, g: 0.85, b: 0.88 } }], empty = [], made = [], resized = [];
for (const [name, prop, id, variants] of SETS) {
  let set = have[id];
  const fresh = [];
  for (const [label, asset, w, h] of variants) {
    let c = set && set.children.find((x) => x.description === asset);
    if (!c) { c = figma.createComponent(); c.description = asset; c.fills = GREY; c.resize(w, h); fresh.push(c); empty.push({ node: c.id, asset }); }
    else if (Math.abs(c.width - w) > 0.5 || Math.abs(c.height - h) > 0.5) { c.resize(w, h); resized.push(c.id); }
    c.name = `${prop}=${label}`;
  }
  if (!set) {
    set = figma.combineAsVariants(fresh, page); set.description = id; made.push(set.id);
    set.layoutMode = 'HORIZONTAL'; set.itemSpacing = 40; set.paddingLeft = set.paddingRight = set.paddingTop = set.paddingBottom = 24;
    set.primaryAxisSizingMode = 'AUTO'; set.counterAxisSizingMode = 'AUTO'; set.counterAxisAlignItems = 'MAX';
  } else for (const c of fresh) set.appendChild(c);
  set.name = name;
}
// in fila, nell'ordine dei dati, andando a capo: così i set non si accavallano quando cambiano misura
let x = 0, y = 0, tall = 0;
for (const [, , id] of SETS) { const set = have[id] || page.findAllWithCriteria({ types: ['COMPONENT_SET'] }).find((s) => s.description === id); if (x && x + set.width > 7000) { x = 0; y += tall + 160; tall = 0; } set.x = x; set.y = y; x += set.width + 120; tall = Math.max(tall, set.height); }
return { sets: SETS.length, made, resized: resized.length, empty };
