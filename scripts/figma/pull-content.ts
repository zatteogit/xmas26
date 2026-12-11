// Figma → gioco: riporta nei JSON i testi cambiati sulle tavole «Contenuti» e le variabili del tema.
//   npm run figma:pull                    legge da Figma con FIGMA_TOKEN (.env.local o ambiente)
//   npm run figma:pull -- --from x.json   legge il risultato di diff-content.figma.js (connettore Figma)
//   … --dry                               mostra che cosa cambierebbe, senza scrivere
// Un file viene scritto solo se, dopo le modifiche, rispetta ancora il suo schema.
import { readFileSync, writeFileSync } from 'node:fs';
import { COLLECTIONS, Game } from '../../schemas';
import { apply, figmaText, parsePointer, parseSequence, toHex } from '../../src/figma/contentMap';
import { BOARDS, CONTENT_PAGE, FILE_KEY, SEQUENCE, allEntries, coll, fileOf, read } from './lib';

type Dump = { count?: number; texts: [string, string][]; variables?: Record<string, unknown> };
const args = process.argv.slice(2), dry = args.includes('--dry'), from = args[args.indexOf('--from') + 1];

async function fromApi(): Promise<Dump> {
  let token = process.env.FIGMA_TOKEN;
  if (!token) try { token = readFileSync('.env.local', 'utf8').match(/^FIGMA_TOKEN=(.+)$/m)?.[1]?.trim(); } catch { /* nessun file */ }
  if (!token) { console.error('FIGMA_TOKEN mancante: aggiungilo a .env.local, oppure usa --from con il risultato di scripts/figma/diff-content.figma.js.'); process.exit(1); }
  const api = async (p: string) => { const r = await fetch('https://api.figma.com/v1/' + p, { headers: { 'X-Figma-Token': token! } }); if (!r.ok) throw new Error(`Figma ${r.status} su ${p.split('?')[0]}`); return r.json() as Promise<any>; };
  const page = (await api(`files/${FILE_KEY}?depth=1`)).document.children.find((p: any) => p.name === CONTENT_PAGE);
  if (!page) throw new Error(`Nel file Figma non c'è la pagina «${CONTENT_PAGE}»`);
  const texts: [string, string][] = [];
  const walk = (n: any) => { if (n.type === 'TEXT' && n.name.startsWith('@')) texts.push([n.name, n.characters]); n.children?.forEach(walk); };
  walk((await api(`files/${FILE_KEY}/nodes?ids=${encodeURIComponent(page.id)}`)).nodes[page.id].document);
  const variables: Record<string, unknown> = {};
  try { // le variabili via API richiedono un piano che le espone: se non si può, restano i testi
    const v = (await api(`files/${FILE_KEY}/variables/local`)).meta;
    const col: any = Object.values(v.variableCollections).find((c: any) => c.name === 'Tema · default');
    if (col) for (const x of Object.values(v.variables) as any[]) if (x.variableCollectionId === col.id) variables[x.name] = x.valuesByMode[col.defaultModeId];
  } catch (e) { console.warn('Variabili del tema non lette via API (' + (e as Error).message + '): uso solo i testi.'); }
  return { count: texts.length, texts, variables };
}

const dump: Dump = from ? JSON.parse(readFileSync(from, 'utf8')) : await fromApi();
const expected = allEntries(BOARDS.flatMap(([, parts]) => parts)).flatMap((x) => x.entries);
const current = new Map(expected.map((e) => [e.pointer, figmaText(e.value)]));
const docs = new Map<string, { collection: string; doc: any; notes: string[] }>();
const doc = (collection: string, id: string) => { const f = fileOf(collection, id); if (!docs.has(f)) docs.set(f, { collection, doc: read(f), notes: [] }); return docs.get(f)!; };
const problems: string[] = [], seen = new Map<string, string>();
const short = (s: string) => (s.length > 70 ? s.slice(0, 67) + '…' : s).replace(/\n/g, ' ↵ ');

for (const [name, text] of dump.texts) {
  if (!current.has(name)) { problems.push(`${name}: livello che il gioco non conosce (rinominato o rimasto da una versione vecchia)`); continue; }
  if (seen.has(name) && seen.get(name) !== text) { problems.push(`${name}: due livelli con lo stesso nome e testi diversi`); continue; }
  seen.set(name, text);
  if (current.get(name) === text) continue;
  const p = parsePointer(name)!, d = doc(p.collection, p.id);
  if (name === SEQUENCE) {
    const next = parseSequence(text), ids = new Set(coll('nodes').map((n) => n.id)), unknown = next.filter((id) => !ids.has(id));
    if (unknown.length) { problems.push(`Scaletta: scene inesistenti → ${unknown.join(', ')}`); continue; }
    d.doc.sequence = next; d.notes.push(`scaletta: ${next.length} scene`); continue;
  }
  const r = apply(d.doc, p.path, text);
  if (r.error) problems.push(`${name}: ${r.error}`); else if (r.changed) d.notes.push(`${p.path}: «${short(current.get(name)!)}» → «${short(text)}»`);
}
// Variabili del tema: «colors/accent», «sizes/radius». Se anche il testo sulla tavola è cambiato, vince la variabile.
for (const [name, value] of Object.entries(dump.variables ?? {})) {
  const [group, key] = name.split('/'), d = doc('themes', 'default'), old = d.doc[group]?.[key];
  if (old === undefined) continue;
  const next = typeof value === 'number' ? value : value && typeof value === 'object' && 'r' in value ? toHex(value as any) : undefined;
  if (next === undefined || String(next).toLowerCase() === String(old).toLowerCase()) continue;
  d.doc[group][key] = next; d.notes.push(`${group}.${key}: ${old} → ${next} (variabile)`);
}
if (dump.count !== undefined && dump.count !== expected.length) problems.push(`In Figma ci sono ${dump.count} campi, il gioco ne ha ${expected.length}: le tavole non sono allineate (rigenerarle con figma:push dopo il rientro).`);

let written = 0;
for (const [file, d] of docs) {
  if (!d.notes.length) continue;
  const schema = d.collection === 'game' ? Game : COLLECTIONS[d.collection as keyof typeof COLLECTIONS].schema;
  const check = schema.safeParse(d.doc);
  console.log(`\n${file}`); d.notes.forEach((n) => console.log('  ' + n));
  if (!check.success) { problems.push(`${file}: non scritto, lo schema rifiuta → ${check.error.issues.map((i) => i.path.join('.') + ' ' + i.message).join('; ')}`); continue; }
  if (!dry) writeFileSync(file, JSON.stringify(d.doc, null, 2) + '\n');
  written++;
}
console.log(`\n${written} file ${dry ? 'da aggiornare (prova, niente scritto)' : 'aggiornati'}${written ? '' : ' · nessuna modifica da riportare'}`);
if (problems.length) { console.log('\nDa sistemare:'); problems.forEach((p) => console.log('  ✗ ' + p)); process.exitCode = 1; }
else if (written && !dry) console.log('Ora: npm run validate');
