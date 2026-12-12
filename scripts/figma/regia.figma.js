// Tendine di regia, durata e posa di chi gioca sulle card dei dialoghi e delle scelte (ovunque stiano, nelle pagine del gioco).
// Va preceduto da `const DATA = <output di npx tsx scripts/figma/regia-data.ts>`. Rilanciabile: rifà solo ciò che manca.
const fp = (name, t) => { let h = 0x811c9dc5; const s = name + '\u0000' + t; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
const pages = []; { let on = false; for (const p of figma.root.children) { if (p.name.startsWith('———')) { on = /GIOCO/.test(p.name); continue; } if (on) { await p.loadAsync(); pages.push(p); } } }
const lib = figma.root.children.find((p) => p.name.includes('Libreria'));
await lib.loadAsync();
const sets = Object.fromEntries(DATA.sets.map((s) => [s.key, lib.children.find((c) => c.type === 'COMPONENT_SET' && c.name === s.name)]));
const player = (id) => lib.children.find((c) => c.type === 'COMPONENT_SET' && c.description === id);
for (const f of [{ family: 'Inter', style: 'Regular' }, { family: 'Inter', style: 'Bold' }, { family: 'Inter', style: 'Semi Bold' }]) await figma.loadFontAsync(f);
const byName = new Map();
for (const n of pages.flatMap((p) => p.findAllWithCriteria({ types: ['FRAME', 'TEXT', 'INSTANCE'] }))) if (n.name.startsWith('@')) byName.set(n.name, n);
const tokens = [], made = [];
const rowWith = (field) => field.parent; // il campo sta dentro una «riga»
const label = (row, text) => { const t = row.findChild((c) => c.name === 'etichetta'); t.characters = text; };
function newRow(after, text) { const row = after.clone(); after.parent.insertChild(after.parent.children.indexOf(after) + 1, row); for (const c of row.children) if (c.name !== 'etichetta') c.remove(); label(row, text); return row; }

// 1 · regia e durata per battuta; piano per le scelte
const picksBy = new Map();
for (const [ptr, lab] of DATA.picks) { const base = /#shot$/.test(ptr) ? ptr.replace(/shot$/, '') : ptr.slice(0, ptr.lastIndexOf('.')); if (!picksBy.has(base)) picksBy.set(base, []); picksBy.get(base).push([ptr, lab]); }
const textField = byName.get('@dialogues/analytics-incontro#lines.0.text');
for (const [base, list] of picksBy) {
  if (list.every(([p]) => byName.has(p))) { for (const [p, l] of list) tokens.push(fp(p, l)); continue; }
  const isChoice = base.endsWith('#');
  const poseRow = rowWith(byName.get(isChoice ? base + 'pose' : base + '.pose'));
  if (!isChoice) label(poseRow, 'Chi parla e posa');
  const row = newRow(poseRow, isChoice ? 'Piano' : 'Regia');
  const box = figma.createAutoLayout('HORIZONTAL', { name: 'tendine', itemSpacing: 10, counterAxisSpacing: 10, fills: [] });
  row.appendChild(box); box.layoutWrap = 'WRAP'; box.layoutSizingHorizontal = 'FILL';
  for (const [p, l] of list) {
    const key = p.slice(p.lastIndexOf(isChoice ? '#' : '.') + 1), set = sets[key], prop = DATA.sets.find((s) => s.key === key).prop;
    const inst = set.defaultVariant.createInstance(); inst.setProperties({ [prop]: l }); inst.name = p; box.appendChild(inst); byName.set(p, inst);
    tokens.push(fp(p, l)); made.push(p);
  }
}
for (const [p, v] of DATA.durations) {
  if (byName.has(p)) { tokens.push(fp(p, v)); continue; }
  const regia = byName.get(p.replace('.durationMs', '.side')).parent.parent;
  const row = newRow(regia, 'Durata in Autoplay (ms)'), t = textField.clone(); row.appendChild(t); t.name = p; t.characters = v; t.layoutSizingHorizontal = 'FILL';
  tokens.push(fp(p, v)); made.push(p);
}
// 2 · posa di chi gioca per ogni scelta
for (const [p, ch, pose] of DATA.playerPoses) {
  if (byName.has(p)) { tokens.push(fp(p, pose)); continue; }
  const item = byName.get(p.replace(/\.pose$/, '')), voce = item.findChild((c) => c.name === 'voce');
  voce.characters = 'Scelta di chi gioca';
  const any = pages.map((pg) => pg.findOne((n) => n.type === 'INSTANCE' && n.name.endsWith('.pose') && n.parent && n.parent.name === 'riga')).find(Boolean);
  const row = any.parent.clone(); item.insertChild(item.children.indexOf(voce) + 1, row);
  label(row, 'Posa di chi gioca');
  const inst = row.findChild((c) => c.type === 'INSTANCE'), set = player(ch);
  inst.swapComponent(set.children.find((v) => v.name === 'Posa=' + pose) || set.defaultVariant); inst.name = p;
  tokens.push(fp(p, pose)); made.push(p);
}
const base = pages.map((p) => p.children.find((c) => c.name === 'impronte (non toccare)')).find(Boolean);
const have = new Set(base.characters.split(' ')), add = tokens.filter((t) => !have.has(t));
await figma.loadFontAsync(base.fontName);
base.locked = false; base.characters = [...base.characters.split(' '), ...add].join(' '); base.locked = true;
return { made: made.length, tokensAdded: add.length };
