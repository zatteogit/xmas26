// Impagina le tavole dei contenuti appena importate (contenuti-N.svg) nella pagina «Contenuti» di Figma.
// Uso (connettore Figma, use_figma): anteporre `const PAGE = '<id pagina>'; const TITLES = <contenuti-tavole.json>;` e incollare.
// Ogni gruppo «card:…» diventa una scheda in auto layout; i livelli di testo «@…» restano gli stessi (nome = puntatore al campo).
// Si può rilanciare: lavora solo sulle tavole ancora grezze e sostituisce quelle già impaginate con lo stesso numero.
const page = await figma.getNodeByIdAsync(PAGE);
await figma.setCurrentPageAsync(page);
for (const s of ['Regular', 'Semi Bold', 'Bold']) await figma.loadFontAsync({ family: 'Inter', style: s });
const vars = Object.fromEntries((await figma.variables.getLocalVariablesAsync()).map((v) => [v.name, v]));
const styles = Object.fromEntries((await figma.getLocalTextStylesAsync()).map((s) => [s.name, s.id]));
const paint = (name) => [figma.variables.setBoundVariableForPaint({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }, 'color', vars['colors/' + name])];
const W = 1500, LABEL = 300, PAD = 48, CARD_PAD = 28;
const text = async (chars, style, color) => { const t = figma.createText(); t.characters = chars; await t.setTextStyleIdAsync(styles[style]); t.fills = paint(color); return t; };
const fill = (n) => { n.layoutSizingHorizontal = 'FILL'; };
const HEX = /^#[0-9a-f]{6}$/i;
const out = [];
const raw = page.children.filter((n) => /^contenuti-\d+/.test(n.name)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
for (const src of raw) {
  const n = Number(src.name.match(/\d+/)[0]);
  const name = `${n} · ${TITLES[n - 1]}`;
  const old = page.children.find((c) => c.name === name); if (old) old.remove();
  const board = figma.createAutoLayout('VERTICAL', { name, itemSpacing: 28 });
  board.paddingLeft = board.paddingRight = board.paddingTop = board.paddingBottom = PAD;
  board.fills = paint('bg'); board.cornerRadius = 32;
  board.resize(W, 100); board.primaryAxisSizingMode = 'AUTO'; board.counterAxisSizingMode = 'FIXED';
  board.x = 200 + (n - 1) * (W + 120); board.y = 700;
  board.appendChild(await text(TITLES[n - 1], 'Tavole/Titolo tavola', 'accent2'));
  let fields = 0;
  for (const g of src.findAll((x) => x.name.startsWith('card:'))) {
    const card = figma.createAutoLayout('VERTICAL', { name: g.name.slice(5), itemSpacing: 12 });
    card.paddingLeft = card.paddingRight = card.paddingTop = card.paddingBottom = CARD_PAD;
    card.fills = paint('surface'); card.cornerRadius = 20;
    board.appendChild(card); fill(card);
    const title = await text(g.name.slice(5), 'Tavole/Titolo scheda', 'text'); card.appendChild(title); fill(title); title.textAutoResize = 'HEIGHT';
    let label = null;
    for (const t of g.findAll((x) => x.type === 'TEXT')) {
      if (!t.name.startsWith('@')) { label = t; continue; }
      const row = figma.createAutoLayout('HORIZONTAL', { name: 'riga', itemSpacing: 20 });
      row.counterAxisAlignItems = 'MIN'; row.fills = []; card.appendChild(row); fill(row);
      if (label) { row.appendChild(label); label.name = 'etichetta'; await label.setTextStyleIdAsync(styles['Tavole/Etichetta']); label.fills = paint('muted'); label.resize(LABEL, label.height); label.textAutoResize = 'HEIGHT'; label.locked = true; }
      if (HEX.test(t.characters) && t.name.includes('#colors.')) { // campione legato alla variabile del tema
        const sw = figma.createRectangle(); sw.name = 'campione'; sw.resize(24, 24); sw.cornerRadius = 6; sw.fills = paint(t.name.split('#colors.')[1]);
        sw.strokes = paint('muted'); sw.strokeWeight = 1; row.appendChild(sw);
      }
      row.appendChild(t); t.characters = t.characters.split(' ↵ ').join('\n');
      await t.setTextStyleIdAsync(styles['Tavole/Valore']); t.fills = paint('text');
      t.resize(200, t.height); t.textAutoResize = 'HEIGHT'; t.layoutSizingHorizontal = 'FILL';
      label = null; fields++;
    }
  }
  src.remove();
  out.push({ id: board.id, name, cards: board.children.length - 1, fields, height: Math.round(board.height) });
}
// Istruzioni in testa alla pagina (ricreate a ogni giro).
// Dopo questo script vanno lanciati group-items.figma.js (voci in riquadri) e scaletta-titles.figma.js (scaletta a righe, titoli in variabili).
const HOW = ['Doppio clic su un testo bianco e scrivi: quello è il contenuto del gioco. Le etichette grigie sono bloccate.',
  'Battute, risposte, domande, oggetti, effetti: ogni voce è un riquadro. Trascinalo per cambiare l’ordine, ⌘D per duplicarlo, Canc per toglierlo. L’ordine in Figma è l’ordine nel gioco.',
  'Scaletta (tavola 2): una riga per tappa — filmati, guide in mappa, dialoghi, minigiochi, negozi, premi. Trascina le righe per cambiare l’ordine.',
  'Titoli delle tappe e dei dialoghi: variabili «Testi del gioco». Li cambi una volta e si aggiornano sia nella scaletta sia nelle schede.',
  'Caselle: «sì» o «no». Valori: solo il numero. Campo vuoto: ∅. A capo: Invio. Non rinominare i livelli che iniziano con @: sono l’indirizzo del campo nel gioco.',
  'Colori e misure del tema: variabili «Tema · default». Caratteri: stili «Gioco/…».',
  'Per riportare le modifiche nel gioco: plugin «GigiGTA · Invia al gioco», oppure chiedilo a Claude o Codex. Tappe o personaggi nuovi: chiedilo a Claude o Codex.'];
const prev = page.children.find((c) => c.name === 'Come si modifica'); if (prev) prev.remove();
const how = figma.createAutoLayout('VERTICAL', { name: 'Come si modifica', itemSpacing: 16 });
how.paddingLeft = how.paddingRight = how.paddingTop = how.paddingBottom = PAD; how.fills = paint('surface'); how.cornerRadius = 32;
how.resize(W, 100); how.primaryAxisSizingMode = 'AUTO'; how.counterAxisSizingMode = 'FIXED'; how.x = 200; how.y = 120; page.insertChild(0, how);
how.appendChild(await text('Contenuti del gioco · come si modifica', 'Tavole/Titolo tavola', 'accent'));
for (const line of HOW) { const t = await text(`•  ${line}`, 'Tavole/Nota', 'text'); how.appendChild(t); fill(t); t.textAutoResize = 'HEIGHT'; }
// Impronte dei testi così come sono ora: diff-content.figma.js le usa per trovare ciò che è cambiato da questo momento.
const fingerprint = (name, t) => { let h = 0x811c9dc5; const s = name + '\u0000' + t; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
const marks = page.findAllWithCriteria({ types: ['TEXT'] }).filter((t) => t.name.startsWith('@')).map((t) => fingerprint(t.name, t.characters));
const stale = page.children.find((c) => c.name === 'impronte (non toccare)'); if (stale) stale.remove();
const base = figma.createText(); base.name = 'impronte (non toccare)'; base.fontSize = 1; base.characters = marks.join(' '); base.x = 200; base.y = 60; base.visible = false; base.locked = true; page.appendChild(base);
return { boards: out, how: how.id, fingerprints: marks.length };
