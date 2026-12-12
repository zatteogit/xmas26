// Plugin «GigiGTA · Invia al gioco». Fino a «Pannello» è il nucleo che usano anche gli agenti (build.mjs ne toglie i tipi).
type L = ReturnType<typeof JSON.parse>; // tipo libero: i livelli si riconoscono dal nome
const fingerprint = (name: string, t: string) => { let h = 0x811c9dc5; const s = name + '\u0000' + t; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
const r1 = (n: number) => Math.round(n * 10) / 10;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const geo = (c: L, f: L) => { const b = c.absoluteBoundingBox, o = f.absoluteBoundingBox; return [r1(b.x - o.x), r1(b.y - o.y), r1(b.width), r1(b.height), r1(c.rotation), Math.round(c.opacity * 100) / 100]; };
const pageNamed = async (part: string): Promise<L> => { const p = figma.root.children.find((x: L) => x.name.includes(part)); if (p) await p.loadAsync(); return p; };
const turn = (a: number) => Math.abs(((a % 180) + 180) % 180) < 0.5 || Math.abs(((a % 180) + 180) % 180 - 180) < 0.5; // 0° o 180°: il riquadro coincide con l'elemento


// —— Voci degli elenchi (battute, risposte, domande, oggetti in vendita…) ——
// Ogni voce è un frame «@collezione/id#elenco.N» con dentro i suoi campi: l'ordine dei frame è l'ordine nel gioco.
// Si sposta, si duplica (⌘D) e si cancella come qualunque livello. N è la posizione all'ultimo allineamento: serve a
// riconoscere la voce, non dice dove sta. Il nome «di adesso» di un campo usa invece le posizioni attuali.
const FIELD = ['TEXT', 'INSTANCE'];
const ITEM = /\.(\d+)$/;
// un campo si chiama come il suo puntatore: @raccolta/id#percorso (o @game#…); altri testi con la @ (es. un handle social) no
const POINTER = /^@[a-z]+(\/[^#\s]+)?#\S+$/;
const isItem = (n: L) => n.type === 'FRAME' && POINTER.test(n.name) && ITEM.test(n.name);
const listName = (name: string) => name.replace(ITEM, '');
/** Come flatMap (la build del plugin in Figma non lo conosce). */
const flat = (list: L[], f: (x: L) => L[]): L[] => ([] as L[]).concat(...list.map(f));
const shown = (n: L) => { for (let x = n; x && x.type !== 'PAGE'; x = x.parent) if (!x.visible) return false; return true; };
// La scaletta è un frame con una riga per tappa del gioco («tappa:<id>»): l'ordine delle righe è l'ordine nel gioco.
const SEQUENCE = '@game#sequence';
const fieldsOf = (page: L): L[] => [...page.findAllWithCriteria({ types: FIELD }).filter((t: L) => POINTER.test(t.name)), ...page.findAllWithCriteria({ types: ['FRAME'] }).filter((f: L) => f.name === SEQUENCE)];
const stepsOf = (f: L): string => f.children.filter((c: L) => c.visible && c.name.startsWith('tappa:')).map((c: L) => { const t = c.findOne((x: L) => x.type === 'TEXT' && x.name === 'titolo'); return c.name.slice(6) + ' — ' + (t ? t.characters : ''); }).join('\n');
const itemsOf = (page: L): L[] => page.findAllWithCriteria({ types: ['FRAME'] }).filter(isItem);
const valueOf = (t: L): string => { if (t.type === 'TEXT') return t.characters; if (t.type === 'FRAME') return stepsOf(t); const props = t.componentProperties || {}; for (const k of Object.keys(props)) if (props[k].type === 'VARIANT') return String(props[k].value); return ''; };
const siblingsOf = (g: L): L[] => g.parent.children.filter((c: L) => c.visible && isItem(c) && listName(c.name) === listName(g.name));
const groupsOf = (n: L): L[] => { const out: L[] = []; for (let x = isItem(n) ? n : n.parent; x && x.type !== 'PAGE'; x = x.parent) if (isItem(x)) out.unshift(x); return out; };
function nowName(n: L): string {
  const name = n.name, cut = name.indexOf('#'), segs = name.slice(cut + 1).split('.');
  for (const g of groupsOf(n)) { const d = g.name.slice(g.name.indexOf('#') + 1).split('.').length; segs[d - 1] = String(siblingsOf(g).indexOf(g)); }
  return name.slice(0, cut + 1) + segs.join('.');
}
const identity = (order: number[], size?: number) => (size === undefined || order.length === size) && order.every((i, k) => i === k);
/** Gli elenchi che non sono più come all'ultimo allineamento: ordine, copie, voci tolte. `lengths`: quante voci avevano. */
function orderOps(all: L[], lengths: Map<string, number>): L[] {
  const done = new Set<string>(), out: L[] = [], items = all.filter(shown), live = new Set(items.map((g: L) => listName(g.name)));
  for (const g of items) {
    const key = g.parent.id + ' ' + listName(g.name);
    if (done.has(key)) continue;
    done.add(key);
    const order = siblingsOf(g).map((x: L) => Number(ITEM.exec(x.name)![1])), size = lengths.get(listName(g.name));
    if (!identity(order, size)) out.push({ op: 'order', pointer: listName(nowName(g)), order, size });
  }
  for (const [origin, size] of lengths) { // elenchi rimasti senza voci
    if (!size || live.has(origin)) continue;
    const m = /^(.*\.\d+)(\.[^.]+)$/.exec(origin);
    if (!m) out.push({ op: 'order', pointer: origin, order: [], size });
    else for (const p of items.filter((g: L) => g.name === m[1])) out.push({ op: 'order', pointer: nowName(p) + m[2], order: [], size });
  }
  return out;
}
const lengthsOf = (tokens: string[]) => new Map(tokens.filter((t) => t.startsWith('len:')).map((t) => { const i = t.lastIndexOf('='); return [t.slice(4, i), Number(t.slice(i + 1))] as [string, number]; }));
const describe = (o: L) => { const gone = Array.from({ length: o.size ?? 0 }, (_, i) => i).filter((i) => !o.order.includes(i)), twice = o.order.filter((i: number, k: number) => o.order.indexOf(i) !== k); return [gone.length ? `tolte ${gone.map((i) => i + 1).join(', ')}` : '', twice.length ? `duplicate ${twice.map((i: number) => i + 1).join(', ')}` : '', o.order.length ? `ordine ${o.order.map((i: number) => i + 1).join(' · ')}` : 'vuoto'].filter(Boolean).join('; '); };

async function scanContent(out: L, log: string[]) {
  const pages = await gamePages(), found = hidden(pages, CONTENT_BASE), base = found && found.node;
  if (!base || base.type !== 'TEXT') { log.push('✗ Contenuti: manca il livello «impronte (non toccare)»: le tavole vanno rigenerate'); return; }
  const tokens = base.characters.split(' '), known = new Set(tokens);
  const layers = flat(pages, fieldsOf).filter(shown), changed = layers.filter((t: L) => !known.has(fingerprint(t.name, valueOf(t))));
  out.count = layers.filter((t: L) => t.type !== 'INSTANCE').length;
  out.texts = changed.filter((t: L) => t.type !== 'INSTANCE').map((t: L) => [nowName(t), valueOf(t)]);
  // Pose: la variante scelta e il personaggio del component set (in una battuta un altro personaggio vuol dire «parla lui»).
  // Regia: i component set «Regia / …» (descrizione «regia:…») danno piano, effetto, simbolo, tono, lato della battuta.
  out.poses = []; out.picks = [];
  for (const t of changed.filter((x: L) => x.type === 'INSTANCE')) {
    const m = await t.getMainComponentAsync(), set = m && m.parent && m.parent.type === 'COMPONENT_SET' ? m.parent : null, desc = set ? set.description : '';
    if (desc.startsWith('regia:')) out.picks.push([nowName(t), valueOf(t)]); else out.poses.push([nowName(t), valueOf(t), desc]);
  }
  // Voci spostate, duplicate o cancellate: lo stato sta nei livelli, così Annulla funziona.
  out.ops = orderOps(flat(pages, itemsOf), lengthsOf(tokens));
  const col = (await figma.variables.getLocalVariableCollectionsAsync()).find((c: L) => c.name === 'Tema · default');
  out.variables = {};
  if (col) for (const v of await figma.variables.getLocalVariablesAsync()) if (v.variableCollectionId === col.id) out.variables[v.name] = v.valuesByMode[col.modes[0].modeId];
  log.push(out.texts.length ? `Contenuti: ${out.texts.length} ${out.texts.length === 1 ? 'testo cambiato' : 'testi cambiati'}` : 'Contenuti: nessun testo cambiato');
  for (const [name, text] of out.texts.slice(0, 12)) log.push('   ' + name.replace(/^@/, '') + ' → ' + text.replace(/\n/g, ' ↵ ').slice(0, 60));
  if (out.texts.length > 12) log.push(`   … e altri ${out.texts.length - 12}`);
  if (out.poses.length) log.push(`Pose: ${out.poses.length} ${out.poses.length === 1 ? 'cambiata' : 'cambiate'}`);
  for (const [name, pose] of out.poses) log.push('   ' + name.replace(/^@/, '') + ' → ' + pose);
  if (out.picks.length) log.push(`Regia: ${out.picks.length} ${out.picks.length === 1 ? 'scelta cambiata' : 'scelte cambiate'}`);
  for (const [name, v] of out.picks) log.push('   ' + name.replace(/^@/, '') + ' → ' + v);
  if (out.ops.length) log.push(`Elenchi: ${out.ops.length} ${out.ops.length === 1 ? 'cambiato' : 'cambiati'}`);
  for (const o of out.ops) log.push(`   ↕ ${o.pointer.replace(/^@/, '')}: ${describe(o)}`);
}

// —— Mappa: lettura (la stessa funzione è nel plugin, tools/figma-plugin/code.ts) ——
// Un frame «Mappa · <città>» in coordinate della mappa del gioco: luoghi «luogo:<id>», percorsi «percorso:<id>» con
// «partenza», «arrivo», «a piedi verso», crediti «credito:<id>» e incontri «incontro:<id>». Di ogni segnaposto conta il centro
// del suo «punto». Crediti e incontri si rileggono come avanzamento (at) e scostamento rispetto al «tracciato».
const MAP_PREFIX = 'Mappa · ', MAP_BASE = 'impronte mappa (non toccare)';
const mr = (n: number, d: number) => Math.round(n * d) / d;
function readMap(f: L): L {
  const o = f.absoluteTransform;
  const centre = (n: L) => { const d = (n.type === 'GROUP' || n.type === 'FRAME') ? (n.findOne((c: L) => c.name === 'punto') || n) : n, b = d.absoluteBoundingBox; return { x: Math.round(b.x + b.width / 2 - o[0][2]), y: Math.round(b.y + b.height / 2 - o[1][2]) }; };
  const line = (v: L) => { const t = v.absoluteTransform, nums = (v.vectorPaths[0] ? v.vectorPaths[0].data : '').match(/-?\d*\.?\d+(e-?\d+)?/g) || [], out: L[] = [];
    for (let i = 0; i + 1 < nums.length; i += 2) { const x = +nums[i], y = +nums[i + 1]; out.push({ x: t[0][0] * x + t[0][1] * y + t[0][2] - o[0][2], y: t[1][0] * x + t[1][1] * y + t[1][2] - o[1][2] }); } return out; };
  const along = (p: L, path: L[]) => { let best: L = { d: Infinity, at: 0, lat: 0 };
    for (let i = 0; i < path.length - 1; i++) { const a = path[i], b = path[i + 1], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)), qx = a.x + dx * k, qy = a.y + dy * k, d = Math.hypot(p.x - qx, p.y - qy);
      if (d < best.d) best = { d, at: (i + k) / (path.length - 1), lat: ((p.x - a.x) * -dy + (p.y - a.y) * dx) / Math.sqrt(l2) }; }
    return best; };
  const lane = Number((f.name.match(/corsia (\d+(?:\.\d+)?)/) || [])[1] || 12);
  const out: L = { city: f.name.slice(MAP_PREFIX.length).split(' ')[0], landmarks: {}, routes: {} };
  for (const n of f.findAll((x: L) => x.name.startsWith('luogo:'))) out.landmarks[n.name.slice(6)] = centre(n);
  for (const r of f.children.filter((x: L) => x.name.startsWith('percorso:'))) {
    const track = r.findOne((x: L) => x.name === 'tracciato' && x.type === 'VECTOR'), path = track ? line(track) : [], q: L = {};
    const at = (n: L) => { const b = along(centre(n), path); return { at: mr(b.at, 1000), offset: mr(b.lat / lane, 100) }; };
    for (const k of ['partenza', 'arrivo', 'a piedi verso']) { const n = r.findOne((x: L) => x.name === k); if (n) q[k === 'a piedi verso' ? 'toward' : k === 'partenza' ? 'start' : 'end'] = centre(n); }
    q.pickups = {}; q.quests = {};
    if (path.length > 1) for (const n of r.findAll((x: L) => x.name.startsWith('credito:') || x.name.startsWith('incontro:'))) { const [kind, id] = n.name.split(':'); (kind === 'credito' ? q.pickups : q.quests)[id] = at(n); }
    out.routes[r.name.slice(9)] = q;
  }
  return out;
}

/** Le pagine del gioco: quelle fra il separatore «——— GIOCO …» e il separatore successivo. */
async function gamePages(): Promise<L[]> {
  const out: L[] = []; let on = false;
  for (const p of figma.root.children) { if (p.name.startsWith('———')) { on = /GIOCO/.test(p.name); continue; } if (on) { await p.loadAsync(); out.push(p); } }
  return out;
}
/** Una memoria nascosta del file («… (non toccare)»), in qualunque pagina del gioco: { page, node }. */
function hidden(pages: L[], name: string): L { for (const page of pages) { const node = page.children.find((c: L) => c.name === name && c.type === 'TEXT'); if (node) return { page, node }; } return null; }
/** I frame di primo livello di tutte le pagine del gioco (scene, filmati). */
const topFrames = (pages: L[]): L[] => flat(pages, (p: L) => p.children.filter((n: L) => n.type === 'FRAME'));
/** Le mappe e la loro impronta (quella della pagina in cui stanno). */
async function mapsWithBase(): Promise<L[]> {
  const out: L[] = [];
  for (const page of await gamePages()) {
    const frames = page.findAllWithCriteria({ types: ['FRAME'] }).filter((f: L) => f.name.startsWith(MAP_PREFIX));
    if (!frames.length) continue;
    const base = page.children.find((c: L) => c.name === MAP_BASE && c.type === 'TEXT');
    let BASE: L = {}; try { BASE = base && base.characters ? JSON.parse(base.characters) : {}; } catch { BASE = {}; }
    for (const f of frames) out.push({ page, frame: f, base: BASE });
  }
  return out;
}
const moved = (a: L, b: L) => !b || a.x !== b.x || a.y !== b.y;
const slid = (a: L, b: L) => !b || Math.abs(a.at - b.at) >= 0.002 || Math.abs(a.offset - b.offset) >= 0.02;
async function scanMaps(out: L, log: string[]) {
  out.maps = [];
  for (const { frame, base } of await mapsWithBase()) {
    const now = readMap(frame), was = base[now.city], m: L = { city: now.city, landmarks: {}, routes: {} }, lines: string[] = [];
    if (!was) { log.push(`✗ Mappa «${now.city}»: manca l'impronta (rigenerare la pagina con scripts/figma/map.figma.js)`); continue; }
    for (const [id, p] of Object.entries(now.landmarks) as [string, L][]) if (moved(p, was.landmarks[id])) { m.landmarks[id] = p; lines.push(`   luogo ${id} → ${p.x}, ${p.y}`); }
    for (const [id, r] of Object.entries(now.routes) as [string, L][]) {
      const w = was.routes[id] || {}, d: L = {};
      for (const k of ['start', 'end', 'toward']) if (r[k] && moved(r[k], w[k])) { d[k] = r[k]; lines.push(`   ${id} · ${k === 'start' ? 'partenza' : k === 'end' ? 'arrivo' : 'a piedi verso'} → ${r[k].x}, ${r[k].y}`); }
      for (const list of ['pickups', 'quests']) for (const [pid, a] of Object.entries(r[list] || {}) as [string, L][]) if (slid(a, (w[list] || {})[pid])) { (d[list] = d[list] || {})[pid] = a; lines.push(`   ${id} · ${list === 'pickups' ? 'credito' : 'incontro'} ${pid} → ${Math.round(a.at * 100)}%`); }
      if (Object.keys(d).length) m.routes[id] = d;
    }
    if (Object.keys(m.landmarks).length || Object.keys(m.routes).length) out.maps.push(m);
    log.push(lines.length ? `Mappa «${now.city}»: ${lines.length} ${lines.length === 1 ? 'spostamento' : 'spostamenti'}` : `Mappa «${now.city}»: niente spostato`);
    log.push(...lines.slice(0, 12));
  }
}
/** Dopo l'invio: l'impronta della mappa prende i valori inviati (ciò che è stato spostato dopo resta da inviare). */
async function realignMaps(maps: L[]) {
  for (const { page, base } of await mapsWithBase()) {
    let touched = false;
    for (const m of maps) {
      const b = base[m.city]; if (!b) continue; touched = true;
      Object.assign(b.landmarks, m.landmarks || {});
      for (const [id, r] of Object.entries(m.routes || {}) as [string, L][]) { const w = b.routes[id] = b.routes[id] || { pickups: {}, quests: {} }; for (const k of ['start', 'end', 'toward']) if (r[k]) w[k] = r[k]; for (const l of ['pickups', 'quests']) Object.assign(w[l] = w[l] || {}, r[l] || {}); }
    }
    if (touched) await hiddenText(page, MAP_BASE, JSON.stringify(base));
  }
}

/** Dove sta un'immagine di proporzioni `ratio` adattata dentro un riquadro (se `ratio` è 0 è il riquadro stesso). */
const fitted = (x: number, y: number, w: number, h: number, ratio: number): number[] => { if (!ratio) return [x, y, w, h]; const fh = Math.min(h, w / ratio), fw = fh * ratio; return [x + (w - fw) / 2, y + (h - fh) / 2, fw, fh]; };
/** Proporzioni vere dell'immagine di una variante (larghezza / altezza); 0 se non si riesce a leggerle. */
async function aspectOf(component: L): Promise<number> {
  try { const paint = component.fills.find((p: L) => p.type === 'IMAGE'), image = figma.getImageByHash(paint.imageHash); if (!image) return 0; const size = await image.getSizeAsync(); return size.width / size.height; } catch { return 0; }
}

async function scanScenes(out: L, log: string[]) {
  const pages = await gamePages(), frames = topFrames(pages), found = hidden(pages, SCENE_BASE), base = found && found.node;
  if (!base || base.type !== 'TEXT') { log.push('✗ Scene: manca il livello «impronte scene (non toccare)»'); return; }
  const BASE = JSON.parse(base.characters); out.scenes = [];
  for (const [title, scene] of Object.entries(BASE) as [string, L][]) {
    const f = frames.find((n: L) => n.name === title);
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
  const all: L = {};
  for (const f of topFrames(await gamePages())) {
    if (!f.name.startsWith('Motion · ')) continue;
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
  const found = hidden(await gamePages(), MOTION_BASE), base = found && found.node, BASE = base && base.type === 'TEXT' ? JSON.parse(base.characters) : null, all = await readMotions();
  out.motions = [];
  for (const [title, m] of Object.entries(all) as [string, L][]) if (!BASE || JSON.stringify(BASE[title]) !== JSON.stringify(m)) out.motions.push({ title, d: m.d, nodes: m.nodes, captions: m.captions });
  if (!BASE) log.push(`Filmati: ${out.motions.length} letti (manca il confronto: le differenze le calcola il gioco)`);
  else { log.push(out.motions.length ? `Filmati: ${out.motions.length} con tempi o sottotitoli cambiati` : 'Filmati: nessun tempo cambiato'); for (const m of out.motions) log.push('   ' + m.title); }
}

const countOf = (d: L): number => (d.texts || []).length + (d.poses || []).length + (d.picks || []).length + (d.ops || []).length + (d.scenes || []).length + (d.motions || []).length + (d.maps || []).reduce((n: number, m: L) => n + Object.keys(m.landmarks || {}).length + Object.keys(m.routes || {}).length, 0);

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
  const pages = await gamePages(), found = hidden(pages, CONTENT_BASE), base = found && found.node;
  if (base && base.type === 'TEXT' && ((dump.texts || []).length || (dump.poses || []).length || (dump.picks || []).length || (dump.ops || []).length)) {
    const tokens = base.characters.split(' '), known = new Set(tokens), sent = new Map<string, string>([...(dump.texts || []), ...(dump.poses || []).map((p: L) => [p[0], p[1]]), ...(dump.picks || [])]);
    const fields = flat(pages, fieldsOf).filter(shown), items = flat(pages, itemsOf), next = new Map<L, string>();
    for (const n of [...items.filter(shown), ...fields]) next.set(n, nowName(n));
    const fps: string[] = [], lens = new Map<string, number>();
    for (const t of fields) { const now = next.get(t)!, v = sent.has(now) ? sent.get(now) : known.has(fingerprint(t.name, valueOf(t))) ? valueOf(t) : undefined; if (v !== undefined) fps.push(fingerprint(now, v)); }
    for (const g of items.filter(shown)) { const k = listName(next.get(g)!); lens.set(k, (lens.get(k) || 0) + 1); }
    for (const [n, name] of next) if (n.name !== name) n.name = name;
    for (const g of items) if (!g.removed && !g.visible) g.remove(); // voci nascoste: tolte anche nel gioco
    await hiddenText(found.page, CONTENT_BASE, [...fps, ...Array.from(lens, ([k, n]) => `len:${k}=${n}`)].join(' '));
  }
  const all = await gamePages(), sbf = hidden(all, SCENE_BASE), mbf = hidden(all, MOTION_BASE);
  if (sbf && (dump.scenes || []).length) {
    const BASE = JSON.parse(sbf.node.characters), AT: L = { x: 0, y: 1, width: 2, height: 3, rotation: 4, opacity: 5 };
    for (const s of dump.scenes) for (const scene of Object.values(BASE) as L[]) if (scene.id === s.layout) for (const b of Object.values(scene.els) as L[]) if (b.id === s.element) {
      for (const [k, v] of Object.entries(s.set) as [string, L][]) { if (k === 'text') b.text = v; else if (k === 'assetId') b.asset = v; else if (k in AT) b.el[AT[k]] = v; }
      if (s.fig) b.fig = s.fig;
    }
    await hiddenText(sbf.page, SCENE_BASE, JSON.stringify(BASE));
  }
  if ((dump.motions || []).length) {
    const BASE = mbf && mbf.node.characters ? JSON.parse(mbf.node.characters) : {};
    for (const m of dump.motions) BASE[m.title] = { d: m.d, nodes: m.nodes, captions: m.captions };
    await hiddenText(mbf ? mbf.page : (sbf ? sbf.page : all[0]), MOTION_BASE, JSON.stringify(BASE));
  }
  if ((dump.maps || []).length) await realignMaps(dump.maps);
  await hiddenText(await pageNamed('Inizia qui'), PACKAGE, '');
}

async function setStatus(text: string) {
  const page = await pageNamed('Inizia qui');
  let t: L = page.children.find((c: L) => c.name === STATUS && c.type === 'TEXT');
  // Usa il font che il testo ha già (sulle tavole è un font del gioco): se qui non c'è, lo stato resta com'era.
  if (t) { try { for (const seg of t.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(seg.fontName); } catch { return; } }
  else await figma.loadFontAsync({ family: 'Inter', style: 'Bold' });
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
  await scanMaps(out, log);
  return { dump: out, log };
}

// —— Pannello ——
const PANEL_WIDTH = 340, SITE = 'https://xmas26.zatteo.workers.dev';
let last: L = null;
figma.showUI(__html__, { width: PANEL_WIDTH, height: 260 });
try { figma.root.setRelaunchData({ 'a259b712-9ddb-48f9-9a0f-3e57c21e3b11': 'Controlla che cosa è cambiato e invialo al gioco' }); } catch { /* file in sola lettura */ }

const stamp = () => new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
// Il nome di chi invia: serve il permesso «currentuser», che il manifest di questo plugin non ha (e non si può aggiungere da qui).
const who = () => { try { return figma.currentUser && figma.currentUser.name ? figma.currentUser.name : 'qualcuno'; } catch { return 'qualcuno in Figma'; } };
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

// —— Font del gioco ——
// Sulle tavole valgono i font del gioco: Pricedown per i titoli, GTA Art Deco per il resto. Sono font installati sul computer
// di chi apre il file, per questo li applica il plugin (gira lì) e non un agente da remoto.
// Le variabili «fonts/…» del tema (a cui sono agganciate le schermate e gli stili «Gioco/…») prendono la famiglia giusta;
// poi ogni testo che ha ancora Inter o Anton, o uno stile che la nuova famiglia non ha, passa al font del gioco.
const NOT_GAME = /^(Cast|Grafiche|Foto sorgente|Menu console|Backup)$/;
const OLD_FONT = /^(Inter|Anton)$/;
// Le scene sono frame di primo livello grandi quanto lo schermo del gioco (1920 × 1080).
const inScene = (n: L) => { let top = n; while (top.parent && top.parent.type !== 'PAGE') top = top.parent; return top !== n && top.type === 'FRAME' && top.width === 1920 && top.height === 1080 && top.layoutMode === 'NONE'; };
const insideInstance = (n: L) => { for (let p = n.parent; p && p.type !== 'PAGE'; p = p.parent) if (p.type === 'INSTANCE') return true; return false; };
async function applyGameFonts() {
  const all = (await figma.listAvailableFontsAsync()).map((f: L) => f.fontName);
  const price = all.filter((f: L) => /pricedown/i.test(f.family)), deco = all.filter((f: L) => /art\s*deco/i.test(f.family));
  const missing = [price.length ? '' : 'Pricedown', deco.length ? '' : 'GTA Art Deco'].filter(Boolean);
  if (missing.length) throw new Error(`Su questo computer manca ${missing.join(' e ')}: installalo (cartella «font» del progetto) e riapri Figma`);
  const pick = (list: L[], strong: boolean) => list.find((f: L) => (strong ? /black|heavy|bold|medium/i : /regular|book|normal/i).test(f.style)) || list[0];
  const TITLE = pick(price, true), BODY = pick(deco, false), STRONG = pick(deco, true);
  for (const f of [...price, ...deco]) await figma.loadFontAsync(f); // tutti gli stili: le variabili li possono chiedere
  const has = (f: L) => all.some((x: L) => x.family === f.family && x.style === f.style);
  const strong = (style: string) => /bold|semi|black|medium|heavy/i.test(style);
  // Il font giusto per un pezzo di testo: titoli in Pricedown, il resto in GTA Art Deco (forte o normale come prima).
  const target = (name: string, f: L, size: number) => {
    if (f.family === TITLE.family) return TITLE;
    if (f.family === BODY.family) return strong(f.style) ? STRONG : BODY;
    return f.family === 'Anton' || size >= 56 || /^(Titolo|Varco · accesso)/.test(name) ? TITLE : strong(f.style) ? STRONG : BODY;
  };
  const wrong = (f: L) => OLD_FONT.test(f.family) || ((f.family === TITLE.family || f.family === BODY.family) && !has(f));
  let vars = 0, styles = 0, texts = 0, skipped = 0;
  // Figma cambia una variabile di font solo se i font di tutti i testi agganciati sono caricati: prima si caricano tutti quelli in uso.
  const pages = figma.root.children.filter((p: L) => !NOT_GAME.test(p.name) && !p.name.startsWith('———'));
  const loaded = new Set<string>(), failed = new Set<string>();
  const load = async (f: L) => { const k = f.family + ' ' + f.style; if (loaded.has(k) || failed.has(k)) return; try { await figma.loadFontAsync(f); loaded.add(k); } catch { failed.add(k); } };
  for (const page of pages) { await page.loadAsync(); for (const t of page.findAllWithCriteria({ types: ['TEXT'] }) as L[]) for (const g of t.getStyledTextSegments(['fontName'])) await load(g.fontName); }
  const col = (await figma.variables.getLocalVariableCollectionsAsync()).find((c: L) => c.name === 'Tema · default');
  const problems: string[] = [];
  if (col) for (const id of col.variableIds) {
    const v = await figma.variables.getVariableByIdAsync(id), fam = !v ? '' : v.name === 'fonts/display' ? TITLE.family : /^fonts\/(heading|body)$/.test(v.name) ? BODY.family : '';
    if (v && fam) for (const m of col.modes) if (v.valuesByMode[m.modeId] !== fam) { try { v.setValueForMode(m.modeId, fam); vars++; } catch { problems.push(v.name); } }
  }
  for (const s of await figma.getLocalTextStylesAsync()) if (wrong(s.fontName)) { s.fontName = target(s.name.replace(/^.*\//, ''), s.fontName, /Display|Titolo tavola/.test(s.name) ? 99 : 0); styles++; }
  for (const page of pages) {
    for (const t of page.findAllWithCriteria({ types: ['TEXT'] }) as L[]) {
      if (t.name.endsWith('(non toccare)')) continue; // memorie nascoste del file
      const segs = t.getStyledTextSegments(['fontName', 'fontSize']);
      if (!segs.some((g: L) => wrong(g.fontName))) continue;
      if (insideInstance(t)) { skipped++; continue; } // cambia nel component, non nell'istanza
      // Font non installato qui: si tocca solo se è uno stile mancante di una famiglia del gioco (es. Pricedown Regular quando
      // c'è solo Pricedown Black), che passa allo stile che c'è. Gli altri (Courier New, firme…) restano com'erano.
      const missingHere = segs.filter((g: L) => failed.has(g.fontName.family + ' ' + g.fontName.style));
      if (missingHere.some((g: L) => g.fontName.family !== TITLE.family && g.fontName.family !== BODY.family)) { skipped++; continue; }
      try {
        // Nelle scene conta la larghezza (il gioco la conosce): il testo va a capo invece di allargarsi.
        if (!missingHere.length && inScene(t) && t.textAutoResize === 'WIDTH_AND_HEIGHT') t.textAutoResize = 'HEIGHT';
        for (const g of segs) if (wrong(g.fontName)) t.setRangeFontName(g.start, g.end, target(t.name, g.fontName, g.fontSize));
        texts++;
      } catch { skipped++; }
    }
  }
  return { vars, styles, texts, skipped, title: TITLE.family + ' ' + TITLE.style, body: BODY.family, missing: Array.from(failed), problems };
}

figma.ui.onmessage = async (message: L) => {
  try {
    if (message.type === 'fonts') {
      figma.ui.postMessage({ type: 'busy', text: 'Applico i font del gioco…' });
      const r = await applyGameFonts();
      figma.ui.postMessage({ type: 'note', text: r.texts || r.styles || r.vars ? `Font del gioco su ${r.texts} testi, ${r.styles} stili e ${r.vars} variabili (${r.title} · ${r.body})${r.skipped ? ` · ${r.skipped} lasciati com'erano (dentro istanze o con font non installati)` : ''}${r.missing.length ? ` · font mancanti su questo computer: ${r.missing.join(', ')}` : ''}${r.problems.length ? ` · variabili non cambiate: ${r.problems.join(', ')}` : ''}` : 'Già tutto nei font del gioco' });
      return;
    }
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
