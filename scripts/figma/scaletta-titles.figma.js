// Pagina «1 · Contenuti del gioco»: la scaletta diventa un frame «@game#sequence» con una riga «tappa:<id>» per ogni tappa del gioco
// (filmati, guide, dialoghi, minigiochi, negozi, premi): l'ordine delle righe è l'ordine nel gioco, senza numeri.
// I titoli delle tappe e dei dialoghi diventano variabili (collezione «Testi del gioco»): si cambiano una volta sola e si aggiornano
// sia nella scaletta sia nel campo «Titolo» della scheda. Alla fine ricalcola le impronte (il gioco ha già questi titoli).
// Uso: genera la riga `const DATA = {...}` (nodes: {id: {kind, title}}, dialogues: {id: title}, sequence: [...]) e premettila al file.
const page = figma.root.children.find((p) => p.name.includes('Contenuti del gioco'));
await figma.setCurrentPageAsync(page);
const loaded = new Set();
const load = async (f) => { const k = f.family + f.style; if (!loaded.has(k)) { await figma.loadFontAsync(f); loaded.add(k); } };
const fontsOf = async (t) => { for (const s of t.getStyledTextSegments(['fontName'])) await load(s.fontName); };
await load({ family: 'Inter', style: 'Regular' });
const fingerprint = (name, t) => { let h = 0x811c9dc5; const s = name + '\u0000' + t; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
const report = { variables: 0, bound: 0, steps: 0 };

// variabili dei titoli
const cols = await figma.variables.getLocalVariableCollectionsAsync();
const col = cols.find((c) => c.name === 'Testi del gioco') || figma.variables.createVariableCollection('Testi del gioco');
const mode = col.modes[0].modeId;
const have = new Map((await figma.variables.getLocalVariablesAsync('STRING')).filter((v) => v.variableCollectionId === col.id).map((v) => [v.name, v]));
const variable = (name, value) => { let v = have.get(name); if (!v) { v = figma.variables.createVariable(name, col, 'STRING'); v.scopes = ['TEXT_CONTENT']; have.set(name, v); report.variables++; } v.setValueForMode(mode, value); return v; };
const bind = async (t, v) => { await fontsOf(t); const was = t.locked; t.locked = false; t.setBoundVariable('characters', v); t.locked = was; report.bound++; };
const field = (name) => page.findOne((n) => n.type === 'TEXT' && n.name === name);
for (const [id, n] of Object.entries(DATA.nodes)) { const v = variable(`Tappe/${id}`, n.title), f = field(`@nodes/${id}#title`); if (f) await bind(f, v); }
for (const [id, title] of Object.entries(DATA.dialogues)) { const v = variable(`Dialoghi/${id}`, title), f = field(`@dialogues/${id}#title`); if (f) await bind(f, v); }

// scaletta
let seq = page.findOne((n) => n.name === '@game#sequence');
if (seq && seq.type === 'TEXT') {
  const row = seq.parent, card = row.parent, font = seq.fontName, size = seq.fontSize, fills = seq.fills;
  await load(font);
  const F = figma.createAutoLayout('VERTICAL', { name: '@game#sequence', itemSpacing: 4 });
  row.insertChild(row.children.indexOf(seq), F);
  F.layoutSizingHorizontal = 'FILL';
  seq.remove();
  for (const id of DATA.sequence) {
    const r = figma.createAutoLayout('HORIZONTAL', { name: `tappa:${id}`, itemSpacing: 16, counterAxisAlignItems: 'CENTER' });
    r.paddingLeft = r.paddingRight = 12; r.paddingTop = r.paddingBottom = 6; r.cornerRadius = 8;
    r.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 }, opacity: 0.04 }];
    r.strokes = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 }, opacity: 0.16 }]; r.strokeWeight = 1;
    F.appendChild(r); r.layoutSizingHorizontal = 'FILL';
    const kind = figma.createText(); r.appendChild(kind);
    kind.fontName = { family: 'Inter', style: 'Regular' }; kind.fontSize = Math.round(size * 0.8); kind.characters = DATA.nodes[id] ? DATA.nodes[id].kind : '?';
    kind.fills = fills; kind.opacity = 0.6; kind.name = 'tipo'; kind.textAutoResize = 'HEIGHT'; kind.resize(120, kind.height); kind.locked = true;
    const t = figma.createText(); r.appendChild(t);
    t.fontName = font; t.fontSize = size; t.fills = fills; t.name = 'titolo'; t.characters = DATA.nodes[id] ? DATA.nodes[id].title : id;
    if (DATA.nodes[id]) { t.setBoundVariable('characters', have.get(`Tappe/${id}`)); report.bound++; }
    t.layoutSizingHorizontal = 'FILL'; t.locked = true;
    report.steps++;
  }
  const label = row.children.find((c) => c.type === 'TEXT' && c.name === 'etichetta');
  if (label) { await fontsOf(label); const was = label.locked; label.locked = false; label.characters = 'Ordine del gioco'; label.locked = was; }
  const head = card.children.find((c) => c.type === 'TEXT' && !c.name.startsWith('@'));
  card.name = 'Scaletta';
  if (head) { await fontsOf(head); const was = head.locked; head.locked = false; head.characters = 'Scaletta'; head.name = 'Scaletta'; head.locked = was; }
  try { F.annotations = [{ label: 'Trascina le righe per cambiare l’ordine del gioco; cancella una riga per togliere la tappa. I titoli si cambiano in Variabili › Testi del gioco: si aggiornano qui e nelle schede.' }]; } catch (e) { report.annotation = e.message; }
  seq = F;
}

// impronte: tutti i campi come sono ora (lunghezze degli elenchi comprese)
const shown = (n) => { for (let x = n; x && x.type !== 'PAGE'; x = x.parent) if (!x.visible) return false; return true; };
const valueOf = (t) => {
  if (t.type === 'TEXT') return t.characters;
  if (t.type === 'FRAME') return t.children.filter((c) => c.visible && c.name.startsWith('tappa:')).map((c) => { const x = c.findOne((y) => y.type === 'TEXT' && y.name === 'titolo'); return c.name.slice(6) + ' — ' + (x ? x.characters : ''); }).join('\n');
  const props = t.componentProperties || {}; for (const k of Object.keys(props)) if (props[k].type === 'VARIANT') return String(props[k].value); return '';
};
const fields = [...page.findAllWithCriteria({ types: ['TEXT', 'INSTANCE'] }).filter((t) => t.name.startsWith('@')), seq].filter(shown);
const base = page.children.find((c) => c.name === 'impronte (non toccare)');
const lens = base.characters.split(' ').filter((t) => t.startsWith('len:'));
await fontsOf(base); base.locked = false; base.characters = [...fields.map((t) => fingerprint(t.name, valueOf(t))), ...lens].join(' '); base.locked = true;
report.fields = fields.length; report.seqValue = valueOf(seq).split('\n').slice(0, 3);
return report;
