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
// Un campo è un testo oppure un'istanza della libreria (la posa di un personaggio: il valore è la variante scelta).
const FIELD = ['TEXT', 'INSTANCE'];
const fieldsOf = (page: L): L[] => page.findAllWithCriteria({ types: FIELD }).filter((t: L) => t.name.startsWith('@'));
const valueOf = (t: L): string => { if (t.type === 'TEXT') return t.characters; const props = t.componentProperties || {}; for (const k of Object.keys(props)) if (props[k].type === 'VARIANT') return String(props[k].value); return ''; };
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
  return page ? fieldsOf(page) : [];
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
    const value = copy.name === t.name ? copy : copy.findOne((n: L) => FIELD.includes(n.type) && n.name === t.name);
    const cut = t.name.indexOf('#'), segs = t.name.slice(cut + 1).split('.');
    segs[depth] = `${size}<${index}`;
    value.name = t.name.slice(0, cut + 1) + segs.join('.');
    made.push(copy);
  }
  return { made, index: size };
}
/** Dopo che la voce `at` di un elenco è sparita, le successive scalano di uno (e così chi era copia di una di loro). */
function shiftDown(layers: L[], array: string, at: number, heir?: number) {
  const depth = array.slice(array.indexOf('#') + 1).split('.').length;
  for (const t of layers) {
    const cut = t.name.indexOf('#'), segs = t.name.slice(cut + 1).split('.');
    if (plain(t.name.slice(0, cut + 1) + segs.slice(0, depth).join('.')) !== array) continue;
    const m = /^(\d+)(?:<(\d+))?$/.exec(segs[depth] || '');
    if (!m) continue;
    const i = Number(m[1]), from = m[2] === undefined ? undefined : Number(m[2]);
    const src = from === undefined ? undefined : from === at && heir !== undefined ? heir : from > at ? from - 1 : from;
    const next = (i > at ? i - 1 : i) + (src === undefined ? '' : '<' + src);
    if (next !== segs[depth]) { segs[depth] = next; t.name = t.name.slice(0, cut + 1) + segs.join('.'); }
  }
}
/** Toglie una voce. Se era nel gioco le sue righe vengono nascoste (non cancellate), così il gioco sa che cosa è stato tolto; se era una copia non ancora inviata sparisce e basta. */
async function removeItem(array: string, index: number) {
  const live = (await contentLayers()).filter((t: L) => !gone(t)), mine = membersOf(live, array, index), rows = Array.from(new Set(mine.map(rowOf)));
  const copy = mine.length ? levelsOf(mine[0].name).find((l: L) => l.array === array && l.index === index) : null;
  if (copy && copy.from !== undefined) { for (const r of rows) r.remove(); shiftDown(await contentLayers(), array, index, copy.from); }
  else for (const r of rows) r.visible = false;
  return rows.length;
}
/** Che cosa si può duplicare o togliere a partire dal livello selezionato. */
async function itemsAt(node: L) {
  const t = !node ? null : FIELD.includes(node.type) && node.name.startsWith('@') ? node : 'findOne' in node ? node.findOne((n: L) => FIELD.includes(n.type) && n.name.startsWith('@')) : null;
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
  const every = fieldsOf(page), layers = every.filter((t: L) => !gone(t)), changed = layers.filter((t: L) => !known.has(fingerprint(t.name, valueOf(t))));
  out.count = layers.filter((t: L) => t.type === 'TEXT').length;
  out.texts = changed.filter((t: L) => t.type === 'TEXT').map((t: L) => [plain(t.name), t.characters]);
  // Pose: la variante scelta e il personaggio del component set (se è un altro personaggio il gioco lo rifiuta).
  out.poses = [];
  for (const t of changed.filter((x: L) => x.type === 'INSTANCE')) { const m = await t.getMainComponentAsync(), set = m && m.parent && m.parent.type === 'COMPONENT_SET' ? m.parent : null; out.poses.push([plain(t.name), valueOf(t), set ? set.description : '']); }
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
  if (out.poses.length) log.push(`Pose: ${out.poses.length} ${out.poses.length === 1 ? 'cambiata' : 'cambiate'}`);
  for (const [name, pose] of out.poses) log.push('   ' + name.replace(/^@/, '') + ' → ' + pose);
  for (const o of out.ops) log.push(o.op === 'add' ? `   + ${o.pointer.replace(/^@/, '')}: nuova voce ${o.to + 1} (copia della ${o.from + 1})` : `   − ${o.pointer.replace(/^@/, '')}: tolta la voce ${o.at + 1}`);
}

/** Dove sta un'immagine di proporzioni `ratio` adattata dentro un riquadro (se `ratio` è 0 è il riquadro stesso). */
const fitted = (x: number, y: number, w: number, h: number, ratio: number): number[] => { if (!ratio) return [x, y, w, h]; const fh = Math.min(h, w / ratio), fw = fh * ratio; return [x + (w - fw) / 2, y + (h - fh) / 2, fw, fh]; };
/** Proporzioni vere dell'immagine di una variante (larghezza / altezza); 0 se non si riesce a leggerle. */
async function aspectOf(component: L): Promise<number> {
  try { const paint = component.fills.find((p: L) => p.type === 'IMAGE'), image = figma.getImageByHash(paint.imageHash); if (!image) return 0; const size = await image.getSizeAsync(); return size.width / size.height; } catch { return 0; }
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
      const [ax, ay] = b.a, [ex, ey, ew, eh, erot] = b.el, set: L = {};
      const [x0, y0, w0, h0, rot0, op0] = b.fig, [x1, y1, w1, h1, rot1, op1] = geo(c, f);
      // Istanze della libreria: l'immagine sta adattata dentro il riquadro (uguale per tutte le varianti di un set).
      // Nel gioco l'elemento è l'immagine, non il riquadro: si confronta dov'era e dov'è l'immagine. `was`/`now` sono le sue proporzioni.
      let was = 0, now = 0;
      if (c.type === 'INSTANCE' && b.asset) {
        was = now = ew / eh;
        const m = await c.getMainComponentAsync(), asset = m ? m.description : '';
        if (asset && asset !== b.asset) { set.assetId = asset; now = (await aspectOf(m)) || was; }
      }
      const moved = Math.abs(x1 - x0) > 0.5 || Math.abs(y1 - y0) > 0.5;
      if (c.type === 'TEXT') { // l'altezza del testo in Figma è automatica: conta il bordo alto
        if (moved || Math.abs(w1 - w0) > 0.5) { set.x = Math.round(ex + (x1 - x0) + ax * (w1 - w0)); set.y = Math.round(ey + (y1 - y0)); }
        if (Math.abs(w1 - w0) > 0.5) set.width = Math.round(ew + (w1 - w0));
        if (b.text !== undefined && c.characters !== b.text) set.text = c.characters;
      } else if (turn(rot0) && turn(rot1)) {
        const [fx0, fy0, fw0, fh0] = fitted(x0, y0, w0, h0, was), [fx1, fy1, fw1, fh1] = fitted(x1, y1, w1, h1, now);
        const dx = fx1 + ax * fw1 - (fx0 + ax * fw0), dy = fy1 + ay * fh1 - (fy0 + ay * fh0);
        if (Math.abs(fw1 - fw0) > 0.5 || Math.abs(fh1 - fh0) > 0.5) { set.width = Math.round(ew * (fw1 / fw0)); set.height = Math.round(eh * (fh1 / fh0)); }
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) { set.x = Math.round(ex + dx); set.y = Math.round(ey + dy); }
      } else { // ruotato: conta il centro
        if (moved || Math.abs(w1 - w0) > 0.5 || Math.abs(h1 - h0) > 0.5) { set.x = Math.round(ex + (x1 + w1 / 2) - (x0 + w0 / 2)); set.y = Math.round(ey + (y1 + h1 / 2) - (y0 + h0 / 2)); }
        if (set.assetId && Math.abs(now / was - 1) > 0.005) set.width = Math.round(eh * now);
      }
      const dr = ((rot1 - rot0 + 540) % 360) - 180;
      if (Math.abs(dr) > 0.5 && Math.abs(Math.abs(dr) - 180) > 0.5) set.rotation = r1(erot - dr);
      if (Math.abs(op1 - op0) > 0.005) set.opacity = op1;
      if (Object.keys(set).length) { out.scenes.push({ layout: scene.id, element: b.id, set, fig: [x1, y1, w1, h1, rot1, op1] }); log.push(`   ${title} › ${name}: ${Object.keys(set).map((k: string) => (k === 'assetId' ? 'immagine → ' + set.assetId : k)).join(', ')}`); }
    }
  }
  log.splice(log.length - out.scenes.length, 0, out.scenes.length ? `Scene: ${out.scenes.length} ${out.scenes.length === 1 ? 'elemento cambiato' : 'elementi cambiati'}` : 'Scene: nessun elemento spostato');
}

const CONTENT_BASE = 'impronte (non toccare)', SCENE_BASE = 'impronte scene (non toccare)', MOTION_BASE = 'impronte filmati (non toccare)', PACKAGE = 'pacchetto per il gioco (non toccare)', STATUS = 'Rientro · stato';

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
  let t: L = page.children.find((c: L) => c.name === name && c.type === 'TEXT');
  if (t && t.fontName !== figma.mixed) await figma.loadFontAsync(t.fontName);
  else if (t) for (const seg of t.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(seg.fontName);
  else await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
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

const countOf = (d: L): number => (d.texts || []).length + (d.poses || []).length + (d.ops || []).length + (d.scenes || []).length + (d.motions || []).length;

/** Lascia nel file il pacchetto per l'agente e scrive lo stato in chiaro nella pagina «Inizia qui». */
async function leavePackage(dump: L, who: string, id?: string) {
  const page = await pageNamed('Inizia qui');
  if (!page) throw new Error('Non trovo la pagina «Inizia qui»');
  const n = countOf(dump), at = new Date().toISOString();
  await hiddenText(page, PACKAGE, n ? JSON.stringify(id ? { at, by: who, id, dump } : { at, by: who, dump }) : '');
  await setStatus(n ? `⏳ ${id ? 'Invio al gioco in corso' : "In attesa dell'agente"} · ${n} ${n === 1 ? 'modifica' : 'modifiche'} · ${at.slice(0, 16).replace('T', ' ')} UTC · ${who}` : '✓ Niente da riportare nel gioco');
  return n;
}

/** Il pacchetto lasciato nel file, se c'è: { at, by, id?, dump }. */
async function readPackage(): Promise<L> {
  const page = await pageNamed('Inizia qui'), t = page ? page.children.find((c: L) => c.name === PACKAGE && c.type === 'TEXT') : null;
  if (!t || !t.characters) return null;
  try { const p = JSON.parse(t.characters); return p && p.dump ? p : null; } catch { return null; }
}

/**
 * Da fare quando il pacchetto è entrato nel gioco: da qui in poi «cambiato» vuol dire «diverso da ciò che è stato inviato».
 * Usa solo ciò che c'era nel pacchetto: quello che è stato toccato dopo l'invio resta da inviare.
 */
async function realign(dump: L) {
  const page = await pageNamed('Contenuti del gioco'), base = page ? page.children.find((c: L) => c.name === CONTENT_BASE) : null;
  const all = () => fieldsOf(page);
  if (base && base.type === 'TEXT' && ((dump.texts || []).length || (dump.poses || []).length || (dump.ops || []).length)) {
    const known = new Set(base.characters.split(' ')), sent = new Map<string, string>([...(dump.texts || []), ...(dump.poses || []).map((p: L) => [p[0], p[1]])]), keep = new Map<string, string>();
    for (const t of all()) { if (gone(t)) continue; const p = plain(t.name), v = sent.get(p); if (v !== undefined) keep.set(t.id, v); else if (known.has(fingerprint(t.name, valueOf(t)))) keep.set(t.id, valueOf(t)); }
    const depth = (p: string) => p.slice(p.indexOf('#') + 1).split('.').length;
    for (const o of (dump.ops || []).filter((x: L) => x.op === 'remove').sort((a: L, b: L) => depth(b.pointer) - depth(a.pointer) || b.at - a.at)) {
      for (const r of Array.from(new Set(membersOf(all().filter(gone), o.pointer, o.at).map(rowOf))) as L[]) r.remove();
      shiftDown(all(), o.pointer, o.at);
    }
    const fps: string[] = [];
    for (const t of all()) { if (t.name !== plain(t.name)) t.name = plain(t.name); const v = keep.get(t.id); if (v !== undefined) fps.push(fingerprint(t.name, v)); }
    await hiddenText(page, CONTENT_BASE, fps.join(' '));
  }
  const stage = await pageNamed('Scene e filmati');
  if (stage && (dump.scenes || []).length) {
    const sb = stage.children.find((c: L) => c.name === SCENE_BASE);
    if (sb && sb.type === 'TEXT') {
      const BASE = JSON.parse(sb.characters), AT: L = { x: 0, y: 1, width: 2, height: 3, rotation: 4, opacity: 5 };
      for (const s of dump.scenes) for (const scene of Object.values(BASE) as L[]) if (scene.id === s.layout) for (const b of Object.values(scene.els) as L[]) if (b.id === s.element) {
        for (const [k, v] of Object.entries(s.set) as [string, L][]) { if (k === 'text') b.text = v; else if (k === 'assetId') b.asset = v; else if (k in AT) b.el[AT[k]] = v; }
        if (s.fig) b.fig = s.fig;
      }
      await hiddenText(stage, SCENE_BASE, JSON.stringify(BASE));
    }
  }
  if (stage && (dump.motions || []).length) {
    const mb = stage.children.find((c: L) => c.name === MOTION_BASE), BASE = mb && mb.type === 'TEXT' && mb.characters ? JSON.parse(mb.characters) : {};
    for (const m of dump.motions) BASE[m.title] = { d: m.d, nodes: m.nodes, captions: m.captions };
    await hiddenText(stage, MOTION_BASE, JSON.stringify(BASE));
  }
  await hiddenText(await pageNamed('Inizia qui'), PACKAGE, '');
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
const PANEL_WIDTH = 340, SITE = 'https://xmas26.zatteo.workers.dev';
let last: L = null;
figma.showUI(__html__, { width: PANEL_WIDTH, height: 260 });
try { figma.root.setRelaunchData({ 'a259b712-9ddb-48f9-9a0f-3e57c21e3b11': 'Controlla che cosa è cambiato e invialo al gioco' }); } catch { /* file in sola lettura */ }

async function tellSelection() {
  let items: L[] = [];
  try { items = await itemsAt(figma.currentPage.selection[0]); } catch { items = []; }
  figma.ui.postMessage({ type: 'items', items });
}
figma.on('selectionchange', () => { tellSelection(); });
tellSelection();

const stamp = () => new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
const who = () => (figma.currentUser && figma.currentUser.name ? figma.currentUser.name : 'qualcuno');
/** Il pacchetto è nel gioco: Figma riparte da lì. */
async function landed(pack: L) {
  const n = countOf(pack.dump);
  await realign(pack.dump);
  await setStatus(`✓ Nel gioco · ${n} ${n === 1 ? 'modifica' : 'modifiche'} · ${stamp()}`);
  last = null;
  figma.ui.postMessage({ type: 'done', count: n });
}
// Se il pannello era stato chiuso durante un invio, si riprende ad aspettarne l'esito.
readPackage().then((p: L) => { if (p && p.id) figma.ui.postMessage({ type: 'waiting', id: p.id, site: SITE }); }).catch(() => { /* nessun invio in corso */ });

figma.ui.onmessage = async (message: L) => {
  try {
    if (message.type === 'resize') { figma.ui.resize(PANEL_WIDTH, Math.max(160, Math.min(720, Math.round(message.height)))); return; }
    if (message.type === 'scan' || message.type === 'send') {
      figma.ui.postMessage({ type: 'busy', text: 'Leggo il file…' });
      const { dump, log } = await scan({ content: true, scenes: true, motions: true });
      const count = countOf(dump), blocked = log.some((l: string) => l.startsWith('✗'));
      last = dump;
      figma.ui.postMessage({ type: 'scanned', log, count, blocked, json: JSON.stringify(dump) });
      if (message.type === 'scan' || !count || blocked) return;
      let id = '';
      while (id.length < 16) id += Math.floor(Math.random() * 36).toString(36);
      await leavePackage(dump, who(), id);
      figma.ui.postMessage({ type: 'go', id, site: SITE, json: JSON.stringify({ id, dump }) });
      return;
    }
    if (message.type === 'dup' || message.type === 'del') {
      if (message.type === 'dup') { const r = await duplicateItem(message.array, message.index); figma.currentPage.selection = r.made; figma.viewport.scrollAndZoomIntoView(r.made); figma.ui.postMessage({ type: 'note', text: `Aggiunta la voce ${r.index + 1}: ora cambia i testi` }); }
      else { const n = await removeItem(message.array, message.index); figma.ui.postMessage({ type: 'note', text: n ? `Voce tolta (${n} ${n === 1 ? 'riga' : 'righe'}). Annulla con ⌘Z` : 'Niente da togliere' }); }
      last = null;
      await tellSelection();
      return;
    }
    if (message.type === 'applied' || message.type === 'code') {
      const pack = await readPackage();
      if (!pack || !pack.id) { figma.ui.postMessage({ type: 'idle', text: 'Nessun invio in corso' }); return; }
      if (message.type === 'applied' && message.id !== pack.id) return;
      if (message.type === 'code' && String(message.code).trim().toLowerCase() !== fingerprint(pack.id, 'fatto')) { figma.ui.postMessage({ type: 'error', text: 'Il codice non corrisponde a questo invio' }); return; }
      await landed(pack);
      return;
    }
    if (message.type === 'cancel') {
      await hiddenText(await pageNamed('Inizia qui'), PACKAGE, '');
      await setStatus(`Invio annullato · ${stamp()}`);
      figma.ui.postMessage({ type: 'idle', text: 'Invio annullato' });
      return;
    }
    if (message.type === 'leave') {
      if (!last) { figma.ui.postMessage({ type: 'error', text: 'Prima controlla le modifiche.' }); return; }
      const n = await leavePackage(last, who());
      figma.ui.postMessage({ type: 'left', count: n });
    }
  } catch (e) {
    figma.ui.postMessage({ type: 'error', text: e instanceof Error ? e.message : String(e) });
  }
};
