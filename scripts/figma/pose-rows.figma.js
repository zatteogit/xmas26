// Aggiunge alle tavole dei contenuti una riga «posa» per ogni campo posa: dentro c'è un'ISTANZA del personaggio
// (pagina «6 · Libreria») il cui nome è il puntatore al campo. La posa si cambia dal pannello di destra (proprietà «Posa»).
// Uso (use_figma): anteporre `const POSES = <.studio/figma/poses.json>;` (npm run figma:library) e incollare.
// Si può rilanciare (per esempio dopo aver rigenerato le tavole): le righe già presenti vengono solo riallineate al gioco.
const lib = figma.root.children.find((p) => p.name.includes('Libreria')); await lib.loadAsync();
const sets = Object.fromEntries(lib.findAllWithCriteria({ types: ['COMPONENT_SET'] }).map((s) => [s.description, s]));
const page = figma.root.children.find((p) => p.name.includes('Contenuti del gioco')); await figma.setCurrentPageAsync(page);
const fingerprint = (name, t) => { let h = 0x811c9dc5; const s = name + '\u0000' + t; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
const LABEL = { pose: 'Posa', replyPose: 'Posa nella risposta', challengerPose: 'Posa di chi sfida', keeperPose: 'Posa del negoziante' }, FIRST = ['text', 'reply', 'intro', 'prompt', 'title'], H = 140;
const texts = page.findAllWithCriteria({ types: ['TEXT'] }).filter((t) => t.name.startsWith('@') && t.parent.name === 'riga');
const have = Object.fromEntries(page.findAllWithCriteria({ types: ['INSTANCE'] }).filter((i) => i.name.startsWith('@')).map((i) => [i.name, i]));
const styles = Object.fromEntries((await figma.getLocalTextStylesAsync()).map((s) => [s.name, s.id]));
for (const s of ['Regular', 'Semi Bold', 'Bold']) await figma.loadFontAsync({ family: 'Inter', style: s });
const made = [], fixed = [], skipped = [], fps = [];
for (const [pointer, character, pose] of POSES) {
  const set = sets[character], variant = set && set.children.find((c) => c.name === 'Posa=' + pose);
  if (!variant) { skipped.push(`${pointer}: ${character} non ha la variante «${pose}» in libreria`); continue; }
  fps.push(fingerprint(pointer, pose));
  if (have[pointer]) { const m = await have[pointer].getMainComponentAsync(); if (!m || m.id !== variant.id) { have[pointer].swapComponent(variant); fixed.push(pointer); } continue; }
  const cut = pointer.lastIndexOf('.') > pointer.indexOf('#') ? pointer.lastIndexOf('.') + 1 : pointer.indexOf('#') + 1, prefix = pointer.slice(0, cut), field = pointer.slice(cut);
  const siblings = texts.filter((t) => t.name.startsWith(prefix) && !t.name.slice(prefix.length).includes('.'));
  const anchor = FIRST.map((k) => siblings.find((t) => t.name === prefix + k)).find(Boolean) || siblings[0] || texts.find((t) => t.name.startsWith(pointer.slice(0, pointer.indexOf('#') + 1)));
  if (!anchor) { skipped.push(pointer + ': non trovo la scheda'); continue; }
  const near = anchor.parent, card = near.parent, label = near.children.find((c) => c.name === 'etichetta').clone();
  const row = figma.createAutoLayout('HORIZONTAL', { name: 'riga', itemSpacing: near.itemSpacing });
  row.fills = []; row.counterAxisAlignItems = 'MIN';
  card.insertChild(card.children.indexOf(near) + (siblings.includes(anchor) ? 1 : 0), row); row.layoutSizingHorizontal = 'FILL';
  const base = siblings.includes(anchor) ? label.characters.split(' › ').slice(0, -1) : [];
  label.characters = [...base, LABEL[field] || 'Posa'].join(' › '); row.appendChild(label);
  const i = variant.createInstance(); i.name = pointer; i.resize(Math.round(variant.width * H / variant.height), H); row.appendChild(i);
  const hint = figma.createText(); hint.name = 'nota'; hint.characters = 'Seleziona la figura e cambia «Posa» nel pannello a destra';
  if (styles['Tavole/Nota']) await hint.setTextStyleIdAsync(styles['Tavole/Nota']);
  hint.fills = label.fills; hint.opacity = 0.7; row.appendChild(hint);
  made.push(i.id);
}
// le pose entrano nelle impronte: da qui in poi «cambiata» vuol dire «diversa da quella del gioco»
const baseLayer = page.children.find((c) => c.name === 'impronte (non toccare)'), known = new Set(baseLayer.characters.split(' '));
for (const f of fps) known.add(f);
await figma.loadFontAsync(baseLayer.fontName);
baseLayer.locked = false; baseLayer.characters = Array.from(known).join(' '); baseLayer.locked = true;
return { made: made.length, fixed, skipped, fingerprints: known.size };
