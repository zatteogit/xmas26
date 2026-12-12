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
const fieldsOf = (page: L): L[] => [...page.findAllWithCriteria({ types: FIELD }).filter((t: L) => POINTER.test(t.name)), ...page.findAllWithCriteria({ types: ['FRAME'] }).filter((f: L) => f.name === SEQUENCE), ...flat(itemsOf(page), vignetteFields)];
/**
 * La vignetta di una battuta è un'istanza del componente «Vignetta» (livello «vignetta» nella voce): piano e lato sono le sue
 * varianti, la posa è l'istanza «chi parla», effetto, simbolo e tono sono le istanze annidate «effetto», «simbolo», «fumetto».
 * Diventano campi «finti» con gli stessi nomi delle vecchie tendine (…lines.N.shot, .side, .fx, .emote, .tone, .pose): impronte,
 * rientro e gioco non cambiano. `parent` è l'istanza, così il nome si ricalcola quando la voce si sposta.
 */
const VIGNETTE_FIELDS: [string, string, string][] = [['shot', '', 'Piano'], ['side', '', 'Lato'], ['fx', 'effetto', 'Effetto'], ['emote', 'simbolo', 'Simbolo'], ['tone', 'fumetto', 'Tono']];
const variantProp = (n: L, prop: string) => { const ps = (n && n.componentProperties) || {}; const v = ps[prop]; return v && v.type === 'VARIANT' ? String(v.value) : null; };
// Una scelta («…options.N») ha due vignette in colonna: «vignetta» (chi gioca dice la scelta: dà la posa) e «vignetta risposta»
// (il personaggio risponde: dà replyPose). Piano, lato, effetto, simbolo e tono valgono solo per le battute.
const isOption = (V: L) => /\.options\.\d+$/.test(V.name);
function vignetteFields(V: L): L[] {
  const inst = vignetteOf(V); if (!inst) return [];
  const out: L[] = [], kid = (name: string) => inst.children.find((n: L) => n.type === 'INSTANCE' && n.name === name);
  const fake = (at: L, key: string, value: string, main: () => Promise<L>) => ({ type: 'INSTANCE', visible: true, parent: at, name: V.name + '.' + key, componentProperties: { v: { type: 'VARIANT', value } }, getMainComponentAsync: main });
  if (!isOption(V)) for (const [key, layer, prop] of VIGNETTE_FIELDS) {
    const v = variantProp(layer ? kid(layer) : inst, prop);
    if (v !== null) out.push(fake(inst, key, v, async () => ({ parent: { type: 'COMPONENT_SET', description: 'regia:' + key } })));
  }
  const speakerOf = (at: L) => boundTo(at, 'Chi parla')[0];
  const poses: [L, string][] = [[inst, 'pose']], answer = isOption(V) ? vignetteOf(V, 'vignetta risposta') : null;
  if (answer) poses.push([answer, 'replyPose']);
  for (const [at, key] of poses) { const pose = speakerOf(at), pv = pose && valueOf(pose); if (pv) out.push(fake(at, key, pv, () => pose.getMainComponentAsync())); }
  return out;
}
/**
 * I livelli di un'istanza legati a una proprietà di scambio («Chi parla», «Sfondo»…). Si cercano così e non per nome, perché
 * Figma, quando si scambia un'istanza, può rinominare il livello col nome del nuovo componente.
 */
function boundTo(inst: L, prop: string): L[] {
  const out: L[] = [], walk = (n: L) => { for (const c of n.children || []) { if (c.type !== 'INSTANCE' && !('children' in c)) continue; const ref = c.componentPropertyReferences; if (c.type === 'INSTANCE' && ref && ref.mainComponent && ref.mainComponent.split('#')[0] === prop) out.push(c); else if (c.type !== 'INSTANCE') walk(c); } };
  walk(inst); return out;
}
/** Il livello «vignetta» (o `name`) di una voce, dentro una sua «anteprima…», se la battuta usa il componente Vignetta. */
function vignetteOf(V: L, name = 'vignetta'): L {
  // Può stare in un frame impaginato (nelle scelte: «scelta → risposta»), ma non dentro un'altra voce (le scelte di una battuta).
  const look = (n: L): L => { for (const c of n.children || []) { if (c.type === 'INSTANCE') { if (c.name === name && n.name.startsWith('anteprima')) return c; continue; } if (c.type === 'FRAME' && !isItem(c)) { const f = look(c); if (f) return f; } } return null; };
  return V.children ? look(V) : null;
}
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
/** Centro del «punto» di un segnaposto, in coordinate della mappa `f`. */
const mapCentre = (f: L, n: L) => { const o = f.absoluteTransform, d = (n.type === 'GROUP' || n.type === 'FRAME') ? (n.findOne((c: L) => c.name === 'punto') || n) : n, b = d.absoluteBoundingBox; return { x: Math.round(b.x + b.width / 2 - o[0][2]), y: Math.round(b.y + b.height / 2 - o[1][2]) }; };
/** I punti di un vettore (il «tracciato») in coordinate della mappa `f`. */
const mapLine = (f: L, v: L) => { const o = f.absoluteTransform, t = v.absoluteTransform, nums = (v.vectorPaths[0] ? v.vectorPaths[0].data : '').match(/-?\d*\.?\d+(e-?\d+)?/g) || [], out: L[] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) { const x = +nums[i], y = +nums[i + 1]; out.push({ x: t[0][0] * x + t[0][1] * y + t[0][2] - o[0][2], y: t[1][0] * x + t[1][1] * y + t[1][2] - o[1][2] }); } return out; };
/** Avanzamento (0–1, in campioni) e scostamento laterale di un punto rispetto a un tracciato. */
const alongPath = (p: L, path: L[]) => { let best: L = { d: Infinity, at: 0, lat: 0 };
  for (let i = 0; i < path.length - 1; i++) { const a = path[i], b = path[i + 1], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)), qx = a.x + dx * k, qy = a.y + dy * k, d = Math.hypot(p.x - qx, p.y - qy);
    if (d < best.d) best = { d, at: (i + k) / (path.length - 1), lat: ((p.x - a.x) * -dy + (p.y - a.y) * dx) / Math.sqrt(l2) }; }
  return best; };
const laneOf = (f: L) => Number((f.name.match(/corsia (\d+(?:\.\d+)?)/) || [])[1] || 12);
const cityOf = (f: L) => f.name.slice(MAP_PREFIX.length).split(' ')[0];
function readMap(f: L): L {
  const centre = (n: L) => mapCentre(f, n), line = (v: L) => mapLine(f, v), along = alongPath;
  const lane = laneOf(f);
  const out: L = { city: cityOf(f), landmarks: {}, routes: {} };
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
/**
 * Le «schermate» di tutte le pagine del gioco (scene, filmati, modelli, schede): i frame sulla tela o dentro contenitori in
 * autolayout (la pagina di una tappa è un frame in autolayout con una riga per passo). Non lo sono i frame dentro una scena,
 * dentro un'istanza o dentro una voce di un elenco (le anteprime delle vignette).
 */
const isScreen = (f: L) => { for (let x = f.parent; x && x.type !== 'PAGE'; x = x.parent) if (x.type === 'INSTANCE' || x.type === 'COMPONENT' || (x.type === 'FRAME' && (x.layoutMode === 'NONE' || isItem(x)))) return false; return true; };
// Anche un componente può essere una schermata: il «master» di una scena di dialogo (fondale e comparse) è un componente, perché le vignette lo usano come sfondo.
const topFrames = (pages: L[]): L[] => flat(pages, (p: L) => p.findAllWithCriteria({ types: ['FRAME', 'COMPONENT'] }).filter((f: L) => isScreen(f) && !(f.type === 'COMPONENT' && f.parent.type === 'COMPONENT_SET')));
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
      if (c.type === 'TEXT') { // l'altezza del testo in Figma di solito è automatica: conta il bordo alto (nei modelli il riquadro è fisso: conta anche l'altezza)
        const fixed = c.textAutoResize === 'NONE' && b.size !== undefined, dh = fixed ? h1 - h0 : 0;
        if (moved || Math.abs(w1 - w0) > 0.5 || Math.abs(dh) > 0.5) { set.x = Math.round(ex + (x1 - x0) + ax * (w1 - w0)); set.y = Math.round(ey + (y1 - y0) + ay * dh); }
        if (Math.abs(w1 - w0) > 0.5) set.width = Math.round(ew + (w1 - w0));
        if (Math.abs(dh) > 0.5) set.height = Math.round(eh + dh);
        if (b.size !== undefined && typeof c.fontSize === 'number' && Math.abs(c.fontSize - b.size) > 0.5) set.fontSize = Math.round(c.fontSize);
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
      for (const [k, v] of Object.entries(s.set) as [string, L][]) { if (k === 'text') b.text = v; else if (k === 'assetId') b.asset = v; else if (k === 'fontSize') b.size = v; else if (k in AT) b.el[AT[k]] = v; }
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

// —— Strade: la strada che il gioco guida davvero ——
// Stessa ricerca di src/gameplay/eurRoads.ts (eurDirections) e stesso campionamento di src/gameplay/route.ts (sampleRoute):
// tests/unit/pluginRoads.test.ts controlla che diano gli stessi punti. Le strade sono il rilievo vettoriale del repo (pubblico).
// Coordinate: quelle della mappa del gioco (1 unità = 1 px del frame «Mappa · …»).
const ROAD_WIDTHS: L = { majorScale: 1.09, majorMin: 10.8, minorScale: 1.15, minorMin: 5.9 }; // = CITY_DEFAULTS.roads (schemas)
const clampN = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
function roadNet(roads: L[], widths: L): L {
  const arcs: L[] = [], exits = new Map<string, L[]>();
  for (const [w0, pts, major, , , forward, backward, middle, shared] of roads) {
    const width = Math.max(major ? widths.majorMin : widths.minorMin, w0 * (major ? widths.majorScale : widths.minorScale));
    const points: L[] = []; for (let i = 0; i + 1 < pts.length; i += 2) points.push({ x: pts[i], y: pts[i + 1] });
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length < .03) continue;
      const dx = (b.x - a.x) / length, dy = (b.y - a.y) / length, segment = { length, shared }, total = forward + backward + middle;
      // mezzeria della corsia più a destra, come nel gioco
      const offset = shared ? width * .17 : width * (.5 - .5 / total);
      const add = (from: L, to: L, dir: number, lanes: number) => {
        if (!lanes) return;
        const arc = { segment, from, to, dx: dx * dir, dy: dy * dir, offset }, k = from.x + ':' + from.y, list = exits.get(k);
        arcs.push(arc); if (list) list.push(arc); else exits.set(k, [arc]);
      };
      add(a, b, 1, forward); add(b, a, -1, backward);
    }
  }
  return { arcs, exits };
}
const nodeKeyOf = (p: L) => p.x + ':' + p.y;
const closestArcs = (net: L, p: L) => net.arcs.map((arc: L) => {
  const d = clampN((p.x - arc.from.x) * arc.dx + (p.y - arc.from.y) * arc.dy, 0, arc.segment.length);
  return { arc, d, distance: Math.hypot(p.x - arc.from.x - d * arc.dx, p.y - arc.from.y - d * arc.dy) };
}).sort((a: L, b: L) => a.distance - b.distance);
const arcPoint = (arc: L, at: number) => ({ x: arc.from.x + arc.dx * at - arc.dy * arc.offset, y: arc.from.y + arc.dy * at + arc.dx * arc.offset });
function sampleRoute(points: L[], steps: number, corner: number): L[] {
  if (points.length < 2) return points;
  const raw: L[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1], b = points[i], c = points[i + 1];
    const la = Math.hypot(b.x - a.x, b.y - a.y) || 1, lc = Math.hypot(c.x - b.x, c.y - b.y) || 1, r = Math.min(corner, la / 2, lc / 2);
    const p1 = { x: b.x + ((a.x - b.x) / la) * r, y: b.y + ((a.y - b.y) / la) * r }, p2 = { x: b.x + ((c.x - b.x) / lc) * r, y: b.y + ((c.y - b.y) / lc) * r };
    for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; raw.push({ x: u * u * p1.x + 2 * u * t * b.x + t * t * p2.x, y: u * u * p1.y + 2 * u * t * b.y + t * t * p2.y }); }
  }
  raw.push(points[points.length - 1]);
  const len = [0]; for (let i = 1; i < raw.length; i++) len.push(len[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y));
  const total = len[len.length - 1], out: L[] = []; let j = 0;
  for (let i = 0; i <= steps; i++) {
    const d = (i / steps) * total; while (j < len.length - 2 && len[j + 1] < d) j++;
    const k = (d - len[j]) / Math.max(1e-6, len[j + 1] - len[j]);
    out.push({ x: raw[j].x + (raw[j + 1].x - raw[j].x) * k, y: raw[j].y + (raw[j + 1].y - raw[j].y) * k });
  }
  return out;
}
function stitchArcs(path: L[], first: number, last: number): L[] {
  const raw: L[] = [];
  for (let i = 0; i < path.length; i++) {
    const arc = path[i], a = i === 0 ? first : 0, b = i === path.length - 1 ? last : arc.segment.length, inset = Math.min(2.6, (b - a) * .28);
    if (i === 0) raw.push(arcPoint(arc, a));
    if (b - a > .1) raw.push(arcPoint(arc, a + inset), arcPoint(arc, b - inset));
    if (i === path.length - 1) raw.push(arcPoint(arc, b));
  }
  const sparse = raw.filter((p, i) => i === 0 || Math.hypot(raw[i - 1].x - p.x, raw[i - 1].y - p.y) > .04);
  const approx = sparse.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - sparse[i].x, p.y - sparse[i].y), 0);
  return sampleRoute(sparse, Math.ceil(clampN(approx * 1.35, 40, 1200)), 1.9);
}
function directedPath(net: L, start: L, goal: L): L[] | undefined {
  if (start === goal) return [start];
  const target = nodeKeyOf(goal.from), first = nodeKeyOf(start.to), cost = new Map<string, number>([[first, 0]]), cameFrom = new Map<string, L>(), open = new Set([first]);
  while (open.size) {
    let candidate = '', best = Infinity;
    open.forEach((p) => { const c = cost.get(p)!; if (c < best) { best = c; candidate = p; } });
    if (candidate === target) {
      const path = [goal];
      for (let u = target; u !== first;) { const arc = cameFrom.get(u)!; path.push(arc); u = nodeKeyOf(arc.from); }
      return [start, ...path.reverse()];
    }
    open.delete(candidate);
    for (const arc of net.exits.get(candidate) || []) {
      if (nodeKeyOf(arc.to) === nodeKeyOf(start.from) && candidate === first) continue;
      const next = nodeKeyOf(arc.to), after = best + arc.segment.length + (arc.segment.shared ? 2 : 0);
      if (after >= (cost.has(next) ? cost.get(next)! : Infinity)) continue;
      cost.set(next, after); cameFrom.set(next, arc); open.add(next);
    }
  }
  return undefined;
}
/** La strada fra due punti, percorsa nel verso giusto: i punti del gioco (campioni a passo costante), o null se non c'è. */
function roadDirections(net: L, from: L, to: L): L[] | null {
  const starts = closestArcs(net, from).filter((x: L) => x.distance < 10).slice(0, 4), ends = closestArcs(net, to).filter((x: L) => x.distance < 12).slice(0, 5);
  let trip: L = null;
  for (const s of starts) for (const e of ends) {
    if (s.arc === e.arc && s.d >= e.d) continue;
    const path = directedPath(net, s.arc, e.arc); if (!path) continue;
    const points = stitchArcs(path, s.d, e.d), length = points.slice(1).reduce((n: number, p: L, i: number) => n + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0);
    if (points.length > 1 && (!trip || length < trip.length)) trip = { points, length };
  }
  return trip ? trip.points : null;
}
/** Come scripts/figma/map-data.ts: un punto ogni `stride` campioni (l'avanzamento resta proporzionale a quello del gioco). */
function thinRoute(path: L[]): L[] {
  const stride = Math.max(1, Math.ceil((path.length - 1) / 160)), thin: L[] = [];
  for (let i = 0; i < path.length - 1; i += stride) thin.push({ x: r1(path[i].x), y: r1(path[i].y) });
  const tail = path[path.length - 1]; thin.push({ x: r1(tail.x), y: r1(tail.y) });
  return thin;
}
const poseOnRoute = (s: L[], p: number, lateral: number) => {
  const f = clampN(p, 0, 1) * (s.length - 1), i = Math.min(s.length - 2, Math.floor(f)), k = f - i, a = s[i], b = s[i + 1], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
  return { x: a.x + dx * k + (-dy / l) * lateral, y: a.y + dy * k + (dx / l) * lateral };
};
// —— fine strade ——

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

// —— Dal repo del gioco (pubblico, senza credenziali) ——
// Il sito scrive i contenuti sul ramo di wrangler.jsonc (GITHUB_BRANCH); se non c'è più, si legge main.
const REPO = 'zatteogit/xmas26';
const REPO_BRANCHES = ['claude/friendly-fermat-1u5iy8', 'main'];
async function getJson(url: string): Promise<L> { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} su ${url}`); return r.json(); }
/** L'ultima versione del repo: ramo e commit (con il commit i file non arrivano da una copia vecchia). */
async function repoHead(): Promise<L> {
  let last = '';
  for (const branch of REPO_BRANCHES) { try { const c = await getJson(`https://api.github.com/repos/${REPO}/commits/${encodeURIComponent(branch)}`); return { branch, sha: c.sha }; } catch (e) { last = e instanceof Error ? e.message : String(e); } }
  throw new Error(`Non raggiungo GitHub (${last}). Serve la rete: il resto del plugin funziona lo stesso.`);
}
const rawUrl = (sha: string, path: string) => `https://raw.githubusercontent.com/${REPO}/${sha}/${path}`;

// —— Strade: dal repo, tenute sul computer di chi usa il plugin ——
let NET: L = null;
async function roads(): Promise<L> {
  if (NET) return NET;
  let saved: L = null; try { saved = await figma.clientStorage.getAsync('strade-eur-v1'); } catch { saved = null; }
  if (!saved) {
    const head = await repoHead(), geo = await getJson(rawUrl(head.sha, 'assets/sorgenti-gioco/eur-vettoriale.json'));
    let city: L = {}; try { city = await getJson(rawUrl(head.sha, 'content/cities/eur.json')); } catch { city = {}; }
    saved = { roads: geo.roads, widths: Object.assign({}, ROAD_WIDTHS, city.roads || {}) };
    try { await figma.clientStorage.setAsync('strade-eur-v1', saved); } catch { /* spazio finito: si riscarica la prossima volta */ }
  }
  NET = roadNet(saved.roads, saved.widths);
  return NET;
}
/**
 * Ridisegna il «tracciato» dei percorsi la cui partenza o il cui arrivo sono stati spostati: è la strada che il gioco guiderà.
 * Crediti e sfide restano allo stesso avanzamento e dallo stesso lato, come nel gioco. Torna quanti percorsi ha ridisegnato.
 */
async function redrawRoutes(log: string[]): Promise<number> {
  let n = 0;
  for (const { frame, base } of await mapsWithBase()) {
    const city = cityOf(frame);
    if (city !== 'eur') continue; // le strade vere ci sono solo per l'EUR
    for (const r of frame.children.filter((x: L) => x.name.startsWith('percorso:'))) {
      const id = r.name.slice(9), track = r.findOne((x: L) => x.name === 'tracciato' && x.type === 'VECTOR'), s = r.findOne((x: L) => x.name === 'partenza'), e = r.findOne((x: L) => x.name === 'arrivo');
      if (!track || !s || !e) continue;
      const start = mapCentre(frame, s), end = mapCentre(frame, e);
      let ref: L = null; try { ref = JSON.parse(track.getSharedPluginData('gigigta', 'ends') || 'null'); } catch { ref = null; }
      ref = ref || (base[city] && base[city].routes[id]) || {};
      if (ref.start && ref.end && !moved(start, ref.start) && !moved(end, ref.end)) continue;
      const points = roadDirections(await roads(), start, end);
      if (!points) { log.push(`⚠ ${id}: partenza o arrivo troppo lontani da una strada (avvicinali al bordo di una via)`); continue; }
      const old = mapLine(frame, track), marks = r.findAll((x: L) => x.name.startsWith('credito:') || x.name.startsWith('incontro:')).map((m: L) => { const a = alongPath(mapCentre(frame, m), old); return { m, at: a.at, lat: a.lat }; });
      const thin = thinRoute(points), o = r.absoluteTransform, fo = frame.absoluteTransform, ox = o[0][2] - fo[0][2], oy = o[1][2] - fo[1][2];
      track.relativeTransform = [[1, 0, 0], [0, 1, 0]];
      track.vectorPaths = [{ windingRule: 'NONE', data: thin.map((p: L, k: number) => `${k ? 'L' : 'M'} ${r1(p.x - ox)} ${r1(p.y - oy)}`).join(' ') }];
      for (const { m, at, lat } of marks) { const p = poseOnRoute(thin, at, lat), c = mapCentre(frame, m); m.x += p.x - c.x; m.y += p.y - c.y; }
      track.setSharedPluginData('gigigta', 'ends', JSON.stringify({ start, end }));
      n++; log.push(`Strada ricalcolata: ${id}`);
    }
  }
  return n;
}
/** Mentre il pannello è aperto: appena si lascia una partenza o un arrivo, la strada si ridisegna. */
let watched: L = null, redrawTimer: L = 0;
const isEnd = (n: L) => { for (let x = n, i = 0; x && i < 3; x = x.parent, i++) if (x.name === 'partenza' || x.name === 'arrivo') return true; return false; };
// —— Schede con un personaggio (es. il selettore degli sfidanti): il testo «nome» accanto all'istanza segue il personaggio ——
const PERSON = /^Personaggio \/ /;
/** Rimette il nome del personaggio nel testo «nome» delle schede le cui istanze sono state scambiate. Torna quanti ne ha cambiati. */
async function syncNames(nodes: L[]): Promise<number> {
  let n = 0;
  for (const inst of nodes) {
    if (!inst || inst.removed || inst.type !== 'INSTANCE' || !POINTER.test(inst.name) || !inst.parent) continue;
    const label = inst.parent.children.find((c: L) => c.type === 'TEXT' && c.name === 'nome'); if (!label) continue;
    const m = await inst.getMainComponentAsync(), set = m && m.parent && m.parent.type === 'COMPONENT_SET' ? m.parent : null;
    if (!set || !PERSON.test(set.name)) continue;
    const name = set.name.replace(PERSON, '');
    if (label.characters === name) continue;
    try { for (const seg of label.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(seg.fontName); label.characters = name; n++; } catch { /* font non installato qui */ }
  }
  return n;
}
const namedCards = () => flat(figma.currentPage.findAllWithCriteria({ types: ['TEXT'] }).filter((t: L) => t.name === 'nome' && t.parent), (t: L) => t.parent.children.filter((c: L) => c.type === 'INSTANCE'));
// —— Interfaccia del gioco nelle scene: le istanze stanno dove le mettono i modelli («Modello · Interfaccia», «· Negozio», «· Autoradio», «· Tributo») ——
// Conta solo le istanze dei componenti «UI / …»; nelle scene stanno nel gruppo «Interfaccia del gioco …», anche dentro sottogruppi (un momento per gruppo).
const UI_MODEL = 'Modello · ', UI_GROUP = 'Interfaccia del gioco', UI_PART = /^UI \/ /;
const underInstance = (n: L, top: L) => { for (let x = n.parent; x && x !== top; x = x.parent) if (x.type === 'INSTANCE') return true; return false; };
/** Rimette le istanze dei pezzi dell'interfaccia nelle scene dove stanno nei modelli. Torna quante ne ha spostate. */
async function syncInterface(): Promise<number> {
  const pages = await gamePages(), models = topFrames(pages).filter((f: L) => f.name.startsWith(UI_MODEL));
  const at = new Map<string, number[]>();
  for (const model of models) for (const c of model.children) if (c.type === 'INSTANCE') { const m = await c.getMainComponentAsync(); if (m && UI_PART.test(m.name)) at.set(m.id, [c.x, c.y, c.width, c.height]); }
  if (!at.size) return 0;
  let n = 0;
  for (const page of pages) for (const g of page.findAll((x: L) => x.type === 'GROUP' && x.name.startsWith(UI_GROUP))) for (const i of g.findAll((x: L) => x.type === 'INSTANCE' && !underInstance(x, g))) {
    const m = await i.getMainComponentAsync(), t = m && at.get(m.id); if (!t) continue;
    const [x, y, w, h] = t;
    if (Math.abs(i.x - x) < 0.5 && Math.abs(i.y - y) < 0.5 && Math.abs(i.width - w) < 0.5 && Math.abs(i.height - h) < 0.5) continue;
    if (Math.abs(i.width - w) >= 0.5 || Math.abs(i.height - h) >= 0.5) i.resize(w, h);
    i.x = x; i.y = y; n++;
  }
  return n;
}
const inModel = (n: L) => { for (let x = n; x && x.type !== 'PAGE'; x = x.parent) if ((x.type === 'FRAME' || x.type === 'COMPONENT') && x.name.startsWith(UI_MODEL) && x.width === 1920 && x.height === 1080 && isScreen(x)) return true; return false; };
// —— Sequenze a vignette (storyboard): una vignetta per battuta, in un frame in auto-layout ——
// Il frame delle vignette (dati del plugin: kind = dialogue, config = id della scena di configurazione) tiene le battute in ordine.
// Ogni vignetta ha un'«anteprima» 1920 × 1080: fondale e personaggi vengono dalla configurazione, chi parla va nel posto del
// suo lato, chi ascolta (o chi gioca) dall'altro, il fumetto sta dove lo mette «Modello · Interfaccia»; piano, effetto di fondo,
// simbolo e tono come nel gioco. Si ridisegna solo quando qualcosa di questo cambia. node = scena del gioco, per «Prova nel gioco».
const STORY_REF = 'dalla configurazione (solo riferimento)';
const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
async function configSignature(cfg: L): Promise<string> {
  const out: string[] = [];
  for (const c of cfg.children) if (c.type === 'INSTANCE' && c.visible) { const m = await c.getMainComponentAsync(); out.push([c.name, m ? m.id : '', Math.round(c.x), Math.round(c.y), Math.round(c.width), Math.round(c.height), Math.round(c.rotation), c.opacity].join(',')); }
  return out.join(';');
}
async function bubbleAt(): Promise<L> {
  for (const f of topFrames(await gamePages())) if (f.name === UI_MODEL + 'Interfaccia') { const b = f.children.find((c: L) => c.name === 'Fumetto del dialogo'); if (b) return { x: b.x, y: b.y, w: b.width, h: b.height }; }
  return { x: 260, y: 842, w: 1400, h: 196 };
}
// Regia della battuta come la fa il gioco (src/gameplay/Dialogue.tsx e src/ui/styles.css). Le misure sono prese dal gioco
// su 1920 × 1080 con l'inquadratura predefinita (game.shot): sfondo ingrandito attorno a (960, 669.6) e spostato di 26 px verso
// chi parla; figure alte 1500 px che escono di 540 px dal basso; chi ascolta più piccolo (0,9), più scuro e spostato di 70 px.
const SHOTS_FIG: L = { 'campo lungo': 'campo-lungo', 'a due': 'a-due', 'primo piano': 'primo-piano', 'dettaglio sul viso': 'dettaglio', confronto: 'confronto' };
const WORLD: L = { 'campo-lungo': [1.02, 1.5, 1], 'a-due': [1.14, 7, .82], 'primo-piano': [1.2996, 11.9, .73], dettaglio: [1.14, 11.2, .5], confronto: [1.14, 11.2, .5] }; // ingrandimento, sfocatura, luce
const FX_FIG: L = { 'linee di tensione': 'linee', 'velocità': 'velocità', shock: 'shock', cupo: 'cupo', brillio: 'brillio' };
const variantOf = (n: L) => (n ? valueOf(n) : '');
const fieldOf = (V: L, k: string) => V.findOne((n: L) => n.name === V.name + '.' + k) || vignetteFields(V).find((f: L) => f.name === V.name + '.' + k) || null;
const sideOf = (V: L): 'left' | 'right' => (/destra|right/i.test(variantOf(fieldOf(V, 'side'))) ? 'right' : 'left');
/** Dove sta una figura (centro, alto, altezza) nel piano `shot`: `active` = parla o sta scegliendo. */
function figureAt(shot: string, side: string, active: boolean, posto: L): L {
  const dir = side === 'left' ? -1 : 1;
  if (shot === 'campo-lungo' && posto) return { cx: posto.x + posto.width / 2 + (active ? 0 : dir * 70), top: posto.y, h: posto.height, light: active ? 1 : .9, blur: 0, show: true };
  if (shot === 'primo-piano' && active) return { cx: side === 'left' ? 787 : 1133, top: 3, h: 2130, light: 1, blur: 0, show: true };
  const cx = side === 'left' ? 150 : 1382, dark = shot === 'dettaglio' || shot === 'confronto';
  const f = active ? { cx, top: 120, h: 1500 } : { cx: cx + dir * 70, top: 225, h: 1350 };
  return { ...f, light: dark ? .32 : active ? 1 : .58, blur: dark ? 5 : active ? 0 : 3, show: !(shot === 'primo-piano' && !active) };
}
/** Mette un'istanza di posa alta `h` col centro in `cx` e il bordo alto in `top`. */
function placeFigure(n: L, g: L): boolean {
  const w = n.width * (g.h / n.height), x = g.cx - w / 2;
  if (near(n.height, g.h) && near(n.x, x) && near(n.y, g.top)) return false;
  n.resize(w, g.h); n.x = x; n.y = g.top; return true;
}
/** Una copia di sola lettura di una figura, scurita e sfocata come nel gioco. */
function shadedCopy(src: L, pre: L, g: L, name: string): L {
  // Le copie non si chiamano come il campo da cui vengono: altrimenti la lettura delle modifiche le prenderebbe per campi.
  const a = src.clone(), parts: L[] = [a]; pre.appendChild(a); a.name = 'figura'; a.effects = []; placeFigure(a, g);
  if (g.light < 1) { const m = src.clone(); pre.appendChild(m); m.name = 'sagoma'; m.effects = []; placeFigure(m, g); m.isMask = true; const r = figma.createRectangle(); pre.appendChild(r); r.resize(a.width, a.height); r.x = a.x; r.y = a.y; r.fills = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, opacity: 1 - g.light }]; parts.unshift(m); parts.push(r); }
  const grp = figma.group(parts, pre); grp.name = name;
  if (g.blur) grp.effects = [{ type: 'LAYER_BLUR', blurType: 'NORMAL', radius: g.blur, visible: true }];
  return grp;
}
async function libraryComponent(setName: string, variant: string): Promise<L> {
  for (const p of await gamePages()) { const set = p.findOne((n: L) => n.type === 'COMPONENT_SET' && n.name === setName); if (set) return set.children.find((c: L) => c.name === variant) || null; }
  const lib = figma.root.children.find((p: L) => p.name.startsWith('10 · Libreria')); if (!lib) return null;
  await lib.loadAsync(); const set: L = lib.findOne((n: L) => n.type === 'COMPONENT_SET' && n.name === setName);
  return set ? set.children.find((c: L) => c.name === variant) || null : null;
}
/** Fascia del dettaglio sul viso (o mezza fascia del confronto) con la posa ingrandita, come nel gioco. */
function cutIn(src: L, pre: L, side: string, half: boolean, dim: boolean, name: string): L {
  const w = half ? 1100 : 2000, h = half ? 650 : 420, x = half ? (side === 'left' ? -40 : 860) : -40, y = half ? 80 : 200;
  const band = figma.createFrame(); pre.appendChild(band); band.name = name; band.resize(w, h); band.x = x; band.y = y; band.clipsContent = true;
  band.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
  const inner = figma.createFrame(); band.appendChild(inner); inner.resize(w, h - 18); inner.x = 0; inner.y = 9; inner.clipsContent = true;
  inner.fills = [{ type: 'SOLID', color: { r: 1, g: .24, b: .5 } }];
  const k = src.clone(), ih = half ? 2100 : 2500, face = 0.1; inner.appendChild(k); k.name = 'figura'; k.effects = [];
  k.resize(k.width * (ih / k.height), ih); k.x = w * (half ? (side === 'left' ? .46 : .54) : (side === 'left' ? .44 : .56)) - k.width / 2; k.y = (half ? 300 - face * ih : 200 - face * ih) - y - 9;
  if (dim) { const r = figma.createRectangle(); inner.appendChild(r); r.resize(w, h); r.fills = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, opacity: .28 }]; }
  band.locked = true; return band;
}
/** Il tono del riquadro (normale, urlo, sussurro, pensiero) sul fumetto della vignetta. */
function toneBubble(b: L, tone: string) {
  if (!b) return;
  let base: L = null; try { base = JSON.parse(b.getSharedPluginData('gigigta', 'tono') || 'null'); } catch { base = null; }
  if (!base) { base = { r: b.cornerRadius, s: b.strokes, w: b.strokeWeight, d: b.dashPattern, f: b.fills }; b.setSharedPluginData('gigigta', 'tono', JSON.stringify(base)); }
  const was = b.locked; b.locked = false;
  b.cornerRadius = tone === 'pensiero' ? 70 : base.r; b.strokes = base.s; b.strokeWeight = tone === 'urlo' || tone === 'pensiero' ? 5 : base.w; b.fills = base.f;
  b.dashPattern = tone === 'sussurro' ? [18, 10] : tone === 'pensiero' ? [3, 9] : base.d;
  if (tone === 'urlo') b.strokes = [{ type: 'SOLID', color: { r: 1, g: .82, b: .25 } }];
  if (tone === 'sussurro') b.opacity = .82; else b.opacity = 1;
  if (tone === 'pensiero') b.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 }, opacity: .9 }];
  b.locked = was;
}
/**
 * Vignetta fatta col componente: il disegno lo fa Figma (varianti e istanze). Qui si tolgono dallo sfondo i posti del dialogo e
 * l'interfaccia di riferimento del master, e si mettono nome e testo sul fumetto e il collegamento «prova nel gioco».
 */
async function placeOverVignette(V: L, i: number, bubble: L, node: string): Promise<boolean> {
  const pre = V.children.find((n: L) => n.name === 'anteprima'), inst = vignetteOf(V); let changed = false;
  const bg = boundTo(inst, 'Sfondo')[0];
  if (bg) for (const c of bg.children) if (c.visible && /^Posto |^Interfaccia del gioco/.test(c.name)) { c.visible = false; changed = true; }
  const k = bubble.w / 1400, place = (n: L, x: number, y: number) => { if (n && (!near(n.x, x) || !near(n.y, y))) { const was = n.locked; n.locked = false; n.x = x; n.y = y; n.locked = was; changed = true; } };
  const t = pre.children.find((n: L) => n.name === V.name + '.text');
  if (t && !near(t.width, 1260 * k)) { try { t.resize(1260 * k, t.height); changed = true; } catch { /* font del gioco non installato */ } }
  place(t, bubble.x + 70 * k, bubble.y + 58);
  const nome = pre.children.find((n: L) => n.name === 'nome');
  if (nome) place(nome, bubble.x + 44, bubble.y - 32 + (57 - nome.height) / 2);
  const link = V.children.find((n: L) => n.name === 'prova nel gioco');
  if (link && node) {
    const url = `${SITE}/?mode=show&from=${encodeURIComponent(node)}&line=${i + 1}`, now = link.getRangeHyperlink(0, link.characters.length);
    if (!now || now.value !== url) { try { for (const sg of link.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(sg.fontName); link.setRangeHyperlink(0, link.characters.length, { type: 'URL', value: url }); changed = true; } catch { /* font non installato qui */ } }
  }
  return changed;
}
/** Impagina una vignetta come la mostra il gioco. `all`: le vignette della sequenza, in ordine. Torna true se ha cambiato qualcosa. */
async function layoutVignette(V: L, all: L[], cfg: L, cfgSig: string, bubble: L, node: string): Promise<boolean> {
  const pre = V.children.find((n: L) => n.name === 'anteprima'); if (!pre) return false;
  if (vignetteOf(V)) return placeOverVignette(V, all.indexOf(V), bubble, node);
  const i = all.indexOf(V), side = sideOf(V), other = side === 'left' ? 'right' : 'left';
  const shot = SHOTS_FIG[variantOf(fieldOf(V, 'shot'))] || 'a-due', fx = FX_FIG[variantOf(fieldOf(V, 'fx'))] || '';
  const emote = variantOf(fieldOf(V, 'emote')), tone = variantOf(fieldOf(V, 'tone')) || 'normale';
  const pose = pre.children.find((n: L) => n.name === V.name + '.pose');
  // Ogni lato mostra chi ci ha parlato per ultimo (o chi ci parlerà): se nessuno, ascolta da lì chi gioca, con la posa della prima scelta.
  const options = V.findAll((n: L) => isItem(n) && /\.options\.\d+$/.test(n.name)), choosing = options.length > 0;
  const playerPose = options.length ? options[0].findOne((n: L) => n.name === options[0].name + '.pose') : null;
  // Chi gioca: la posa della prima scelta di questa battuta o, se non ne ha, di una qualunque scelta della sequenza.
  const playerAny = playerPose || all.map((x: L) => x.findOne((n: L) => n.type === 'INSTANCE' && /\.options\.\d+\.pose$/.test(n.name))).find(Boolean) || null;
  const bySide = (s: string) => all.slice(0, i + 1).reverse().find((x: L) => sideOf(x) === s) || all.find((x: L) => sideOf(x) === s);
  const from = bySide(other), fromPose = from ? from.findOne((n: L) => n.name === from.name + '.pose' && n.type === 'INSTANCE') : null;
  const playerSet = async (n: L) => { const m = n && await n.getMainComponentAsync(); return m && m.parent ? m.parent.id : ''; };
  const isPlayer = !!fromPose && !!playerAny && (await playerSet(fromPose)) === (await playerSet(playerAny));
  const listener = fromPose ? (isPlayer && choosing ? playerPose : fromPose) : playerAny;
  const listenerActive = !!listener && choosing && (listener === playerPose || isPlayer);
  const keyOf = async (n: L) => { const m = n && await n.getMainComponentAsync(); return m ? m.id : ''; };
  const sig = [cfgSig, shot, side, fx, emote, tone, await keyOf(pose), await keyOf(listener), listenerActive].join('|');
  const posto = (s: string) => cfg.children.find((c: L) => c.name === (s === 'right' ? 'Posto a destra nel dialogo' : 'Posto a sinistra nel dialogo'));
  let changed = false;
  if (V.getSharedPluginData('gigigta', 'cfg') !== sig || !pre.children.some((n: L) => n.name === STORY_REF)) {
    for (const n of pre.children.slice()) if (/solo riferimento/.test(n.name)) { n.locked = false; n.remove(); }
    // Sfondo: fondale e personaggi della configurazione, con l'inquadratura del piano.
    const [s, blur, light] = WORLD[shot], world = figma.createFrame(); pre.insertChild(0, world);
    world.name = STORY_REF; world.resize(1920, 1080); world.fills = []; world.clipsContent = false;
    for (const c of cfg.children) if (c.type === 'INSTANCE' && c.visible && !/^Posto /.test(c.name)) { const k = c.clone(); world.appendChild(k); k.locked = false; k.x = c.x; k.y = c.y; }
    if (light < 1) { const r = figma.createRectangle(); world.appendChild(r); r.name = 'luce'; r.resize(1920, 1080); r.fills = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, opacity: 1 - light }]; }
    world.rescale(s); world.x = 960 - 960 * s + (side === 'right' ? -26 : 26); world.y = 669.6 - 669.6 * s;
    world.effects = blur ? [{ type: 'LAYER_BLUR', blurType: 'NORMAL', radius: blur * s, visible: true }] : [];
    world.locked = true;
    let at = 1;
    if (fx) { const comp = await libraryComponent('Anteprima / Effetto di fondo', 'Effetto=' + fx + (fx === 'cupo' || fx === 'velocità' ? '' : ' · ' + (side === 'left' ? 'sinistra' : 'destra')) + (shot === 'primo-piano' && (fx === 'linee' || fx === 'shock') ? ' · primo piano' : ''));
      if (comp) { const e = comp.createInstance(); pre.insertChild(at++, e); e.name = 'effetto di fondo (solo riferimento)'; e.x = 0; e.y = 0; e.locked = true; } }
    const gl = figureAt(shot, other, listenerActive, posto(other));
    if (listener && gl.show) { const g = shadedCopy(listener, pre, gl, (listenerActive ? 'chi gioca' : 'chi ascolta') + ' (solo riferimento)'); pre.insertChild(at++, g); g.locked = true; }
    const gs = figureAt(shot, side, true, posto(side));
    if (pose && gs.light < 1) { const g = shadedCopy(pose, pre, gs, 'ombra di chi parla (solo riferimento)'); pre.insertChild(pre.children.indexOf(pose) + 1, g); g.locked = true; }
    if (pose && (shot === 'dettaglio' || shot === 'confronto')) {
      const top = pre.children.findIndex((n: L) => n.name.startsWith('fumetto'));
      const a = cutIn(pose, pre, side, shot === 'confronto', false, 'dettaglio sul viso (solo riferimento)'); pre.insertChild(top, a);
      if (shot === 'confronto' && listener) { const b = cutIn(listener, pre, other, true, true, 'confronto · chi ascolta (solo riferimento)'); pre.insertChild(top, b); }
    }
    if (emote && emote !== 'nessuno') { const comp = await libraryComponent('Anteprima / Simbolo sopra la testa', 'Simbolo=' + emote);
      if (comp) { const e = comp.createInstance(); pre.insertChild(pre.children.findIndex((n: L) => n.name.startsWith('fumetto')), e); e.name = 'simbolo (solo riferimento)'; e.x = gs.cx - (side === 'left' ? -1 : 1) * 190 - e.width / 2; e.y = gs.top - 10; e.locked = true; } }
    toneBubble(pre.children.find((n: L) => n.name.startsWith('fumetto')), tone);
    V.setSharedPluginData('gigigta', 'cfg', sig); changed = true;
  }
  if (pose) {
    const g = figureAt(shot, side, true, posto(side));
    if (placeFigure(pose, g)) changed = true;
    const blurNow = (pose.effects.find((e: L) => e.type === 'LAYER_BLUR') || { radius: 0 }).radius;
    if (!near(blurNow, g.blur) || pose.effects.length > (g.blur ? 1 : 0)) { pose.effects = g.blur ? [{ type: 'LAYER_BLUR', blurType: 'NORMAL', radius: g.blur, visible: true }] : []; changed = true; }
  }
  const k = bubble.w / 1400, place = (n: L, x: number, y: number) => { if (n && (!near(n.x, x) || !near(n.y, y))) { const was = n.locked; n.locked = false; n.x = x; n.y = y; n.locked = was; changed = true; } };
  place(pre.children.find((n: L) => n.name.startsWith('fumetto')), bubble.x, bubble.y);
  const t = pre.children.find((n: L) => n.name === V.name + '.text');
  if (t && !near(t.width, 1260 * k)) { t.resize(1260 * k, t.height); changed = true; }
  place(t, bubble.x + 70 * k, bubble.y + 58);
  const nome = pre.children.find((n: L) => n.name === 'nome');
  if (nome) place(nome, bubble.x + 44, bubble.y - 32 + (57 - nome.height) / 2);
  // «Prova nel gioco»: apre il gioco su questa battuta (quella inviata: le modifiche non ancora inviate non ci sono).
  const link = V.children.find((n: L) => n.name === 'prova nel gioco');
  if (link && node) {
    const url = `${SITE}/?mode=show&from=${encodeURIComponent(node)}&line=${i + 1}`, now = link.getRangeHyperlink(0, link.characters.length);
    if (!now || now.value !== url) { try { for (const sg of link.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(sg.fontName); link.setRangeHyperlink(0, link.characters.length, { type: 'URL', value: url }); changed = true; } catch { /* font non installato qui */ } }
  }
  return changed;
}
/** Ridisegna le vignette che non sono più allineate alla loro configurazione. Torna quante ne ha toccate. */
async function layoutStoryboards(onlyCurrent = false): Promise<number> {
  let n = 0; const bubble = await bubbleAt();
  for (const page of onlyCurrent ? [figma.currentPage] : await gamePages()) for (const W of page.findAllWithCriteria({ types: ['FRAME'] }).filter((f: L) => f.getSharedPluginData('gigigta', 'kind') === 'dialogue')) {
    const cfg = await figma.getNodeByIdAsync(W.getSharedPluginData('gigigta', 'config'));
    if (!cfg || (cfg as L).removed) continue;
    const sig = await configSignature(cfg);
    const all = W.children.filter((V: L) => isItem(V) && V.visible), node = W.getSharedPluginData('gigigta', 'node');
    for (const V of all) if (await layoutVignette(V, all, cfg, sig, bubble, node)) n++;
  }
  for (const page of onlyCurrent ? [figma.currentPage] : await gamePages()) for (const t of page.findAllWithCriteria({ types: ['TEXT'] })) if (t.name.startsWith('@') && t.getSharedPluginData('gigigta', 'over') && await overlay(t)) n++;
  // Nel negozio il nome di un oggetto è una copia: segue il campo «@items/<id>#name» della scheda dell'oggetto.
  let names: Map<string, string> | null = null;
  for (const page of onlyCurrent ? [figma.currentPage] : await gamePages()) for (const t of page.findAllWithCriteria({ types: ['TEXT'] })) {
    const id = t.getSharedPluginData('gigigta', 'item'); if (!id) continue;
    if (!names) { names = new Map(); for (const p of await gamePages()) for (const f of p.findAllWithCriteria({ types: ['TEXT'] })) { const m = /^@items\/([^#]+)#name$/.exec(f.name); if (m) names.set(m[1], f.characters); } }
    const want = names.get(id);
    if (want === undefined || t.characters === want) continue;
    try { for (const s of t.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(s.fontName); t.characters = want; n++; } catch { /* font non installato qui */ }
  }
  n += await syncQuizPreviews(onlyCurrent);
  n += await syncShopPreviews(onlyCurrent);
  return n;
}
/**
 * Quiz: schermate d'anteprima («kind» quiz-preview) che ricopiano una domanda della lista. Senza «fixed» seguono la domanda
 * selezionata (o l'ultima selezionata, o la prima); con «fixed» = 1 (una schermata per domanda) restano sulla loro («at»),
 * anche se la lista è in un'altra pagina del gioco. Testi con «mirror» = parte del nome del campo dopo la domanda
 * (es. options.0.text); risposte con «mirror-box»: spariscono se la domanda ne ha meno; «mirror-ok» (es. options.0.correct):
 * il riquadro verde si vede solo se quel campo dice sì.
 */
async function syncQuizPreviews(onlyCurrent = false): Promise<number> {
  let n = 0;
  for (const page of onlyCurrent ? [figma.currentPage] : await gamePages()) for (const P of page.findAllWithCriteria({ types: ['FRAME'] }).filter((f: L) => f.getSharedPluginData('gigigta', 'kind') === 'quiz-preview')) {
    const list = P.getSharedPluginData('gigigta', 'list'), fixed = P.getSharedPluginData('gigigta', 'fixed') === '1';
    const itemsOf = (pg: L) => pg.findAllWithCriteria({ types: ['FRAME'] }).filter((f: L) => f.visible && isItem(f) && listName(f.name) === list);
    let items = itemsOf(page);
    // schermata fissa con la lista in un'altra pagina (es. domande prese da un'altra prova): la cerca nelle pagine del gioco
    if (!items.length && fixed) for (const pg of await gamePages()) { items = itemsOf(pg); if (items.length) break; }
    if (!items.length) continue;
    // la selezione sposta solo le anteprime non fisse
    if (!fixed && page === figma.currentPage) for (const s of figma.currentPage.selection) { const g = groupsOf(s).find((x: L) => listName(x.name) === list); if (g) { P.setSharedPluginData('gigigta', 'at', g.id); break; } }
    // Schermata dentro la sua voce (la domanda si scrive sulla schermata): vale la voce che la contiene, anche dopo un ⌘D.
    let own: L = null; for (let x = P.parent; x && x.type !== 'PAGE'; x = x.parent) if (isItem(x) && listName(x.name) === list) { own = x; break; }
    const at = P.getSharedPluginData('gigigta', 'at'), item = own || items.find((f: L) => f.id === at) || (fixed ? null : items[0]);
    if (!item) continue; // domanda della schermata fissa cancellata: la schermata resta com'è
    const field = (suf: string) => item.findOne((x: L) => x.name === item.name + '.' + suf);
    for (const b of P.findAll((x: L) => !!x.getSharedPluginData('gigigta', 'mirror-box'))) { const show = !!field(b.getSharedPluginData('gigigta', 'mirror-box')); if (b.visible !== show) { b.visible = show; n++; } }
    // risposta giusta: acceso se il campo «… .correct» dice sì
    for (const b of P.findAll((x: L) => !!x.getSharedPluginData('gigigta', 'mirror-ok'))) { const f = field(b.getSharedPluginData('gigigta', 'mirror-ok')); const show = !!f && f.type === 'TEXT' && /^s[iì]$/i.test(f.characters.trim()); if (b.visible !== show) { b.visible = show; n++; } }
    for (const t of P.findAllWithCriteria({ types: ['TEXT'] })) {
      const suf = t.getSharedPluginData('gigigta', 'mirror'); if (!suf) continue;
      const f = field(suf), want = f && f.type === 'TEXT' ? f.characters : null;
      if (want === null) { if (t.visible) { t.visible = false; n++; } continue; }
      if (!t.visible) { t.visible = true; n++; }
      if (t.characters === want) continue;
      try { for (const sg of t.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(sg.fontName); t.characters = want; n++; } catch { /* font del gioco non installato qui */ }
    }
  }
  return n;
}
/**
 * Negozio: nell'anteprima («kind» shop-preview) lo scaffale mostra gli oggetti di questo negozio, nell'ordine delle voci.
 * Ogni riga è una copia di «riga selezionata (modello)» (la prima) o «riga (modello)»: icona, nome e prezzo vengono dalla voce.
 */
async function syncShopPreviews(onlyCurrent = false): Promise<number> {
  let n = 0;
  const setText = async (t: L, want: string) => { if (!t || t.characters === want) return; try { for (const sg of t.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(sg.fontName); t.characters = want; n++; } catch { /* font del gioco non installato qui */ } };
  for (const page of onlyCurrent ? [figma.currentPage] : await gamePages()) for (const P of page.findAllWithCriteria({ types: ['FRAME'] }).filter((f: L) => f.getSharedPluginData('gigigta', 'kind') === 'shop-preview')) {
    const list = P.getSharedPluginData('gigigta', 'list');
    // Una schermata per reparto: lo scaffale tiene solo gli oggetti del suo reparto («items»: id separati da virgola).
    const only = P.getSharedPluginData('gigigta', 'items'), keep = only ? new Set(only.split(',')) : null;
    const itemOf = (f: L) => { const t = f.findOne((x: L) => x.type === 'TEXT' && x.getSharedPluginData('gigigta', 'item')); return t ? t.getSharedPluginData('gigigta', 'item') : ''; };
    const entries = page.findAllWithCriteria({ types: ['FRAME'] }).filter((f: L) => shown(f) && isItem(f) && listName(f.name) === list && (!keep || keep.has(itemOf(f))));
    const first = P.children.find((c: L) => c.name === 'riga selezionata (modello)'), other = P.children.find((c: L) => c.name === 'riga (modello)');
    if (!first || !other) continue;
    const step = Number(P.getSharedPluginData('gigigta', 'step')) || 113, used = new Set<string>();
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i], tpl = i === 0 ? first : other;
      let row = P.children.find((c: L) => c.getSharedPluginData('gigigta', 'entry') === e.id && c.getSharedPluginData('gigigta', 'tpl') === tpl.id && !used.has(c.id));
      if (!row) { row = tpl.clone(); P.appendChild(row); row.visible = true; row.name = 'oggetto (copia della voce)'; row.setSharedPluginData('gigigta', 'entry', e.id); row.setSharedPluginData('gigigta', 'tpl', tpl.id); row.locked = true; n++; }
      used.add(row.id);
      const y = first.y + i * step; if (!near(row.x, tpl.x) || !near(row.y, y)) { row.x = tpl.x; row.y = y; n++; }
      const img = e.findOne((x: L) => x.type === 'INSTANCE' && x.name === 'immagine'), main = img && await img.getMainComponentAsync(), slot = row.findOne((x: L) => x.name === 'icona');
      let icon = row.findOne((x: L) => x.name === 'icona (copia)');
      if (main && slot && (!icon || icon.getSharedPluginData('gigigta', 'icon') !== main.id)) {
        if (icon) icon.remove();
        icon = main.createInstance(); row.appendChild(icon); icon.name = 'icona (copia)'; icon.setSharedPluginData('gigigta', 'icon', main.id);
        const k = Math.min(slot.width / icon.width, slot.height / icon.height); icon.resize(icon.width * k, icon.height * k); icon.x = slot.x + (slot.width - icon.width) / 2; icon.y = slot.y + (slot.height - icon.height) / 2; slot.visible = false; n++;
      }
      const name = e.findOne((x: L) => x.type === 'TEXT' && x.getSharedPluginData('gigigta', 'item')), price = e.findOne((x: L) => x.type === 'TEXT' && x.name === e.name + '.price');
      if (name) await setText(row.findOne((x: L) => x.type === 'TEXT' && x.name === 'nome'), name.characters);
      if (price) await setText(row.findOne((x: L) => x.type === 'TEXT' && x.name === 'prezzo'), price.characters + ' ●');
    }
    for (const c of P.children.slice()) if (c.getSharedPluginData('gigigta', 'entry') && !used.has(c.id)) { c.locked = false; c.remove(); n++; }
  }
  return n;
}
/**
 * Un campo scritto sopra un pezzo d'interfaccia (es. titolo e testo del premio sul pannello del modello): il segnaposto
 * trasparente del componente prende lo stesso testo, così il pannello si allunga come nel gioco, e il campo gli va sopra.
 */
async function overlay(t: L): Promise<boolean> {
  const ph = await figma.getNodeByIdAsync(t.getSharedPluginData('gigigta', 'over'));
  if (!ph || ph.type !== 'TEXT' || !t.parent) return false;
  let changed = false;
  if (ph.characters !== t.characters) {
    try { for (const s of ph.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(s.fontName); ph.characters = t.characters; changed = true; } catch { return false; /* font del gioco non installato qui: resta com'è */ }
  }
  const b = ph.absoluteBoundingBox; if (!b) return changed;
  const o = t.parent.absoluteTransform, x = b.x - o[0][2], y = b.y - o[1][2];
  if (!near(t.width, b.width)) { t.resize(b.width, t.height); changed = true; }
  if (!near(t.x, x) || !near(t.y, y)) { t.x = x; t.y = y; changed = true; }
  return changed;
}
let storyTimer: L = 0;
let uiTimer: L = 0;
function onPageChange(event: L) {
  const swapped = (event.nodeChanges || []).map((c: L) => c.node).filter((x: L) => x && !x.removed && x.type === 'INSTANCE');
  if (swapped.length) syncNames(swapped).catch(() => { /* niente */ });
  if ((event.nodeChanges || []).length) { clearTimeout(storyTimer); storyTimer = setTimeout(() => { layoutStoryboards(true).catch(() => { /* niente */ }); }, 700); }
  if ((event.nodeChanges || []).some((c: L) => c.node && !c.node.removed && inModel(c.node))) { clearTimeout(uiTimer); uiTimer = setTimeout(() => { syncInterface().then((k) => { if (k) figma.ui.postMessage({ type: 'info', text: `Interfaccia ricopiata nelle scene: ${k} ${k === 1 ? 'pezzo' : 'pezzi'}` }); }).catch(() => { /* niente */ }); }, 600); }
  if (!(event.nodeChanges || []).some((c: L) => c.node && !c.node.removed && isEnd(c.node))) return;
  clearTimeout(redrawTimer);
  redrawTimer = setTimeout(async () => {
    const log: string[] = [];
    try { if (await redrawRoutes(log)) figma.ui.postMessage({ type: 'info', text: log.join(' · ') }); else if (log.length) figma.ui.postMessage({ type: 'info', text: log.join(' · ') }); }
    catch (e) { figma.ui.postMessage({ type: 'info', text: 'Strada non ricalcolata: ' + (e instanceof Error ? e.message : String(e)) }); }
  }, 600);
}
function watchPage() {
  try { if (watched) watched.off('nodechange', onPageChange); } catch { /* pagina chiusa */ }
  watched = figma.currentPage;
  try { (watched as L).on('nodechange', onPageChange); } catch { watched = null; }
}
watchPage();
figma.on('currentpagechange', watchPage);
// Il quiz mostra nell'anteprima la domanda che si seleziona.
figma.on('selectionchange', () => { if (figma.currentPage.selection.some((s: L) => groupsOf(s).length)) syncQuizPreviews(true).catch(() => { /* niente */ }); });
// All'apertura: le partenze e gli arrivi spostati mentre il plugin era chiuso ridisegnano subito la loro strada.
(async () => {
  const log: string[] = [];
  try { await redrawRoutes(log); } catch (e) { log.push('Strade non ricalcolate: ' + (e instanceof Error ? e.message : String(e))); }
  try { const k = await syncNames(namedCards()); if (k) log.push(`Nomi aggiornati: ${k}`); } catch { /* niente */ }
  try { const k = await syncInterface(); if (k) log.push(`Interfaccia ricopiata nelle scene: ${k}`); } catch { /* niente */ }
  try { const k = await layoutStoryboards(); if (k) log.push(`Vignette ridisegnate: ${k}`); } catch { /* niente */ }
  // I testi nuovi (scritti da un agente, che non ha i font del gioco) nascono in Inter: all'apertura passano ai font del gioco.
  try { const r = await applyGameFonts(); if (r.texts || r.styles || r.vars) log.push(`Font del gioco applicati a ${r.texts} testi`); if (r.linked) log.push(`Testi agganciati agli stili «Gioco/…»: ${r.linked}${r.resized ? ` (${r.resized} portati alla dimensione della scala)` : ''}`); } catch { /* font del gioco non installati su questo computer */ }
  if (log.length) figma.ui.postMessage({ type: 'info', text: log.join(' · ') });
})();

// —— Novità dal gioco → Figma ——
// Quando un testo cambia nel gioco (dallo Studio o da un agente), qui resta quello vecchio: questo lo riporta nelle tavole.
// Tocca solo i campi che in Figma nessuno ha cambiato dopo l'ultimo allineamento; gli altri li elenca (li decide chi lavora).
const NAMED: L = { routes: ['character'] }; // = NAMED_REFS di src/figma/contentMap.ts: in Figma il nome del personaggio
async function gameContent(): Promise<L> {
  const head = await repoHead(), tree = await getJson(`https://api.github.com/repos/${REPO}/git/trees/${head.sha}?recursive=1`);
  const files = tree.tree.filter((t: L) => t.type === 'blob' && /^content\/.+\.json$/.test(t.path)).map((t: L) => t.path), bag: L = { game: null };
  for (let i = 0; i < files.length; i += 12) await Promise.all(files.slice(i, i + 12).map(async (path: string) => {
    const d = await getJson(rawUrl(head.sha, path)), parts = path.split('/');
    if (parts.length === 2) { if (parts[1] === 'game.json') bag.game = d; } else (bag[parts[1]] = bag[parts[1]] || {})[d.id] = d;
  }));
  return { bag, head };
}
/** Il valore di un campo nel gioco come si scrive in Figma (sì/no, ∅ per vuoto, a capo veri), o undefined. */
function gameValue(bag: L, pointer: string): string | undefined {
  const m = /^@([a-z]+)(?:\/([^#]+))?#(.+)$/.exec(pointer); if (!m) return undefined;
  const doc = m[1] === 'game' ? bag.game : (bag[m[1]] || {})[m[2]], path = m[3].split('.');
  let v: L = doc; for (const k of path) v = v == null ? undefined : v[/^\d+$/.test(k) ? Number(k) : k];
  if (v === undefined || v === null || typeof v === 'object') return undefined;
  if ((NAMED[m[1]] || []).includes(path[path.length - 1]) && bag.characters && bag.characters[v]) return bag.characters[v].name || v;
  return typeof v === 'boolean' ? (v ? 'sì' : 'no') : v === '' ? '∅' : String(v);
}
async function pullFromGame(): Promise<{ log: string[]; updated: number }> {
  const log: string[] = [], { bag, head } = await gameContent(), pages = await gamePages(), found = hidden(pages, CONTENT_BASE);
  if (!found) throw new Error('Manca il livello «impronte (non toccare)»');
  const tokens = new Set<string>(found.node.characters.split(' ')), texts = flat(pages, fieldsOf).filter((t: L) => t.type === 'TEXT');
  const conflicts: string[] = [], missing: string[] = [], col = (await figma.variables.getLocalVariableCollectionsAsync()).find((c: L) => c.name === 'Testi del gioco');
  let updated = 0;
  for (const t of texts) {
    if (nowName(t) !== t.name) continue; // voce spostata e non ancora inviata: prima si invia
    const now = gameValue(bag, t.name), was = t.characters;
    if (now === undefined) { missing.push(t.name); continue; }
    if (was === now) { tokens.add(fingerprint(t.name, now)); continue; }
    if (!tokens.has(fingerprint(t.name, was))) { conflicts.push(`${t.name.replace(/^@/, '')}: in Figma «${was.slice(0, 40)}», nel gioco «${now.slice(0, 40)}»`); continue; }
    try {
      for (const seg of t.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(seg.fontName);
      const bound = t.boundVariables && t.boundVariables.characters;
      if (bound && col) { const v = await figma.variables.getVariableByIdAsync(bound.id); if (v) v.setValueForMode(col.modes[0].modeId, now); else t.characters = now; }
      else t.characters = now;
      tokens.delete(fingerprint(t.name, was)); tokens.add(fingerprint(t.name, now)); updated++;
      if (updated <= 12) log.push(`   ${t.name.replace(/^@/, '')} → ${now.replace(/\n/g, ' ↵ ').slice(0, 60)}`);
    } catch (e) { conflicts.push(`${t.name.replace(/^@/, '')}: non riesco a scriverlo (${e instanceof Error ? e.message : String(e)})`); }
  }
  // i testi legati alla stessa variabile si sono aggiornati insieme: anche la loro impronta
  for (const t of texts) { const now = gameValue(bag, t.name); if (now !== undefined && t.characters === now) tokens.add(fingerprint(t.name, now)); }
  await hiddenText(found.page, CONTENT_BASE, Array.from(tokens).join(' '));
  log.unshift(`Dal gioco (${head.branch} · ${head.sha.slice(0, 7)}): ${updated ? `${updated} ${updated === 1 ? 'testo aggiornato' : 'testi aggiornati'}` : 'Figma era già allineato'}`);
  if (updated > 12) log.push(`   … e altri ${updated - 12}`);
  if (conflicts.length) { log.push(`Cambiati sia qui sia nel gioco (lasciati come sono in Figma: decidi tu, poi invia): ${conflicts.length}`); log.push(...conflicts.slice(0, 10).map((c) => '   ' + c)); }
  if (missing.length) log.push(`${missing.length} campi di Figma non ci sono più nel gioco (voci tolte o rinominate): chiedi a un agente di sistemare le tavole`);
  return { log, updated };
}

// —— Font del gioco ——
// Sulle tavole valgono i font del gioco: Pricedown per i titoli, GTA Art Deco per il resto. Sono font installati sul computer
// di chi apre il file, per questo li applica il plugin (gira lì) e non un agente da remoto.
// Le variabili «fonts/…» del tema (a cui sono agganciate le schermate e gli stili «Gioco/…») prendono la famiglia giusta;
// poi ogni testo che ha ancora Inter o Anton, o uno stile che la nuova famiglia non ha, passa al font del gioco.
const NOT_GAME = /^(Cast|Grafiche|Foto sorgente|Menu console|Backup)$/;
const OLD_FONT = /^(Inter|Anton)$/;
// Le scene sono schermate grandi quanto lo schermo del gioco (1920 × 1080), sulla tela o nella colonna di un passo.
const inScene = (n: L) => { for (let x = n.parent; x && x.type !== 'PAGE'; x = x.parent) if (x.type === 'FRAME' && x.width === 1920 && x.height === 1080 && x.layoutMode === 'NONE' && isScreen(x)) return true; return false; };
// Le zone coperte dal gioco e gli altri riferimenti nelle scene restano come sono.
const insideReference = (n: L) => { for (let p = n.parent; p && p.type !== 'PAGE'; p = p.parent) if (/solo riferimento/.test(p.name)) return true; return false; };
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
  const fontVar: L = {};
  if (col) for (const id of col.variableIds) { const v = await figma.variables.getVariableByIdAsync(id); if (v && /^fonts\/(display|heading|body)$/.test(v.name)) fontVar[v.name.slice(6)] = v; }
  for (const s of await figma.getLocalTextStylesAsync()) {
    // Gli stili della scala dicono quale font del gioco usano (display, heading, body), come i testi dei modelli.
    const hint = s.getSharedPluginData('gigigta', 'font'), fixedFont = hint === 'display' ? TITLE : hint === 'heading' ? STRONG : hint === 'body' ? BODY : null;
    if (wrong(s.fontName)) { s.fontName = fixedFont || target(s.name.replace(/^.*\//, ''), s.fontName, /Display|Titolo tavola/.test(s.name) ? 99 : 0); styles++; }
    // La famiglia segue la variabile del tema «fonts/…»: si cambia lì e cambiano tutti gli stili.
    if (fixedFont && fontVar[hint] && !(s.boundVariables && s.boundVariables.fontFamily)) { try { s.setBoundVariable('fontFamily', fontVar[hint]); } catch { problems.push(s.name); } }
  }
  for (const page of pages) {
    for (const t of page.findAllWithCriteria({ types: ['TEXT'] }) as L[]) {
      if (t.name.endsWith('(non toccare)') || insideReference(t)) continue; // memorie nascoste del file, zone di riferimento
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
        // I testi dei modelli dicono quale font del gioco usano (display, heading, body): vale quello.
        const hint = t.getSharedPluginData('gigigta', 'font'), fixedFont = hint === 'display' ? TITLE : hint === 'heading' ? STRONG : hint === 'body' ? BODY : null;
        for (const g of segs) if (wrong(g.fontName)) t.setRangeFontName(g.start, g.end, fixedFont || target(t.name, g.fontName, g.fontSize));
        texts++;
      } catch { skipped++; }
    }
  }
  // Ogni testo nei font del gioco si aggancia allo stile della scala «Gioco/Display|Forte|Testo/NN» del suo ruolo con la dimensione
  // più vicina (a pari distanza la più grande): poi si cambia uno stile e cambiano tutti i suoi testi. Restano fuori i testi dentro
  // le istanze (si agganciano nel component), le zone di riferimento, le memorie nascoste e i testi con più font insieme.
  const scale = (await figma.getLocalTextStylesAsync()).map((s: L) => { const m = s.name.match(/^Gioco\/(Display|Forte|Testo)\/(\d+)$/); return m ? { s, role: m[1], size: +m[2] } : null; }).filter(Boolean) as L[];
  const roleOf = (f: L) => (f.family === TITLE.family ? 'Display' : strong(f.style) ? 'Forte' : 'Testo');
  const nearest = (role: string, size: number) => { let best: L = null; for (const x of scale) if (x.role === role && (!best || Math.abs(x.size - size) < Math.abs(best.size - size) || (Math.abs(x.size - size) === Math.abs(best.size - size) && x.size > best.size))) best = x; return best; };
  let linked = 0, resized = 0, unlinked = 0;
  if (scale.length) for (const page of pages) {
    for (const t of page.findAllWithCriteria({ types: ['TEXT'] }) as L[]) {
      if (t.textStyleId !== '' || t.name.endsWith('(non toccare)') || insideReference(t) || insideInstance(t)) continue;
      if (t.fontName === figma.mixed || t.fontSize === figma.mixed) { unlinked++; continue; }
      if (t.fontName.family !== TITLE.family && t.fontName.family !== BODY.family) continue; // firme, Courier…: restano come sono
      // Il segno del font del modello (display, heading, body) vale più del font che il testo ha adesso.
      const hint = t.getSharedPluginData('gigigta', 'font');
      const x = nearest(hint === 'display' ? 'Display' : hint === 'heading' ? 'Forte' : hint === 'body' ? 'Testo' : roleOf(t.fontName), t.fontSize);
      if (!x) { unlinked++; continue; }
      try { if (x.size !== t.fontSize) resized++; await t.setTextStyleIdAsync(x.s.id); linked++; } catch { unlinked++; }
    }
  }
  return { vars, styles, texts, skipped, linked, resized, unlinked, title: TITLE.family + ' ' + TITLE.style, body: BODY.family, missing: Array.from(failed), problems };
}

figma.ui.onmessage = async (message: L) => {
  try {
    if (message.type === 'fonts') {
      figma.ui.postMessage({ type: 'busy', text: 'Applico i font del gioco…' });
      const r = await applyGameFonts();
      figma.ui.postMessage({ type: 'note', text: r.texts || r.styles || r.vars || r.linked ? `Font del gioco su ${r.texts} testi, ${r.styles} stili e ${r.vars} variabili · ${r.linked} testi agganciati agli stili${r.resized ? ` (${r.resized} alla dimensione della scala)` : ''}${r.unlinked ? ` · ${r.unlinked} senza stile (più font nello stesso testo)` : ''} (${r.title} · ${r.body})${r.skipped ? ` · ${r.skipped} lasciati com'erano (dentro istanze o con font non installati)` : ''}${r.missing.length ? ` · font mancanti su questo computer: ${r.missing.join(', ')}` : ''}${r.problems.length ? ` · variabili non cambiate: ${r.problems.join(', ')}` : ''}` : 'Già tutto nei font del gioco' });
      return;
    }
    if (message.type === 'pull') {
      figma.ui.postMessage({ type: 'busy', text: 'Leggo il gioco…' });
      const r = await pullFromGame();
      figma.ui.postMessage({ type: 'pulled', log: r.log, text: r.updated ? `${r.updated} ${r.updated === 1 ? 'testo aggiornato' : 'testi aggiornati'} dal gioco` : 'Figma è allineato al gioco' });
      return;
    }
    if (message.type === 'resize') { figma.ui.resize(PANEL_WIDTH, Math.max(160, Math.min(720, Math.round(message.height)))); return; }
    if (message.type === 'scan' || message.type === 'send') {
      figma.ui.postMessage({ type: 'busy', text: 'Leggo il file…' });
      const pre: string[] = [];
      try { const k = await syncNames(flat(await gamePages(), (p: L) => p.findAllWithCriteria({ types: ['TEXT'] }).filter((t: L) => t.name === 'nome' && t.parent).map((t: L) => t.parent.children.filter((c: L) => c.type === 'INSTANCE')).reduce((a: L[], b: L[]) => a.concat(b), []))); if (k) pre.push(`Nomi aggiornati: ${k}`); } catch { /* niente */ }
      try { const k = await syncInterface(); if (k) pre.push(`Interfaccia ricopiata nelle scene: ${k}`); } catch { /* niente */ }
      try { const k = await layoutStoryboards(); if (k) pre.push(`Vignette ridisegnate: ${k}`); } catch { /* niente */ }
      try { await redrawRoutes(pre); } catch (e) { pre.push(`⚠ Strade non ricalcolate (${e instanceof Error ? e.message : String(e)}): nel gioco la strada si calcola comunque`); }
      const { dump, log } = await scan({ content: true, scenes: true, motions: true });
      log.unshift(...pre);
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
