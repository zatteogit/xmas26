/**
 * Figma → gioco. Applica a un progetto ciò che Figma ha rilevato come cambiato (il «pacchetto» prodotto dal plugin
 * o da scripts/figma/diff-content.figma.js): testi e valori delle tavole, variabili del tema, spostamenti nelle scene,
 * tempi dei filmati. Funzione pura sul progetto che riceve: la usano il comando figma:pull, lo Studio e i test.
 */
import { BREAK, NAMED_REFS, apply, characterOf, entries, get, figmaText, parsePointer, parseSequence, sequenceText, toHex, type Entry } from './contentMap';
import { CAMERA, keyTimes, liveClips, motionOf, warp } from './motion';
import { poseFields } from './poses';
import { DIRECTION, directionFields, valueOfLabel } from './direction';

/** Il progetto come lo vede il rientro: `game` più una mappa id → documento per ogni collezione. */
export type Bag = { game: any } & Record<string, Record<string, any>>;
export type Dump = {
  count?: number;
  texts?: [string, string][];
  variables?: Record<string, unknown>;
  /** Pose scelte sulle tavole (variante dell'istanza): puntatore al campo, posa, personaggio del component set. */
  poses?: [string, string, string?][];
  /** Regia scelta con le tendine (variante dell'istanza «Regia / …»): puntatore al campo, etichetta della variante. */
  picks?: [string, string][];
  /** Voci aggiunte in fondo a un elenco (copiando la voce `from`) o tolte. `pointer` è l'elenco: «@quizzes/x#questions». */
  ops?: ({ op: 'add'; pointer: string; from: number; to: number } | { op: 'remove'; pointer: string; at: number } | OrderOp)[];
  /** Mappa: ciò che è stato spostato nel frame «Mappa · <città>» (solo le voci cambiate). Posizioni in coordinate della mappa. */
  maps?: MapMove[];
  /** Valori già calcolati per un elemento di una scena (assoluti: riapplicarli non cambia nulla). */
  scenes?: { layout: string; element: string; set: Record<string, number | string> }[];
  /** Per ogni frame «Motion · …»: durata, istanti dei fotogrammi chiave per livello, sottotitoli. */
  motions?: { title: string; d: number; nodes: Record<string, number[]>; captions: [number, number, string][] }[];
};
/**
 * L'elenco com'è adesso in Figma: per ogni posizione, quale voce di prima c'è (la stessa due volte = duplicata, assente = tolta).
 * `pointer` usa le posizioni nuove degli elenchi che lo contengono; `size` è quante voci aveva l'elenco quando Figma era allineato.
 */
export type OrderOp = { op: 'order'; pointer: string; order: number[]; size?: number };
type P2 = { x: number; y: number };
export type MapMove = {
  city: string;
  landmarks?: Record<string, P2>;
  /** Per percorso: partenza e arrivo (primo e ultimo punto), meta a piedi, e crediti/incontri come avanzamento e scostamento. */
  routes?: Record<string, { start?: P2; end?: P2; toward?: P2; pickups?: Record<string, { at: number; offset: number }>; quests?: Record<string, { at: number; offset: number }> }>;
};
export type Change = { collection: string; id: string; notes: string[] };
export const SEQUENCE = '@game#sequence';
/** Quale campo «chi» cambia quando in Figma si scambia l'istanza del personaggio di un campo posa (vuoto: non si cambia). */
export function swapKey(collection: string, path: (string | number)[]): string | undefined {
  const last = path[path.length - 1];
  if (collection === 'dialogues' && path.length === 3 && last === 'pose') return 'speaker';
  if (collection === 'shops' && path.length === 1 && last === 'keeperPose') return 'keeper';
  if (collection === 'trials' && path.length === 1 && last === 'challengerPose') return 'challenger';
  if (collection === 'trials' && path.length === 3 && path[0] === 'roster' && last === 'pose') return 'character';
}
const SWAP_WORD: Record<string, string> = { speaker: 'parla', keeper: 'gestisce', challenger: 'sfida', character: 'in gara' };
export const BOARDS: [string, string[]][] = [
  ['Gioco, messaggi e tema', ['game', 'themes']],
  ['Scaletta e scene', ['@sequence', 'nodes']],
  ['Dialoghi e scelte', ['dialogues', 'choices']],
  ['Prove, quiz e puzzle', ['quizzes', 'puzzles', 'trials']],
  ['Negozi, oggetti e premi', ['shops', 'rewards', 'items']],
  ['Persone, tributo, musica e luoghi', ['characters', 'galleries', 'music', 'cities', 'routes']],
  ['Testi delle scene e sottotitoli', ['layouts', 'timelines']],
];

/** Tutti i campi esposti sulle tavole, scaletta compresa. */
export function allEntries(bag: Bag, collections: string[] = BOARDS.flatMap(([, parts]) => parts)): { collection: string; doc: any; entries: Entry[] }[] {
  const out: { collection: string; doc: any; entries: Entry[] }[] = [], sorted = (c: string) => Object.keys(bag[c] ?? {}).sort().map((id) => bag[c][id]);
  const names = Object.fromEntries(Object.values(bag.characters ?? {}).map((c: any) => [c.id, c.name ?? c.id]));
  // I modelli delle schermate (game.trials.templates) si modificano nei loro frame «Modello · …», come le scene: niente scheda di testi.
  const models = new Set(Object.values(bag.game?.trials?.templates ?? {}) as string[]);
  for (const c of collections) {
    if (c === '@sequence') {
      const titles = Object.fromEntries(sorted('nodes').map((n) => [n.id, n.title]));
      out.push({ collection: c, doc: bag.game, entries: [{ pointer: SEQUENCE, path: ['sequence'], value: sequenceText(bag.game.sequence, titles).replace(/\n/g, BREAK) }] });
    } else for (const d of c === 'game' ? [bag.game] : sorted(c)) {
      if (c === 'layouts' && models.has(d.id)) continue;
      // game.trials.templates sono id di modelli, non testi (la chiave «title» lì è la schermata iniziale)
      out.push({ collection: c, doc: d, entries: entries(c, d.id, d, names).filter((e) => !(c === 'game' && (e.path[0] === 'sequence' || (e.path[0] === 'trials' && e.path[1] === 'templates')))) });
    }
  }
  return out;
}

const short = (s: string) => (s.length > 70 ? s.slice(0, 67) + '…' : s).replace(/\n/g, ' ↵ ');
const near = (a: number, b: number, eps = 0.002) => Math.abs(a - b) <= eps;

/**
 * Modifica `bag` sul posto. `parse(collezione, doc)` restituisce il documento con i valori predefiniti dello schema
 * (serve al motore per ricalcolare dov'erano i fotogrammi chiave). Torna i documenti toccati e ciò che non si è potuto applicare.
 */
export function applyDump(bag: Bag, dump: Dump, parse: (collection: string, doc: any) => any): { changes: Change[]; problems: string[] } {
  const changes = new Map<string, Change>(), problems: string[] = [];
  const note = (collection: string, id: string, text: string) => { const k = collection + '/' + id; if (!changes.has(k)) changes.set(k, { collection, id, notes: [] }); changes.get(k)!.notes.push(text); };
  const docOf = (collection: string, id: string) => (collection === 'game' ? bag.game : bag[collection]?.[id]);

  // 0 · voci aggiunte: prima gli elenchi esterni, poi quelli dentro le voci nuove
  const depthOf = (p: string) => p.split('#')[1]?.split('.').length ?? 0;
  const listOf = (pointer: string) => { const p = parsePointer(pointer), d = p && docOf(p.collection, p.id), list = d && get(d, p!.path.split('.').map((k) => (/^\d+$/.test(k) ? Number(k) : k))); return Array.isArray(list) ? { p: p!, list } : undefined; };
  const ops = dump.ops ?? [];
  // voci riordinate, duplicate o tolte (l'ordine dei gruppi in Figma): prima gli elenchi esterni, così i puntatori interni sono già giusti
  for (const o of ops.filter((x): x is OrderOp => x.op === 'order').sort((a, b) => depthOf(a.pointer) - depthOf(b.pointer))) {
    const t = listOf(o.pointer);
    if (!t) { problems.push(`${o.pointer}: non è un elenco del gioco`); continue; }
    if ((o.size !== undefined && o.size !== t.list.length) || o.order.some((i) => !Number.isInteger(i) || t.list[i] === undefined)) { problems.push(`${o.pointer}: l'elenco nel gioco ha ${t.list.length} voci, in Figma ne risultavano ${o.size ?? '?'}: il file Figma va riallineato`); continue; }
    if (o.order.length === t.list.length && o.order.every((i, k) => i === k)) continue;
    const used = new Set<number>(), ids = new Set(t.list.map((x: any) => x?.id));
    const next = o.order.map((i) => {
      const copy = structuredClone(t.list[i]);
      if (used.has(i) && copy && typeof copy === 'object' && typeof copy.id === 'string') { let k = 2; while (ids.has(`${copy.id}-${k}`)) k++; copy.id = `${copy.id}-${k}`; ids.add(copy.id); }
      used.add(i); return copy;
    });
    const gone = t.list.map((_: unknown, i: number) => i).filter((i: number) => !used.has(i)), twice = o.order.filter((i, k) => o.order.indexOf(i) !== k);
    t.list.splice(0, t.list.length, ...next);
    note(t.p.collection, t.p.id, `${t.p.path}: ${[gone.length ? `tolte le voci ${gone.map((i: number) => i + 1).join(', ')}` : '', twice.length ? `duplicate le voci ${twice.map((i) => i + 1).join(', ')}` : '', `ordine ${o.order.map((i) => i + 1).join(' · ')}`].filter(Boolean).join('; ')}`);
  }
  for (const o of ops.filter((x) => x.op === 'add').sort((a: any, b: any) => depthOf(a.pointer) - depthOf(b.pointer) || a.to - b.to) as { pointer: string; from: number; to: number }[]) {
    const t = listOf(o.pointer);
    if (!t) { problems.push(`${o.pointer}: non è un elenco del gioco`); continue; }
    if (t.list[o.from] === undefined || o.to !== t.list.length) { problems.push(`${o.pointer}: voce ${o.to + 1} non aggiunta (l'elenco ha ${t.list.length} voci: il file Figma va riallineato)`); continue; }
    const copy = structuredClone(t.list[o.from]);
    if (copy && typeof copy === 'object' && typeof copy.id === 'string') { let k = 2; while (t.list.some((x: any) => x?.id === `${copy.id}-${k}`)) k++; copy.id = `${copy.id}-${k}`; }
    t.list.push(copy); note(t.p.collection, t.p.id, `${t.p.path}: aggiunta la voce ${o.to + 1} (copia della ${o.from + 1})`);
  }

  // 1 · testi e valori delle tavole
  const expected = allEntries(bag).flatMap((x) => x.entries), current = new Map(expected.map((e) => [e.pointer, figmaText(e.value)])), seen = new Map<string, string>();
  for (const [name, text] of dump.texts ?? []) {
    if (!current.has(name)) { problems.push(`${name}: livello che il gioco non conosce (rinominato o rimasto da una versione vecchia)`); continue; }
    if (seen.has(name) && seen.get(name) !== text) { problems.push(`${name}: due livelli con lo stesso nome e testi diversi`); continue; }
    seen.set(name, text);
    if (current.get(name) === text) continue;
    const p = parsePointer(name)!, d = docOf(p.collection, p.id);
    if (name === SEQUENCE) {
      const next = parseSequence(text), unknown = next.filter((id) => !bag.nodes[id]);
      if (unknown.length) { problems.push(`Scaletta: scene inesistenti → ${unknown.join(', ')}`); continue; }
      bag.game.sequence = next; note('game', '', `scaletta: ${next.length} scene`); continue;
    }
    const key = p.path.split('.').at(-1)!;
    if (NAMED_REFS[p.collection]?.has(key)) { // chi sfida, scritto col nome: nel gioco va l'id del personaggio
      const who = characterOf(text, bag.characters ?? {});
      if (!who) { problems.push(`${name}: «${text.trim()}» non è un personaggio del gioco (scrivi il nome come nella pagina «Persone»)`); continue; }
      const parent = get(d, p.path.split('.').slice(0, -1).map((k) => (/^\d+$/.test(k) ? Number(k) : k)));
      if (parent[key] !== who) { note(p.collection, p.id, `${p.path}: ${current.get(name)} → ${bag.characters[who].name}`); parent[key] = who; }
      continue;
    }
    const r = apply(d, p.path, text);
    if (r.error) problems.push(`${name}: ${r.error}`); else if (r.changed) note(p.collection, p.id, `${p.path}: «${short(current.get(name)!)}» → «${short(text)}»`);
  }
  // pose scelte con le varianti: devono esistere per quel personaggio
  if (dump.poses?.length) {
    const fields = new Map(poseFields(bag).map((f) => [f.pointer, f]));
    for (const [name, pose, character] of dump.poses) {
      const f = fields.get(name), p = parsePointer(name);
      if (!f || !p) { problems.push(`${name}: posa che il gioco non conosce (rinominata o rimasta da una versione vecchia)`); continue; }
      const who = bag.characters[f.character];
      const d = docOf(p.collection, p.id), parent = get(d, f.path.slice(0, -1));
      // Chi parla, chi gestisce il negozio, chi sfida: si cambia scambiando l'istanza con quella di un altro personaggio.
      if (character !== undefined && character !== f.character) {
        const swap = bag.characters[character], who2 = swapKey(p.collection, f.path);
        if (!who2 || !swap) { problems.push(`${name}: qui c'è ${who.name}; in Figma è stato messo un altro personaggio. Si cambia solo chi parla in una battuta, chi gestisce un negozio e chi sfida in una prova`); continue; }
        if (!swap.poses?.[pose]) { problems.push(`${name}: ${swap.name} non ha la posa «${pose}»`); continue; }
        parent[who2] = swap.id; parent[f.path[f.path.length - 1]] = pose; note(p.collection, p.id, `${p.path}: ${SWAP_WORD[who2]} ${swap.name} (prima ${who.name}), posa «${pose}»`); continue;
      }
      if (!who.poses?.[pose]) { problems.push(`${name}: ${who.name} non ha la posa «${pose}»`); continue; }
      if (f.pose === pose) continue;
      parent[f.path[f.path.length - 1]] = pose; note(p.collection, p.id, `${p.path}: posa «${f.pose}» → «${pose}»`);
    }
  }
  // regia delle battute: le tendine «Regia / …»
  if (dump.picks?.length) {
    const fields = new Map(directionFields(bag).map((f) => [f.pointer, f]));
    for (const [name, label] of dump.picks) {
      const f = fields.get(name), p = parsePointer(name);
      if (!f || !p) { problems.push(`${name}: campo di regia che il gioco non conosce (rinominato o rimasto da una versione vecchia)`); continue; }
      if (f.label === label) continue;
      const v = valueOfLabel(f.key, label);
      if (v === undefined) { problems.push(`${name}: «${label}» non è un ${DIRECTION[f.key].prop.toLowerCase()} del gioco`); continue; }
      const parent = get(docOf(p.collection, p.id), f.path.slice(0, -1));
      if (v === null) delete parent[f.key]; else parent[f.key] = v;
      note(p.collection, p.id, `${p.path}: ${DIRECTION[f.key].prop.toLowerCase()} «${f.label}» → «${label}»`);
    }
  }
  // voci tolte: dal fondo, così le posizioni restano valide
  for (const o of ops.filter((x) => x.op === 'remove').sort((a: any, b: any) => depthOf(b.pointer) - depthOf(a.pointer) || b.at - a.at) as { pointer: string; at: number }[]) {
    const t = listOf(o.pointer);
    if (!t || t.list[o.at] === undefined) { problems.push(`${o.pointer}: la voce ${o.at + 1} da togliere non c'è`); continue; }
    t.list.splice(o.at, 1); note(t.p.collection, t.p.id, `${t.p.path}: tolta la voce ${o.at + 1}`);
  }
  const after = allEntries(bag).reduce((n, x) => n + x.entries.length, 0);
  if (dump.count !== undefined && dump.count !== after) problems.push(`In Figma ci sono ${dump.count} campi, il gioco ne ha ${after}: le tavole vanno rigenerate (figma:push) dopo il rientro.`);

  // 2 · variabili del tema: «colors/accent», «sizes/radius». Se anche il testo sulla tavola è cambiato, vince la variabile.
  const theme = bag.themes?.default;
  if (theme) for (const [name, value] of Object.entries(dump.variables ?? {})) {
    const [group, key] = name.split('/'), old = theme[group]?.[key];
    if (old === undefined) continue;
    const next = typeof value === 'number' ? value : value && typeof value === 'object' && 'r' in value ? toHex(value as any) : undefined;
    if (next === undefined || String(next).toLowerCase() === String(old).toLowerCase()) continue;
    theme[group][key] = next; note('themes', 'default', `${group}.${key}: ${old} → ${next} (variabile)`);
  }

  // 3 · scene (e modelli delle schermate): posizione, misure, rotazione, opacità, testo, corpo del testo e immagine (posa, fondale, oggetto) di un elemento
  const SCENE = new Set(['x', 'y', 'width', 'height', 'rotation', 'opacity', 'text', 'assetId', 'fontSize']);
  for (const s of dump.scenes ?? []) {
    const el = bag.layouts?.[s.layout]?.elements?.find((e: any) => e.id === s.element);
    if (!el) { problems.push(`Scena ${s.layout}: l'elemento «${s.element}» non c'è più`); continue; }
    for (const [k, v] of Object.entries(s.set)) {
      if (!SCENE.has(k) || (k === 'assetId' && el.kind !== 'image') || (k === 'text' || k === 'assetId' ? typeof v !== 'string' || (k === 'assetId' && !v) : typeof v !== 'number' || !Number.isFinite(v))) { problems.push(`Scena ${s.layout} · ${el.name}: «${k}» non si può riportare`); continue; }
      const old = el[k] ?? (k === 'opacity' ? 1 : k === 'rotation' ? 0 : undefined);
      if (old === v || (typeof v === 'number' && typeof old === 'number' && near(old, v, 0.01))) continue;
      el[k] = v; note('layouts', s.layout, `${el.name} · ${k}: ${typeof old === 'string' ? '«' + short(old) + '»' : old} → ${typeof v === 'string' ? '«' + short(v) + '»' : v}`);
    }
  }

  // 3b · mappa e guida: luoghi, partenza/arrivo dei percorsi, meta a piedi, crediti e incontri
  const xy = (p: any) => p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: Math.round(p.x), y: Math.round(p.y) } : undefined;
  const same = (a: any, b: any) => a && b && a.x === b.x && a.y === b.y;
  for (const m of dump.maps ?? []) {
    const city = bag.cities?.[m.city];
    if (!city) { problems.push(`Mappa «${m.city}»: nel gioco non c'è questa città`); continue; }
    for (const [id, p] of Object.entries(m.landmarks ?? {})) {
      const l = city.landmarks?.find((x: any) => x.id === id), v = xy(p);
      if (!l || !v) { problems.push(`Mappa: il luogo «${id}» non c'è nel gioco`); continue; }
      if (l.x === v.x && l.y === v.y) continue;
      note('cities', city.id, `${l.label || id}: (${l.x}, ${l.y}) → (${v.x}, ${v.y})`); l.x = v.x; l.y = v.y;
    }
    for (const [id, r] of Object.entries(m.routes ?? {})) {
      const route = bag.routes?.[id];
      if (!route || route.city !== city.id) { problems.push(`Mappa: il percorso «${id}» non c'è nel gioco`); continue; }
      const ends: [keyof typeof r, number, string][] = [['start', 0, 'partenza'], ['end', route.points.length - 1, 'arrivo']];
      for (const [k, i, what] of ends) { const v = xy(r[k]); if (v && !same(route.points[i], v)) { note('routes', id, `${what}: (${route.points[i].x}, ${route.points[i].y}) → (${v.x}, ${v.y})`); route.points[i] = v; } }
      const t = xy(r.toward);
      if (t && route.walkIn && !same(route.walkIn.toward, t)) { note('routes', id, `a piedi verso: → (${t.x}, ${t.y})`); route.walkIn.toward = t; }
      for (const [list, what] of [['pickups', 'credito'], ['quests', 'incontro']] as const) for (const [pid, a] of Object.entries(r[list] ?? {})) {
        const it = route[list]?.find((x: any) => x.id === pid);
        if (!it || !Number.isFinite(a.at) || !Number.isFinite(a.offset)) { problems.push(`Mappa · ${id}: ${what} «${pid}» non c'è nel gioco`); continue; }
        const at = Math.max(0, Math.min(1, Math.round(a.at * 1000) / 1000)), lim = list === 'pickups' ? 1 : 2, off = Math.max(-lim, Math.min(lim, Math.round(a.offset * 100) / 100));
        if (Math.abs(it.at - at) < 0.002 && Math.abs(it.offset - off) < 0.02) continue;
        note('routes', id, `${what} ${pid}: a ${Math.round(it.at * 100)}% → ${Math.round(at * 100)}%, scostamento ${it.offset} → ${off}`); it.at = at; it.offset = off;
      }
    }
  }

  // 4 · filmati: gli stessi fotogrammi chiave, spostati sulla timeline di Figma, spostano inizio e durata dei clip
  for (const m of dump.motions ?? []) {
    const tl = Object.values(bag.timelines ?? {}).find((t: any) => t.title === m.title) as any;
    const scene = tl && Object.values(bag.nodes).find((n: any) => n.timeline === tl.id) as any, layout = scene && bag.layouts[scene.layout];
    if (!tl || !layout) { problems.push(`Filmato «${m.title}»: nel gioco non c'è una timeline con questo titolo`); continue; }
    const P = parse('layouts', layout), base = motionOf(P, parse('timelines', tl)), ms = (s: number) => Math.round(s * 1000);
    const nameOf = (target: string) => (target === CAMERA ? CAMERA : P.elements.find((e: any) => e.id === target)?.name);
    for (const [name, fields] of Object.entries(base.tracks)) {
      const before = keyTimes(fields), after = m.nodes[name];
      if (!after) { problems.push(`Filmato «${m.title}»: il livello «${name}» non ha più fotogrammi chiave, non riportato`); continue; }
      if (after.length !== before.length) { problems.push(`Filmato «${m.title}» · ${name}: i fotogrammi chiave erano ${before.length}, ora sono ${after.length}. Aggiunte e cancellazioni le fa l’agente`); continue; }
      if (before.every((t, i) => near(t, after[i]))) continue;
      const w = warp(before, after);
      for (const c of liveClips(tl)) {
        if (nameOf(c.target) !== name || c.type === 'caption') continue;
        const a = c.startMs / 1000, b = a + c.durationMs / 1000, a2 = w(a), b2 = w(b), next: Record<string, number> = { startMs: Math.max(0, ms(a2)), durationMs: Math.max(1, ms(b2 - a2)) };
        if (c.type === 'show') { if (c.fadeInMs) next.fadeInMs = Math.max(0, ms(w(a + c.fadeInMs / 1000) - a2)); if (c.fadeOutMs) next.fadeOutMs = Math.max(0, ms(b2 - w(b - c.fadeOutMs / 1000))); }
        for (const [k, v] of Object.entries(next)) if (Math.abs(c[k] - v) > 2) { note('timelines', tl.id, `${name} · ${c.id} · ${k}: ${c[k]} → ${v}`); c[k] = v; }
      }
    }
    const caps = liveClips(tl).filter((c) => c.type === 'caption');
    if (caps.length !== m.captions.length) problems.push(`Filmato «${m.title}»: i sottotitoli erano ${caps.length}, ora sono ${m.captions.length}. Aggiunte e cancellazioni le fa l’agente`);
    else caps.forEach((c, i) => {
      const [a, b, text] = m.captions[i], next: Record<string, number | string> = { startMs: ms(a), durationMs: Math.max(1, ms(b - a)), text };
      for (const [k, v] of Object.entries(next)) if (typeof v === 'string' ? (c[k] ?? '') !== v : Math.abs(c[k] - v) > 2) { note('timelines', tl.id, `sottotitolo ${i + 1} · ${k}: ${typeof v === 'string' ? '«' + short(String(c[k] ?? '')) + '» → «' + short(v) + '»' : c[k] + ' → ' + v}`); c[k] = v; }
    });
    if (Math.abs(tl.durationMs - ms(m.d)) > 2) { note('timelines', tl.id, `durata: ${tl.durationMs} → ${ms(m.d)}`); tl.durationMs = ms(m.d); }
  }
  return { changes: [...changes.values()], problems };
}
