// Tema del gioco → variabili e stili di testo di Figma. Si può rilanciare: aggiorna ciò che esiste, non duplica.
// Uso (connettore Figma, use_figma): anteporre `const THEME = <content/themes/default.json>;` e incollare questo file.
// Le variabili si chiamano come i campi del tema («colors/accent», «sizes/radius»): pull-content le rilegge da lì.
const NAME = 'Tema · ' + THEME.id;
const cols = await figma.variables.getLocalVariableCollectionsAsync();
const col = cols.find((c) => c.name === NAME) || figma.variables.createVariableCollection(NAME);
const mode = col.modes[0].modeId;
const all = await figma.variables.getLocalVariablesAsync();
const mine = Object.fromEntries(all.filter((v) => v.variableCollectionId === col.id).map((v) => [v.name, v]));
const rgb = (h) => ({ r: parseInt(h.slice(1, 3), 16) / 255, g: parseInt(h.slice(3, 5), 16) / 255, b: parseInt(h.slice(5, 7), 16) / 255 });
const SCOPES = { radius: ['CORNER_RADIUS'], gap: ['GAP'], text: ['FONT_SIZE'], title: ['FONT_SIZE'], small: ['FONT_SIZE'] };
const made = [];
const ensure = (name, type, value, scopes) => {
  const v = mine[name] || figma.variables.createVariable(name, col, type);
  if (!mine[name]) made.push(name);
  v.setValueForMode(mode, value); v.scopes = scopes; mine[name] = v; return v;
};
for (const [k, hex] of Object.entries(THEME.colors)) ensure('colors/' + k, 'COLOR', rgb(hex), ['ALL_FILLS', 'STROKE_COLOR', 'EFFECT_COLOR']);
for (const [k, n] of Object.entries(THEME.sizes)) ensure('sizes/' + k, 'FLOAT', n, SCOPES[k] || ['WIDTH_HEIGHT']);

// Stili di testo: il primo font del tema se Figma lo ha, altrimenti Inter (e lo si dice nel risultato).
const fonts = await figma.listAvailableFontsAsync();
const pick = (stack, style) => {
  for (const fam of stack.split(',').map((s) => s.trim().replace(/^'|'$/g, ''))) {
    const f = fonts.filter((x) => x.fontName.family === fam);
    if (f.length) return (f.find((x) => x.fontName.style === style) || f.find((x) => x.fontName.style === 'Regular') || f[0]).fontName;
  }
  return { family: 'Inter', style };
};
const STYLES = [
  ['Gioco/Display', pick(THEME.fonts.display, 'Regular'), 'title'],
  ['Gioco/Titolo', pick(THEME.fonts.heading, 'Bold'), 'title'],
  ['Gioco/Testo', pick(THEME.fonts.body, 'Regular'), 'text'],
  ['Gioco/Testo forte', pick(THEME.fonts.body, 'Bold'), 'text'],
  ['Gioco/Piccolo', pick(THEME.fonts.body, 'Regular'), 'small'],
  ['Tavole/Titolo tavola', { family: 'Inter', style: 'Bold' }, 56],
  ['Tavole/Titolo scheda', { family: 'Inter', style: 'Bold' }, 24],
  ['Tavole/Etichetta', { family: 'Inter', style: 'Regular' }, 16],
  ['Tavole/Valore', { family: 'Inter', style: 'Semi Bold' }, 18],
  ['Tavole/Nota', { family: 'Inter', style: 'Regular' }, 20],
];
const existing = Object.fromEntries((await figma.getLocalTextStylesAsync()).map((s) => [s.name, s]));
const styles = {};
for (const [name, fontName, size] of STYLES) {
  await figma.loadFontAsync(fontName);
  const s = existing[name] || figma.createTextStyle();
  s.name = name; s.fontName = fontName;
  if (typeof size === 'number') s.fontSize = size;
  else { s.fontSize = THEME.sizes[size]; try { s.setBoundVariable('fontSize', mine['sizes/' + size]); } catch (e) { /* senza legame: resta il numero */ } }
  styles[name] = { id: s.id, font: fontName.family + ' ' + fontName.style };
}
return { collection: col.id, variables: Object.keys(mine).length, created: made.length, styles };
