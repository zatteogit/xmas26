/**
 * Figma → gioco senza passare da un agente: il plugin apre la pagina /invia, che manda qui il pacchetto.
 * Stessa logica del comando figma:pull (src/figma/applyDump.ts), ma tutto o niente: se una sola modifica
 * non è accettabile, o se dopo il rientro la validazione del progetto trova errori nuovi, non si scrive nulla.
 */
import { COLLECTIONS, COLLECTION_NAMES, Game } from '../schemas';
import { applyDump, type Bag, type Dump } from '../src/figma/applyDump';
import { fingerprint } from '../src/figma/contentMap';
import { buildProject, stringify } from '../src/content/project';
import { validateProject } from '../src/content/validate';

export const PACKAGE_ID = /^[a-z0-9]{12,40}$/;
/** Riga in fondo al messaggio di commit: dice quale pacchetto è già stato applicato. */
export const MARK = 'Figma-Package: ';
/** Codice di conferma mostrato dalla pagina: il plugin lo sa ricalcolare, così non ci si riallinea per sbaglio. */
export const codeOf = (id: string) => fingerprint(id, 'fatto');

const errorsOf = (docs: Record<string, unknown>): string[] => {
  const { project, issues } = buildProject(docs);
  if (!issues.some((i) => i.level === 'error')) issues.push(...validateProject(project));
  return issues.filter((i) => i.level === 'error').map((i) => `${i.file}: ${i.message}`);
};

export function applyPackage(files: Record<string, string>, dump: Dump): { write: Record<string, string>; changes: { file: string; notes: string[] }[]; problems: string[] } {
  const docs: Record<string, any> = {};
  for (const [p, text] of Object.entries(files)) { try { docs[p] = JSON.parse(text); } catch { /* un file rovinato lo segnala la validazione */ } }
  if (!docs['game.json']) return { write: {}, changes: [], problems: ['Nel repository manca content/game.json'] };
  const before = new Set(errorsOf(docs));
  const bag = { game: docs['game.json'] } as Bag;
  for (const c of COLLECTION_NAMES) bag[c] = Object.fromEntries(Object.entries(docs).filter(([p]) => p.startsWith(c + '/')).map(([, d]) => [d.id, d]));
  const schemaOf = (c: string) => (c === 'game' ? Game : COLLECTIONS[c as keyof typeof COLLECTIONS].schema);
  const { changes, problems } = applyDump(bag, dump, (c, d) => schemaOf(c).parse(d));
  const write: Record<string, string> = {}, out: { file: string; notes: string[] }[] = [];
  for (const ch of changes) {
    const file = ch.collection === 'game' ? 'game.json' : `${ch.collection}/${ch.id}.json`, doc = ch.collection === 'game' ? bag.game : bag[ch.collection][ch.id];
    const check = schemaOf(ch.collection).safeParse(doc);
    if (!check.success) { problems.push(`${file}: lo schema rifiuta → ${check.error.issues.map((i) => i.path.join('.') + ' ' + i.message).join('; ')}`); continue; }
    docs[file] = doc; write[file] = stringify(doc); out.push({ file, notes: ch.notes });
  }
  if (!problems.length) for (const e of errorsOf(docs)) if (!before.has(e)) problems.push(e);
  return { write, changes: out, problems };
}
