// Plugin «GigiGTA · Invia al gioco». Fino a «Pannello» è il nucleo che usano anche gli agenti (build.mjs ne toglie i tipi).
type L = ReturnType<typeof JSON.parse>; // tipo libero: i livelli si riconoscono dal nome
const fingerprint = (name: string, t: string) => { let h = 0x811c9dc5; const s = name + '\u0000' + t; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
const r1 = (n: number) => Math.round(n * 10) / 10;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const geo = (c: L, f: L) => { const b = c.absoluteBoundingBox, o = f.absoluteBoundingBox; return [r1(b.x - o.x), r1(b.y - o.y), r1(b.width), r1(b.height), r1(c.rotation), Math.round(c.opacity * 100) / 100]; };
const pageNamed = async (part: string): Promise<L> => { const p = figma.root.children.find((x: L) => x.name.includes(part)); if (p) await p.loadAsync(); return p; };
const turn = (a: number) => Math.abs(((a % 180) + 180) % 180) < 0.5 || Math.abs(((a % 180) + 180) % 180 - 180) < 0.5; // 0° o 180°: il riquadro coincide con l'elemento


// —— Voci di un elenco (domande, risposte, battute, oggetti in vendita…) ——
// Il nome di un livello è «@collezione/id#percorso»: i numeri nel percorso sono le posizioni negli elenchi.
const plain = (name: string) => name.replace(/(\d+)<\d+/g, '$1');
const rowOf = (t: L): L => (t.parent && t.parent.name === 'riga' ? t.parent : t);
const gone = (t: L): boolean => !t.visible || !rowOf(t).visible;
function levelsOf(name: string): L[] {
  const cut = name.indexOf('#'), head = name.slice(0, cut + 1), segs = name.slice(cut + 1).split('.'), out: L[] = [];
  segs.forEach((seg: string, i: number) => { const m = /^(\d+)(?:<(\d+))?$/.exec(seg); if (m && i > 0) out.push({ array: plain(head + segs.slice(0, i).join('.')), index: Number(m[1]), from: m[2] === undefined ? undefined : Number(m[2]), depth: i }); });
  return out;
}
const membersOf = (layers: L[], array: string, index: number): L[] => layers.filter((t: L) => { const n = plain(t.name); return n === `${array}.${index}` || n.startsWith(`${array}.${index}.`); });
const sizeOf = (layers: L[], array: string): number => layers.reduce((n: number, t: L) => { const p = plain(t.name); return p.startsWith(array + '.') ? Math.max(n, Number(p.slice(array.length + 1).split('.')[0]) + 1) : n; }, 0);
async function contentLayers(): Promise<L[]> {
  const page = await pageNamed('Contenuti del gioco');
  return page ? page.findAllWithCriteria({ types: ['TEXT'] }).filter((t: L) => t.name.startsWith('@')) : [];
}
/** Copia tutte le righe di una voce in fondo al suo elenco; i testi si cambiano poi a mano. */
async function duplicateItem(array: string, index: number) {
  const layers = (await contentLayers()).filter((t: L) => !gone(t)), size = sizeOf(await contentLayers(), array), src = membersOf(layers, array, index);
  if (!src.length) throw new Error('Non trovo le righe di questa voce');
  const depth = array.slice(array.indexOf('#') + 1).split('.').length, tail = membersOf(await contentLayers(), array, size - 1);
  const anchor = rowOf(tail[tail.length - 1]), parent = anchor.parent;
  let at = parent.children.indexOf(anchor) + 1;
  const made: L[] = [];
  for (const t of src) {
    const row = rowOf(t), copy = row.clone();
    parent.insertChild(at++, copy);
    const value = copy.type === 'TEXT' ? copy : copy.findOne((n: L) => n.type === 'TEXT' && n.name === t.name);
    const cut = t.name.indexOf('#'), segs = t.name.slice(cut + 1).split('.');
    segs[depth] = `${size}<${index}`;
    value.name = t.name.slice(0, cut + 1) + segs.join('.');
    made.push(copy);
  }
  return { made, index: size };
}
/** Toglie una voce: le sue righe vengono nascoste (non cancellate), così il gioco sa che cosa è stato tolto. */
async function removeItem(array: string, index: number) {
  const rows = membersOf((await contentLayers()).filter((t: L) => !gone(t)), array, index).map(rowOf);
  for (const r of rows) r.visible = false;
  return rows.length;
}
/** Che cosa si può duplicare o togliere a partire dal livello selezionato. */
async function itemsAt(node: L) {
  const t = !node ? null : node.type === 'TEXT' && node.name.startsWith('@') ? node : 'findOne' in node ? node.findOne((n: L) => n.type === 'TEXT' && n.name.startsWith('@')) : null;
  if (!t || gone(t)) return [];
  const live = (await contentLayers()).filter((x: L) => !gone(x));
  return levelsOf(t.name).map((l: L) => { const size = new Set(live.filter((x: L) => plain(x.name).startsWith(l.array + '.')).map((x: L) => plain(x.name).slice(l.array.length + 1).split('.')[0])).size; return { array: l.array, index: l.index, label: `${l.array.slice(l.array.lastIndexOf('#') + 1).split('.').pop()} · voce ${l.index + 1} (${size} in elenco)` }; });
}

async function scanContent(out: L, log: string[]) {
  const page = await pageNamed('Contenuti del gioco');
  if (!page) { log.push('✗ Non trovo la pagina «Contenuti del gioco»'); return; }
  const base = page.children.find((c: L) => c.name === 'impronte (non toccare)');
  if (!base || base.type !== 'TEXT') { log.push('✗ Contenuti: manca il livello «impronte (non toccare)»: le tavole vanno rigenerate'); return; }
  const known = new Set(base.characters.split(' '));
  const every = page.findAllWithCriteria({ types: ['TEXT'] }).filter((t: L) => t.name.startsWith('@')), layers = every.filter((t: L) => !gone(t));
  out.count = layers.length;
  out.texts = layers.filter((t: L) => !known.has(fingerprint(t.name, t.characters))).map((t: L) => [plain(t.name), t.characters]);
  // Voci aggiunte (il nome dice da quale sono copiate: «3<1») e voci tolte (righe nascoste): lo stato sta nei livelli, così Annulla funziona.
  const ops: L = {}, bad = new Set<string>();
  for (const t of layers) for (const l of levelsOf(t.name)) if (l.from !== undefined) ops[`add ${l.array} ${l.index}`] = { op: 'add', pointer: l.array, from: l.from, to: l.index };
  for (const t of every.filter(gone)) {
    const l = levelsOf(t.name).find((x: L) => membersOf(every, x.array, x.index).every(gone));
    if (l) ops[`remove ${l.array} ${l.index}`] = { op: 'remove', pointer: l.array, at: l.index }; else bad.add(plain(t.name));
  }
  out.ops = Object.values(ops);
  for (const n of bad) log.push(`✗ ${n.replace(/^@/, '')}: riga nascosta a mano. Per togliere una voce usa il plugin, altrimenti rendila di nuovo visibile`);
  const col = (await figma.variables.getLocalVariableCollectionsAsync()).find((c: L) => c.name === 'Tema · default');
  out.variables = {};
  if (col) for (const v of await figma.variables.getLocalVariablesAsync()) if (v.variableCollectionId === col.id) out.variables[v.name] = v.valuesByMode[col.modes[0].modeId];
  log.push(out.texts.length ? `Contenuti: ${out.texts.length} ${out.texts.length === 1 ? 'testo cambiato' : 'testi cambiati'}` : 'Contenuti: nessun testo cambiato');
  for (const [name, text] of out.texts.slice(0, 12)) log.push('   ' + name.replace(/^@/, '') + ' → ' + text.replace(/\n/g, ' ↵ ').slice(0, 60));
  if (out.texts.length > 12) log.push(`   … e altri ${out.texts.length - 12}`);
  for (const o of out.ops) log.push(o.op === 'add' ? `   + ${o.pointer.replace(/^@/, '')}: nuova voce ${o.to + 1} (copia della ${o.from + 1})` : `   − ${o.pointer.replace(/^@/, '')}: tolta la voce ${o.at + 1}`);
}

async function scanScenes(out: L, log: string[]) {
  const page = await pageNamed('Scene e filmati');
  if (!page) { log.push('✗ Non trovo la pagina «Scene e filmati»'); return; }
  const base = page.children.find((c: L) => c.name === 'impronte scene (non toccare)');
  if (!base || base.type !== 'TEXT') { log.push('✗ Scene: manca il livello «impronte scene (non toccare)»'); return; }
  const BASE = JSON.parse(base.characters); out.scenes = [];
  for (const [title, scene] of Object.entries(BASE) as [string, L][]) {
    const f = page.children.find((n: L) => n.type === 'FRAME' && n.name === title);
    if (!f) { log.push(`✗ Scene: non trovo il frame «${title}» (rinominato?)`); continue; }
    for (const [name, b] of Object.entries(scene.els) as [string, L][]) {
      const c = f.children.find((x: L) => x.name === name);
      if (!c) { log.push(`✗ ${title}: non trovo «${name}» (rinominato o cancellato: chiedilo all’agente)`); continue; }
      const [x0, y0, w0, h0, rot0, op0] = b.fig, [x1, y1, w1, h1, rot1, op1] = geo(c, f), [ax, ay] = b.a, [ex, ey, ew, eh, erot] = b.el, set: L = {};
      const moved = Math.abs(x1 - x0) > 0.5 || Math.abs(y1 - y0) > 0.5, sized = Math.abs(w1 - w0) > 0.5 || Math.abs(h1 - h0) > 0.5;
      if (c.type === 'TEXT') { // l'altezza del testo in Figma è automatica: conta il bordo alto
        if (moved || Math.abs(w1 - w0) > 0.5) { set.x = Math.round(ex + (x1 - x0) + ax * (w1 - w0)); set.y = Math.round(ey + (y1 - y0)); }
        if (Math.abs(w1 - w0) > 0.5) set.width = Math.round(ew + (w1 - w0));
        if (b.text !== undefined && c.characters !== b.text) set.text = c.characters;
      } else if (turn(rot0) && turn(rot1)) {
        if (sized) { set.width = Math.round(ew * (w1 / w0)); set.height = Math.round(eh * (h1 / h0)); }
        if (moved || sized) { set.x = Math.round(ex + (x1 + ax * w1) - (x0 + ax * w0)); set.y = Math.round(ey + (y1 + ay * h1) - (y0 + ay * h0)); }
      } else if (moved || sized) { set.x = Math.round(ex + (x1 + w1 / 2) - (x0 + w0 / 2)); set.y = Math.round(ey + (y1 + h1 / 2) - (y0 + h0 / 2)); } // ruotato: conta il centro
      const dr = ((rot1 - rot0 + 540) % 360) - 180;
      if (Math.abs(dr) > 0.5 && Math.abs(Math.abs(dr) - 180) > 0.5) set.rotation = r1(erot - dr);
      if (Math.abs(op1 - op0) > 0.005) set.opacity = op1;
      if (Object.keys(set).length) { out.scenes.push({ layout: scene.id, element: b.id, set }); log.push(`   ${title} › ${name}: ${Object.keys(set).join(', ')}`); }
    }
  }
  log.splice(log.length - out.scenes.length, 0, out.scenes.length ? `Scene: ${out.scenes.length} ${out.scenes.length === 1 ? 'elemento cambiato' : 'elementi cambiati'}` : 'Scene: nessun elemento spostato');
}

const MOTION_BASE = 'impronte filmati (non toccare)', PACKAGE = 'pacchetto per il gioco (non toccare)', STATUS = 'Rientro · stato';

/** Tempi e sottotitoli di ogni frame «Motion · …», così come sono ora in Figma. */
async function readMotions(): Promise<L> {
  const page = await pageNamed('Scene e filmati'), all: L = {};
  if (!page) return all;
  for (const f of page.children) {
    if (f.type !== 'FRAME' || !f.name.startsWith('Motion · ')) continue;
    const world = f.children.find((c: L) => c.name === 'Mondo (camera)'), nodes: L = {};
    const times = (n: L): number[] => { const all: number[] = []; const tracks = n.manualKeyframeTracks || {}; for (const k of Object.keys(tracks)) { const b = tracks[k]; if (b && b.keyframes) for (const kf of b.keyframes) all.push(r3(kf.timelinePosition)); } return Array.from(new Set(all)).sort((a: L, b: L) => a - b); };
    if (world) { const t = times(world); if (t.length) nodes['@camera'] = t; }
    for (const c of (world || f).children) { if (c.name === 'Sottotitoli') continue; const t = times(c); if (t.length) nodes[c.name] = t; }
    const box = f.children.find((c: L) => c.name === 'Sottotitoli'), captions: L = [];
    if (box && 'children' in box) for (const c of box.children) {
      const t = times(c), texts = 'findAllWithCriteria' in c ? c.findAllWithCriteria({ types: ['TEXT'] }) : [];
      if (t.length >= 3 && texts.length) captions.push([t.length >= 4 ? t[1] : t[0], t[t.length - 1], texts[texts.length - 1].characters]);
    }
    all[f.name.slice(9)] = { d: f.timelines[0] ? r3(f.timelines[0].duration) : 0, nodes, captions };
  }
  return all;
}

/** Un livello di testo nascosto e bloccato che fa da memoria nel file (creato se manca). */
async function hiddenText(page: L, name: string, text: string) {
  await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
  let t: L = page.children.find((c: L) => c.name === name && c.type === 'TEXT');
  if (!t) { t = figma.createText(); t.name = name; t.fontSize = 1; page.appendChild(t); t.x = 120; t.y = 40; }
  t.locked = false; t.characters = text; t.visible = false; t.locked = true;
  return t;
}

async function scanMotions(out: L, log: string[]) {
  const page = await pageNamed('Scene e filmati');
  if (!page) return;
  const base = page.children.find((c: L) => c.name === MOTION_BASE), BASE = base && base.type === 'TEXT' ? JSON.parse(base.characters) : null, all = await readMotions();
  out.motions = [];
  for (const [title, m] of Object.entries(all) as [string, L][]) if (!BASE || JSON.stringify(BASE[title]) !== JSON.stringify(m)) out.motions.push({ title, d: m.d, nodes: m.nodes, captions: m.captions });
  if (!BASE) log.push(`Filmati: ${out.motions.length} letti (manca il confronto: le differenze le calcola il gioco)`);
  else { log.push(out.motions.length ? `Filmati: ${out.motions.length} con tempi o sottotitoli cambiati` : 'Filmati: nessun tempo cambiato'); for (const m of out.motions) log.push('   ' + m.title); }
}

const countOf = (d: L): number => (d.texts || []).length + (d.ops || []).length + (d.scenes || []).length + (d.motions || []).length;

/** Lascia nel file il pacchetto per l'agente e scrive lo stato in chiaro nella pagina «Inizia qui». */
async function leavePackage(dump: L, who: string) {
  const page = await pageNamed('Inizia qui');
  if (!page) throw new Error('Non trovo la pagina «Inizia qui»');
  const n = countOf(dump), at = new Date().toISOString();
  await hiddenText(page, PACKAGE, n ? JSON.stringify({ at, by: who, dump }) : '');
  await setStatus(n ? `⏳ In attesa dell'agente · ${n} ${n === 1 ? 'modifica' : 'modifiche'} · ${at.slice(0, 16).replace('T', ' ')} UTC · ${who}` : '✓ Niente da riportare nel gioco');
  return n;
}

async function setStatus(text: string) {
  const page = await pageNamed('Inizia qui');
  await figma.loadFontAsync({ family: 'Inter', style: 'Bold' });
  let t: L = page.children.find((c: L) => c.name === STATUS && c.type === 'TEXT');
  if (!t) {
    t = figma.createText(); t.name = STATUS; t.fontName = { family: 'Inter', style: 'Bold' }; t.fontSize = 40; page.appendChild(t);
    const boards = page.children.filter((c: L) => c.type === 'FRAME');
    t.x = boards.length ? Math.min(...boards.map((b: L) => b.x)) : 0; t.y = boards.length ? Math.min(...boards.map((b: L) => b.y)) - 120 : 0;
  }
  t.characters = text;
}

async function scan(opts: { content: boolean; scenes: boolean; motions: boolean }) {
  const out: L = {}, log: string[] = [];
  if (opts.content) await scanContent(out, log);
  if (opts.scenes) await scanScenes(out, log);
  if (opts.motions) await scanMotions(out, log);
  return { dump: out, log };
}

// —— Pannello ——
const PANEL_WIDTH = 340;
let last: L = null;
figma.showUI(__html__, { width: PANEL_WIDTH, height: 260 });
try { figma.root.setRelaunchData({ 'a259b712-9ddb-48f9-9a0f-3e57c21e3b11': 'Controlla che cosa è cambiato e lascialo pronto per il gioco' }); } catch { /* file in sola lettura */ }

async function tellSelection() {
  let items: L[] = [];
  try { items = await itemsAt(figma.currentPage.selection[0]); } catch { items = []; }
  figma.ui.postMessage({ type: 'items', items });
}
figma.on('selectionchange', () => { tellSelection(); });
tellSelection();

figma.ui.onmessage = async (message: L) => {
  try {
    if (message.type === 'resize') { figma.ui.resize(PANEL_WIDTH, Math.max(160, Math.min(720, Math.round(message.height)))); return; }
    if (message.type === 'scan') {
      figma.ui.postMessage({ type: 'busy', text: 'Leggo il file…' });
      const { dump, log } = await scan({ content: true, scenes: true, motions: true });
      last = dump;
      figma.ui.postMessage({ type: 'scanned', log, count: countOf(dump), blocked: log.some((l: string) => l.startsWith('✗')), json: JSON.stringify(dump) });
      return;
    }
    if (message.type === 'dup' || message.type === 'del') {
      if (message.type === 'dup') { const r = await duplicateItem(message.array, message.index); figma.currentPage.selection = r.made; figma.viewport.scrollAndZoomIntoView(r.made); figma.ui.postMessage({ type: 'note', text: `Aggiunta la voce ${r.index + 1}: ora cambia i testi` }); }
      else { const n = await removeItem(message.array, message.index); figma.ui.postMessage({ type: 'note', text: n ? `Voce tolta (${n} righe nascoste). Annulla con ⌘Z` : 'Niente da togliere' }); }
      last = null;
      await tellSelection();
      return;
    }
    if (message.type === 'leave') {
      if (!last) { figma.ui.postMessage({ type: 'error', text: 'Prima controlla le modifiche.' }); return; }
      const n = await leavePackage(last, figma.currentUser && figma.currentUser.name ? figma.currentUser.name : 'qualcuno');
      figma.ui.postMessage({ type: 'left', count: n });
    }
  } catch (e) {
    figma.ui.postMessage({ type: 'error', text: e instanceof Error ? e.message : String(e) });
  }
};
