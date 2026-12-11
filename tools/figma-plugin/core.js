// —— Lettura delle modifiche (stesso codice nel plugin e, per le prove, in use_figma) ——
const fingerprint = (name, t) => { let h = 0x811c9dc5; const s = name + '\u0000' + t; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
const r1 = (n) => Math.round(n * 10) / 10;
const r3 = (n) => Math.round(n * 1000) / 1000;
const geo = (c, f) => { const b = c.absoluteBoundingBox, o = f.absoluteBoundingBox; return [r1(b.x - o.x), r1(b.y - o.y), r1(b.width), r1(b.height), r1(c.rotation), Math.round(c.opacity * 100) / 100]; };
const pageNamed = async (part) => { const p = figma.root.children.find((x) => x.name.includes(part)); if (p) await p.loadAsync(); return p; };
const turn = (a) => Math.abs(((a % 180) + 180) % 180) < 0.5 || Math.abs(((a % 180) + 180) % 180 - 180) < 0.5; // 0° o 180°: il riquadro coincide con l'elemento

async function scanContent(out, log) {
  const page = await pageNamed('Contenuti del gioco');
  if (!page) { log.push('✗ Non trovo la pagina «Contenuti del gioco»'); return; }
  const base = page.children.find((c) => c.name === 'impronte (non toccare)');
  if (!base || base.type !== 'TEXT') { log.push('✗ Contenuti: manca il livello «impronte (non toccare)»: le tavole vanno rigenerate'); return; }
  const known = new Set(base.characters.split(' '));
  const layers = page.findAllWithCriteria({ types: ['TEXT'] }).filter((t) => t.name.startsWith('@'));
  out.count = layers.length;
  out.texts = layers.filter((t) => !known.has(fingerprint(t.name, t.characters))).map((t) => [t.name, t.characters]);
  const col = (await figma.variables.getLocalVariableCollectionsAsync()).find((c) => c.name === 'Tema · default');
  out.variables = {};
  if (col) for (const v of await figma.variables.getLocalVariablesAsync()) if (v.variableCollectionId === col.id) out.variables[v.name] = v.valuesByMode[col.modes[0].modeId];
  log.push(out.texts.length ? `Contenuti: ${out.texts.length} ${out.texts.length === 1 ? 'testo cambiato' : 'testi cambiati'}` : 'Contenuti: nessun testo cambiato');
  for (const [name, text] of out.texts.slice(0, 12)) log.push('   ' + name.replace(/^@/, '') + ' → ' + text.replace(/\n/g, ' ↵ ').slice(0, 60));
  if (out.texts.length > 12) log.push(`   … e altri ${out.texts.length - 12}`);
}

async function scanScenes(out, log) {
  const page = await pageNamed('Scene e filmati');
  if (!page) { log.push('✗ Non trovo la pagina «Scene e filmati»'); return; }
  const base = page.children.find((c) => c.name === 'impronte scene (non toccare)');
  if (!base || base.type !== 'TEXT') { log.push('✗ Scene: manca il livello «impronte scene (non toccare)»'); return; }
  const BASE = JSON.parse(base.characters); out.scenes = [];
  for (const [title, scene] of Object.entries(BASE)) {
    const f = page.children.find((n) => n.type === 'FRAME' && n.name === title);
    if (!f) { log.push(`✗ Scene: non trovo il frame «${title}» (rinominato?)`); continue; }
    for (const [name, b] of Object.entries(scene.els)) {
      const c = f.children.find((x) => x.name === name);
      if (!c) { log.push(`✗ ${title}: non trovo «${name}» (rinominato o cancellato: si fa nello Studio)`); continue; }
      const [x0, y0, w0, h0, rot0, op0] = b.fig, [x1, y1, w1, h1, rot1, op1] = geo(c, f), [ax, ay] = b.a, [ex, ey, ew, eh, erot] = b.el, set = {};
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

async function scanMotions(out, log) {
  const page = await pageNamed('Scene e filmati');
  if (!page) return;
  out.motions = [];
  for (const f of page.children) {
    if (f.type !== 'FRAME' || !f.name.startsWith('Motion · ')) continue;
    const world = f.children.find((c) => c.name === 'Mondo (camera)'), nodes = {};
    const times = (n) => { const all = []; const tracks = n.manualKeyframeTracks || {}; for (const k of Object.keys(tracks)) { const b = tracks[k]; if (b && b.keyframes) for (const kf of b.keyframes) all.push(r3(kf.timelinePosition)); } return [...new Set(all)].sort((a, b) => a - b); };
    if (world) { const t = times(world); if (t.length) nodes['@camera'] = t; }
    for (const c of (world || f).children) { if (c.name === 'Sottotitoli') continue; const t = times(c); if (t.length) nodes[c.name] = t; }
    const box = f.children.find((c) => c.name === 'Sottotitoli'), captions = [];
    if (box && 'children' in box) for (const c of box.children) {
      const t = times(c), texts = 'findAllWithCriteria' in c ? c.findAllWithCriteria({ types: ['TEXT'] }) : [];
      if (t.length >= 3 && texts.length) captions.push([t.length >= 4 ? t[1] : t[0], t[t.length - 1], texts[texts.length - 1].characters]);
    }
    out.motions.push({ title: f.name.slice(9), d: f.timelines[0] ? r3(f.timelines[0].duration) : 0, nodes, captions });
  }
  log.push(`Filmati: ${out.motions.length} letti (tempi e sottotitoli: le differenze le calcola il gioco)`);
}

async function scan(opts) {
  const out = {}, log = [];
  if (opts.content) await scanContent(out, log);
  if (opts.scenes) await scanScenes(out, log);
  if (opts.motions) await scanMotions(out, log);
  return { dump: out, log };
}
