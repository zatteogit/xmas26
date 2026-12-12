// Pagina «1 · Contenuti del gioco»: ogni voce di un elenco (battuta, risposta, domanda, voce di negozio…) diventa un gruppo
// «@collezione/id#elenco.N» con dentro le sue righe. L'ordine dei gruppi è l'ordine nel gioco: si spostano, si duplicano (⌘D)
// e si cancellano come livelli qualsiasi; il plugin lo legge (vedi tools/figma-plugin/code.ts, «Voci degli elenchi»).
// Etichette senza numeri, intestazioni delle schede senza titoli che possono invecchiare (tipo · id), nota sulla posa una volta sola
// come annotazione. Scrive in «impronte (non toccare)» quante voci ha ogni elenco (len:…=N). Si può rilanciare: salta ciò che è già fatto.
// Uso: use_figma con questo file (DRY = true per vedere soltanto che cosa farebbe).
const DRY = false;
const SINGULAR = { Battute: 'Battuta', Risposte: 'Risposta', Domande: 'Domanda', Voci: 'Voce', Sfide: 'Sfida', Premi: 'Premio', Oggetti: 'Oggetto', Colori: 'Colore', Luoghi: 'Luogo',
  Missioni: 'Missione', Effetti: 'Effetto', Comparse: 'Comparsa', Scatti: 'Scatto', Coppie: 'Coppia', Provocazioni: 'Provocazione', Incarichi: 'Incarico', Offerte: 'Offerta', Squadra: 'Nella squadra',
  'Premio di consolazione': 'Premio di consolazione', Richiede: 'Requisito', Clip: 'Clip', Post: 'Post', Domanda: 'Domanda', Sottotitoli: 'Sottotitolo', Ingresso: 'Ingresso', Elementi: 'Elemento', Radio: 'Stazione' };
const POSE_NOTE = /^Seleziona la figura/;
const page = figma.root.children.find((p) => p.name.includes('Contenuti del gioco'));
await figma.setCurrentPageAsync(page);
await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
await figma.loadFontAsync({ family: 'Inter', style: 'Bold' });
const isField = (n) => (n.type === 'TEXT' || n.type === 'INSTANCE') && n.name.startsWith('@');
const chainOf = (name) => { const cut = name.indexOf('#'), head = name.slice(0, cut + 1), segs = name.slice(cut + 1).split('.'), out = []; segs.forEach((s, i) => { if (i > 0 && /^\d+$/.test(s)) out.push(head + segs.slice(0, i + 1).join('.')); }); return out; };
const isItem = (n) => n.type === 'FRAME' && n.name.startsWith('@') && /\.\d+$/.test(n.name);
const report = { groups: 0, rows: 0, labels: 0, notes: 0, cards: 0, split: [], annotated: '' };
const fontsOf = async (t) => { for (const s of t.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(s.fontName); };
let firstPose = null;
for (const board of page.children.filter((c) => c.type === 'FRAME' && /^\d · /.test(c.name))) {
  for (const card of board.children.filter((c) => c.type === 'FRAME')) {
    // intestazione: tipo · id (l'id non cambia; il titolo sta nel campo «Titolo» e lì si modifica)
    const m = /^(.+?) · .*\(([^)]+)\)\s*$/.exec(card.name);
    if (m) {
      const id = m[2] === 'game' ? '' : m[2].split('/').slice(1).join('/'), name = id ? `${m[1]} · ${id}` : m[1];
      const head = card.children.find((c) => c.type === 'TEXT' && !isField(c));
      if (card.name !== name) { report.cards++; if (!DRY) { card.name = name; if (head) { await fontsOf(head); const was = head.locked; head.locked = false; head.characters = name; head.name = name; head.locked = was; } } }
    }
    const rows = card.children.filter((c) => c.type === 'FRAME' && c.name === 'riga');
    const at = new Map(), whole = new Set();
    for (const r of rows) { const f = r.children.find(isField); if (f) for (const c of chainOf(f.name)) { const k = c.replace(/\.\d+$/, ''); if (!at.has(k)) at.set(k, new Set()); at.get(k).add(Number(/\d+$/.exec(c)[0])); } }
    for (const [k, idx] of at) if ([...idx].every((i) => i < idx.size)) whole.add(k);
    const stack = [], made = new Set();
    for (const row of rows) {
      const f = row.children.find(isField);
      if (!f) continue;
      if (f.type === 'INSTANCE' && !firstPose) firstPose = f;
      for (const n of row.children.filter((c) => c.type === 'TEXT' && c.name === 'nota' && POSE_NOTE.test(c.characters))) { report.notes++; if (!DRY) n.remove(); }
      // un elenco con voci senza testi (in Figma non compaiono) non si può riordinare da qui: niente gruppi da quel livello in giù
      const chain = chainOf(f.name), cut = chain.findIndex((c) => !whole.has(c.replace(/\.\d+$/, '')));
      if (cut >= 0) chain.length = cut;
      const label = row.children.find((c) => c.type === 'TEXT' && c.name === 'etichetta'), parts = label ? label.characters.split(' › ') : [];
      if (!chain.length) continue;
      let k = 0;
      while (k < stack.length && k < chain.length && stack[k].path === chain[k]) k++;
      stack.length = k;
      for (let j = k; j < chain.length; j++) {
        if (made.has(chain[j])) report.split.push(chain[j]); // righe della stessa voce non vicine: andrebbero riordinate a mano
        made.add(chain[j]);
        if (DRY) { stack.push({ path: chain[j] }); report.groups++; continue; }
        const parent = j === 0 ? card : stack[j - 1].frame;
        const g = figma.createAutoLayout('VERTICAL', { name: chain[j], itemSpacing: Math.max(6, card.itemSpacing || 8) });
        g.paddingLeft = g.paddingRight = 16; g.paddingTop = g.paddingBottom = 12; g.cornerRadius = 10;
        g.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 }, opacity: 0.04 }];
        g.strokes = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 }, opacity: 0.16 }]; g.strokeWeight = 1;
        if (j === 0) parent.insertChild(parent.children.indexOf(row), g); else parent.appendChild(g);
        g.layoutSizingHorizontal = row.layoutSizingHorizontal === 'FILL' ? 'FILL' : 'HUG';
        // intestazione della voce: il nome dell'elenco al singolare, senza numero
        const nums = parts.map((p, i) => (/^\d+$/.test(p) ? i : -1)).filter((i) => i >= 0), plural = parts[nums[j] - 1] || '', title = label ? label.clone() : figma.createText();
        g.appendChild(title);
        title.locked = false; title.fontName = { family: 'Inter', style: 'Bold' }; title.characters = SINGULAR[plural] || plural || 'Voce'; title.name = 'voce'; title.locked = true;
        stack.push({ path: chain[j], frame: g });
        report.groups++;
      }
      report.rows++;
      if (DRY) continue;
      const target = stack[chain.length - 1].frame, sizing = row.layoutSizingHorizontal;
      target.appendChild(row);
      if (sizing === 'FILL') row.layoutSizingHorizontal = 'FILL';
      // etichetta: solo ciò che viene dopo l'ultimo numero
      if (label) {
        const last = parts.reduce((at, p, i) => (/^\d+$/.test(p) ? i : at), -1), rest = parts.slice(last + 1).join(' › ') || 'Testo';
        if (rest !== label.characters) { await fontsOf(label); const was = label.locked; label.locked = false; label.characters = rest; label.locked = was; report.labels++; }
      }
    }
  }
}
// la nota sulla posa, una volta sola, come annotazione Figma
if (firstPose && !DRY) {
  try { firstPose.annotations = [{ label: 'Per cambiare posa: seleziona la figura e scegli «Posa» nel pannello a destra. Vale per tutte le figure delle tavole.' }]; report.annotated = firstPose.name; } catch (e) { report.annotated = 'annotazione non riuscita: ' + e.message; }
}
// quante voci ha ogni elenco: serve al plugin per riconoscere le voci tolte
const base = page.children.find((c) => c.name === 'impronte (non toccare)');
const lens = new Map();
for (const g of page.findAllWithCriteria({ types: ['FRAME'] }).filter(isItem)) { const k = g.name.replace(/\.\d+$/, ''); lens.set(k, (lens.get(k) || 0) + 1); }
const tokens = base.characters.split(' ').filter((t) => t && !t.startsWith('len:'));
if (!DRY) { await fontsOf(base); base.locked = false; base.characters = [...tokens, ...Array.from(lens, ([k, n]) => `len:${k}=${n}`)].join(' '); base.locked = true; }
report.lists = lens.size;
return report;
