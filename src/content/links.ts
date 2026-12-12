/**
 * Testi collegati: un testo che nomina chi è scelto in un altro campo non ripete il nome, scrive «{nome}».
 * «{nome}» vale il nome del personaggio indicato nello stesso oggetto (chi sfida, chi gestisce il negozio, chi parla…):
 *   { "character": "matteo", "label": "{nome} ti sfida" }  →  «Matteo ti sfida»
 * Se in Figma (o nello Studio) si sceglie un altro personaggio, il testo lo segue da solo.
 * Nei JSON e in Figma resta «{nome}»: lo sostituisce il gioco quando carica i contenuti.
 * Sotto «ui» invece i segnaposto ({n}, {nome}…) sono quelli dell'interfaccia, riempiti mentre si gioca: restano com'erano.
 */
import { COLLECTION_NAMES, type Project } from '../../schemas';

export const NAME_TOKEN = '{nome}';
/** I campi che indicano un personaggio, in ordine di precedenza quando in un oggetto ce n'è più d'uno. */
export const CHARACTER_KEYS = ['character', 'challenger', 'keeper', 'speaker', 'target'] as const;

type Characters = Record<string, { name?: string }>;
/** Il personaggio a cui si riferisce «{nome}» in questo oggetto (id), se c'è. */
export const linkedCharacter = (obj: Record<string, unknown>, characters: Characters) => {
  for (const k of CHARACTER_KEYS) { const v = obj[k]; if (typeof v === 'string' && characters[v]) return v; }
  return undefined;
};

/** Sostituisce «{nome}» in un documento (copia nuova). `problems` riceve i punti in cui il nome non si sa. */
export function fillNames<T>(doc: T, characters: Characters, problems?: string[], where = ''): T {
  const walk = (x: unknown, owner: string | undefined, path: string): unknown => {
    if (typeof x === 'string') {
      if (!x.includes(NAME_TOKEN)) return x;
      if (!owner) { problems?.push(`${where}${path}: «{nome}» ma qui non è indicato nessun personaggio`); return x; }
      return x.split(NAME_TOKEN).join(characters[owner].name ?? owner);
    }
    if (Array.isArray(x)) return x.map((v, i) => walk(v, owner, `${path}.${i}`));
    if (x && typeof x === 'object') {
      const here = linkedCharacter(x as Record<string, unknown>, characters) ?? owner;
      // sotto «ui» i segnaposto li riempie l'interfaccia mentre si gioca (src/ui/pad.tsx, fill): qui non si toccano
      return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'ui' ? v : walk(v, here, path ? `${path}.${k}` : k)]));
    }
    return x;
  };
  return walk(doc, undefined, '') as T;
}

const COLLECTIONS_WITH_NAMES = COLLECTION_NAMES.filter((c) => c !== 'characters');

/** Il progetto come lo vede chi gioca: ogni «{nome}» diventa il nome del personaggio collegato. */
export function withLinkedNames(project: Project): Project {
  const characters = (project.characters ?? {}) as Characters, out: any = { ...project };
  for (const c of COLLECTIONS_WITH_NAMES) {
    const docs = (project as any)[c];
    if (!docs) continue;
    out[c] = Object.fromEntries(Object.entries(docs).map(([id, d]) => [id, JSON.stringify(d).includes(NAME_TOKEN) ? fillNames(d, characters) : d]));
  }
  return out as Project;
}

/** Per la validazione: ogni «{nome}» senza personaggio collegato. */
export function nameProblems(project: Project): { file: string; message: string }[] {
  const characters = (project.characters ?? {}) as Characters, out: { file: string; message: string }[] = [];
  for (const c of COLLECTIONS_WITH_NAMES) for (const [id, d] of Object.entries((project as any)[c] ?? {})) {
    if (!JSON.stringify(d).includes(NAME_TOKEN)) continue;
    const problems: string[] = [];
    fillNames(d, characters, problems);
    for (const p of problems) out.push({ file: `${c}/${id}.json`, message: p });
  }
  return out;
}
