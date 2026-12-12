/**
 * Ponte fra i contenuti (content/*.json) e la pagina «Contenuti» di Figma.
 * Ogni testo o valore modificabile diventa un livello di testo il cui NOME è un puntatore:
 *   @<collezione>/<id>#<percorso.puntato>     es. @quizzes/copy-prova#options.1.text
 * Chi lavora in Figma cambia il testo; il nome del livello dice dove riportarlo.
 * Funzioni pure: le usano il generatore, lo script di rientro e i test.
 */
export type Entry = { pointer: string; path: (string | number)[]; value: string };

/** Chiavi che contengono testo visibile nel gioco. Tutto ciò che sta sotto `ui` è testo. */
const TEXT = new Set(['text', 'name', 'title', 'subtitle', 'description', 'lockedText', 'explain', 'source', 'intro', 'outro', 'label', 'successFeedback', 'failFeedback', 'feedback',
  'year', 'caption', 'aisle', 'buy', 'install', 'sell', 'poor', 'reply', 'prompt', 'match', 'greeting', 'wide', 'overtake', 'overtaken', 'line', 'place', 'author', 'sign', 'start',
  'falseStart', 'rocket', 'lastLap', 'taunts', 'question', 'requiredText', 'role', 'frequency', 'exitLabel', 'welcomeTitle', 'welcomeText', 'destinationLabel']);
/** Numeri e interruttori che ha senso cambiare da Figma (prezzi, tempi, risposta giusta). */
const VALUE = new Set(['price', 'stock', 'buyback', 'amount', 'targetDurationSec', 'timeoutSec', 'secondsPerQuestion', 'secondsPerEntry', 'passAt', 'durationSec', 'laps', 'credits', 'xp',
  'hearts', 'discount', 'percent', 'nominalSec', 'maxSec', 'correct', 'shuffle', 'skippable', 'durationMs']);
/** Collezioni in cui si espongono solo i testi (le misure si regolano sul canvas o nello Studio). */
const TEXT_ONLY = new Set(['layouts', 'timelines', 'cities', 'music', 'characters']);
/**
 * Campi che indicano un personaggio e che in Figma si scrivono col nome (es. chi sfida per strada). Gli altri si scelgono
 * scambiando l'istanza del personaggio (chi parla, chi gestisce un negozio, chi sfida in una prova).
 */
export const NAMED_REFS: Record<string, Set<string>> = { routes: new Set(['character']) };
export const EMPTY = '∅', BREAK = ' ↵ ', YES = 'sì', NO = 'no', SEQ_SEP = ' — ';

const show = (v: unknown) => (typeof v === 'boolean' ? (v ? YES : NO) : v === '' ? EMPTY : String(v).replace(/\n/g, BREAK));

export function entries(collection: string, id: string, doc: unknown, names: Record<string, string> = {}): Entry[] {
  const out: Entry[] = [], refs = NAMED_REFS[collection], base = collection === 'game' ? '@game#' : `@${collection}/${id}#`;
  const walk = (x: unknown, path: (string | number)[], key: string, inUi: boolean) => {
    if (Array.isArray(x)) return x.forEach((v, i) => walk(v, [...path, i], key, inUi));
    if (x && typeof x === 'object') return Object.entries(x).forEach(([k, v]) => walk(v, [...path, k], k, inUi || k === 'ui'));
    const isText = typeof x === 'string' && (inUi || TEXT.has(key) || (collection === 'themes' && path[0] !== 'id'));
    const isValue = (typeof x === 'number' || typeof x === 'boolean') && VALUE.has(key) && !TEXT_ONLY.has(collection);
    if (refs?.has(key) && typeof x === 'string') { out.push({ pointer: base + path.join('.'), path, value: names[x] ?? x }); return; }
    if (isText || isValue) out.push({ pointer: base + path.join('.'), path, value: show(x) });
  };
  walk(doc, [], '', false);
  return out;
}

/** La scaletta: una riga per scena, «id — titolo». In Figma si riordinano le righe. */
export const sequenceText = (sequence: string[], titles: Record<string, string>) => sequence.map((id) => id + SEQ_SEP + (titles[id] ?? '')).join('\n');
export const parseSequence = (text: string) => text.split(/\n|↵/).map((l) => l.split('—')[0].trim()).filter(Boolean);

/** Da un nome scritto in Figma all'id del personaggio: vale l'id, il nome intero o il solo nome di battesimo, maiuscole a parte. */
export function characterOf(text: string, characters: Record<string, { id: string; name?: string }>): string | undefined {
  const t = text.trim().toLowerCase(), all = Object.values(characters);
  return (all.find((c) => c.id.toLowerCase() === t || (c.name ?? '').toLowerCase() === t)
    ?? (all.filter((c) => (c.name ?? '').toLowerCase().split(' ')[0] === t).length === 1 ? all.find((c) => (c.name ?? '').toLowerCase().split(' ')[0] === t) : undefined))?.id;
}

export const get = (doc: any, path: (string | number)[]) => path.reduce((o, k) => (o == null ? undefined : o[k]), doc);

/** Riporta un testo di Figma nel documento. Torna `null` se non cambia nulla, un messaggio se non si può applicare. */
export function apply(doc: any, dotted: string, text: string): { changed: boolean; error?: string } {
  const path = dotted.split('.').map((k) => (/^\d+$/.test(k) ? Number(k) : k));
  const last = path[path.length - 1], parent = get(doc, path.slice(0, -1));
  if (parent == null || typeof parent !== 'object') return { changed: false, error: 'percorso inesistente' };
  const old = parent[last], raw = text === EMPTY ? '' : text.replace(/ ?↵ ?/g, '\n');
  let next: unknown = raw;
  if (typeof old === 'number') { next = Number(raw.replace(',', '.').trim()); if (!Number.isFinite(next as number) || raw.trim() === '') return { changed: false, error: `«${raw}» non è un numero` }; }
  else if (typeof old === 'boolean') { const s = raw.trim().toLowerCase(); if (['sì', 'si', 'true', 'vero', 'x', '✓'].includes(s)) next = true; else if (['no', 'false', 'falso', ''].includes(s)) next = false; else return { changed: false, error: `«${raw}» non è sì/no` }; }
  else if (old === undefined && !Array.isArray(parent)) return { changed: false, error: 'campo inesistente' };
  if (old === next) return { changed: false };
  parent[last] = next;
  return { changed: true };
}

/** Come il testo sta in Figma: gli «a capo» sono veri (l'impaginazione delle tavole li converte). */
export const figmaText = (value: string) => value.split(BREAK).join('\n');
/** Impronta corta (FNV-1a, 8 cifre esadecimali) di nome del livello + testo: serve a chiedere a Figma solo ciò che è cambiato. */
export function fingerprint(name: string, text: string): string {
  let h = 0x811c9dc5; const s = name + '\u0000' + text;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
/** `@collezione/id#percorso` oppure `@game#percorso`. */
export function parsePointer(name: string): { collection: string; id: string; path: string } | null {
  const m = name.match(/^@([a-z]+)(?:\/([^#]+))?#(.+)$/);
  return m ? { collection: m[1], id: m[2] ?? '', path: m[3] } : null;
}
export const toHex = (c: { r: number; g: number; b: number }) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
