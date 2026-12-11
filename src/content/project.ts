/** Da file JSON a Project e ritorno. Usato identico da gioco, Studio, script e test. */
import { COLLECTIONS, COLLECTION_NAMES, Game, Manifest, type CollectionName, type Project } from '../../schemas';

export type Issue = { level: 'error' | 'warning'; file: string; message: string };
export type Files = Record<string, unknown>;

export const GAME_FILE = 'game.json';
export const MANIFEST_FILE = 'assets.manifest.json';
export const fileOf = (collection: CollectionName, id: string) => `${collection}/${id}.json`;

/** Normalizza chiavi tipo "/content/nodes/x.json" in "nodes/x.json". */
export const normalizeKeys = (files: Files): Files =>
  Object.fromEntries(Object.entries(files).map(([k, v]) => [k.replace(/^.*?content\//, ''), v]));

export function buildProject(input: Files): { project: Project; issues: Issue[] } {
  const files = normalizeKeys(input);
  const issues: Issue[] = [];
  const parse = (schema: { safeParse: (v: unknown) => any }, file: string) => {
    const r = schema.safeParse(files[file]);
    if (r.success) return r.data;
    for (const i of r.error.issues) issues.push({ level: 'error', file, message: `${i.path.join('.') || '(radice)'}: ${i.message}` });
    return undefined;
  };
  const project = {
    game: parse(Game, GAME_FILE),
    manifest: parse(Manifest, MANIFEST_FILE) ?? { schemaVersion: 1, assets: {} },
  } as Project;
  for (const name of COLLECTION_NAMES) (project as any)[name] = {};
  for (const file of Object.keys(files)) {
    const [dir, base] = file.split('/');
    if (!base || !(dir in COLLECTIONS)) continue;
    const doc = parse(COLLECTIONS[dir as CollectionName].schema, file);
    if (!doc) continue;
    if (`${doc.id}.json` !== base) issues.push({ level: 'error', file, message: `Il nome del file deve essere ${doc.id}.json` });
    (project as any)[dir][doc.id] = doc;
  }
  return { project, issues };
}

export const stringify = (doc: unknown) => JSON.stringify(doc, null, 2) + '\n';

/** Serializzazione stabile: un file per documento. */
export function projectToFiles(project: Project): Record<string, string> {
  const out: Record<string, string> = { [GAME_FILE]: stringify(project.game) };
  for (const name of COLLECTION_NAMES)
    for (const doc of Object.values(project[name] as Record<string, { id: string }>)) out[fileOf(name, doc.id)] = stringify(doc);
  return out;
}
