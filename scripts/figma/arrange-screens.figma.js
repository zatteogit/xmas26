// Dà nome e posto alle schermate importate con html_to_figma nella pagina «3 · Schermate di gioco».
// Uso (connettore Figma, use_figma): anteporre `const PAGE = '<id pagina>'; const SHOTS = [[nodeId, scena, titolo, stato, gruppo], …];` e incollare.
// Una colonna per tappa, una riga per scena, gli stati della stessa scena affiancati.
const page = await figma.getNodeByIdAsync(PAGE); await figma.setCurrentPageAsync(page);
await figma.loadFontAsync({ family: 'Inter', style: 'Bold' });
const styles = Object.fromEntries((await figma.getLocalTextStylesAsync()).map((s) => [s.name, s.id]));
const W = 1920, H = 1080, GAP = 120, COL = 2 * (W + GAP) + 480;
const groups = [...new Set(SHOTS.map((s) => s[4]))], rows = {}, done = [];
page.children.filter((c) => c.type === 'TEXT' && c.name.startsWith('Tappa · ')).forEach((c) => c.remove());
for (const [gi, g] of groups.entries()) {
  const t = figma.createText(); t.characters = g; t.name = 'Tappa · ' + g; if (styles['Gioco/Titolo']) await t.setTextStyleIdAsync(styles['Gioco/Titolo']); t.fontSize = 160; t.x = gi * COL; t.y = -320; page.appendChild(t);
  rows[g] = [];
}
for (const [id, scene, title, state, g] of SHOTS) {
  const n = await figma.getNodeByIdAsync(id); if (!n) continue;
  if (!rows[g].includes(scene)) rows[g].push(scene);
  n.name = `${title} · ${state} (${scene})`;
  n.x = groups.indexOf(g) * COL + (state - 1) * (W + GAP); n.y = rows[g].indexOf(scene) * (H + GAP + 60);
  done.push(n.name);
}
return { placed: done.length, groups, sample: done.slice(0, 4) };
