// Chiede a Figma solo i testi cambiati da quando le tavole sono state impaginate (più le variabili del tema).
// Uso (connettore Figma, use_figma): incollare così com'è; salvare il risultato in un file e passarlo a
// `npm run figma:pull -- --from <file>`. Le impronte di partenza stanno nel livello nascosto «impronte (non toccare)».
const page = figma.root.children.find((p) => p.name.includes('Contenuti del gioco'));
await figma.setCurrentPageAsync(page);
const base = page.children.find((c) => c.name === 'impronte (non toccare)');
const known = new Set(base ? base.characters.split(' ') : []);
const fingerprint = (name, t) => { let h = 0x811c9dc5; const s = name + '\u0000' + t; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
const layers = page.findAllWithCriteria({ types: ['TEXT'] }).filter((t) => t.name.startsWith('@'));
const texts = layers.filter((t) => !known.has(fingerprint(t.name, t.characters))).map((t) => [t.name, t.characters]);
const col = (await figma.variables.getLocalVariableCollectionsAsync()).find((c) => c.name === 'Tema · default');
const variables = {};
if (col) for (const v of await figma.variables.getLocalVariablesAsync()) if (v.variableCollectionId === col.id) variables[v.name] = v.valuesByMode[col.modes[0].modeId];
return { count: layers.length, texts, variables };
