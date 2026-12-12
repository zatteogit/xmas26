// Figma → gioco: riporta nei JSON ciò che è cambiato in Figma (testi e valori, tema, posizioni nelle scene, tempi dei filmati).
//   npm run figma:pull -- --from x.json   legge il pacchetto copiato dal plugin «GigiGTA · Invia al gioco»
//                                         (o il risultato di diff-content.figma.js dal connettore Figma)
//   npm run figma:pull                    legge le tavole dei contenuti da Figma con FIGMA_TOKEN (.env.local o ambiente)
//   … --dry                               mostra che cosa cambierebbe, senza scrivere
// Un file viene scritto solo se, dopo le modifiche, rispetta ancora il suo schema. La logica sta in src/figma/applyDump.ts.
import { readFileSync, writeFileSync } from 'node:fs';
import { COLLECTIONS, Game } from '../../schemas';
import { applyDump, type Dump } from '../../src/figma/applyDump';
import { CONTENT_PAGE, FILE_KEY, fileOf, loadBag } from './lib';

const args = process.argv.slice(2), dry = args.includes('--dry'), from = args.includes('--from') ? args[args.indexOf('--from') + 1] : undefined;
const schemaOf = (c: string) => (c === 'game' ? Game : COLLECTIONS[c as keyof typeof COLLECTIONS].schema);

async function fromApi(): Promise<Dump> {
  let token = process.env.FIGMA_TOKEN;
  if (!token) try { token = readFileSync('.env.local', 'utf8').match(/^FIGMA_TOKEN=(.+)$/m)?.[1]?.trim(); } catch { /* nessun file */ }
  if (!token) { console.error('FIGMA_TOKEN mancante: aggiungilo a .env.local, oppure usa --from con il pacchetto copiato dal plugin.'); process.exit(1); }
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

// --from accetta il pacchetto del plugin ({ at, by, dump }), il risultato di scan.figma.js ({ count, log, dump }) o il solo dump
const raw = from ? JSON.parse(readFileSync(from, 'utf8')) : undefined;
const dump: Dump = raw ? (raw.dump && typeof raw.dump === 'object' ? raw.dump : raw) : await fromApi();
const bag = loadBag();
const { changes, problems } = applyDump(bag, dump, (c, d) => schemaOf(c).parse(d));
let written = 0;
for (const ch of changes) {
  const file = fileOf(ch.collection, ch.id), doc = ch.collection === 'game' ? bag.game : bag[ch.collection][ch.id], check = schemaOf(ch.collection).safeParse(doc);
  console.log(`\n${file}`); ch.notes.forEach((n) => console.log('  ' + n));
  if (!check.success) { problems.push(`${file}: non scritto, lo schema rifiuta → ${check.error.issues.map((i) => i.path.join('.') + ' ' + i.message).join('; ')}`); continue; }
  if (!dry) writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
  written++;
}
console.log(`\n${written} file ${dry ? 'da aggiornare (prova, niente scritto)' : 'aggiornati'}${written ? '' : ' · nessuna modifica da riportare'}`);
if (problems.length) { console.log('\nDa sistemare:'); problems.forEach((p) => console.log('  ✗ ' + p)); process.exitCode = 1; }
else if (written && !dry) console.log('Ora: npm run validate');
