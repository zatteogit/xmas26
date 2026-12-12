/**
 * La regia delle battute in Figma: lato, piano, cambio di posa, effetto, simbolo e tono si scelgono da una tendina.
 * Ogni voce è un component set «Regia / <Nome>» (descrizione «regia:<chiave>») con la proprietà <Nome>; sulle tavole
 * c'è un'istanza per ogni campo, il cui NOME è il puntatore al campo. Funzioni pure: generatore, rientro e test.
 */
import { ENTERS, EMOTES, FXS, SHOTS, TONES } from '../../schemas';

/** Etichetta della variante quando il campo è vuoto e vale la scelta generale del gioco. */
export const AS_GAME = 'come il gioco';
type Spec = { prop: string; labels: Record<string, string>; fallback?: string };
const same = (list: readonly string[], extra: Record<string, string> = {}) => Object.fromEntries(list.map((v) => [v, extra[v] ?? v.replace(/-/g, ' ')]));
export const DIRECTION: Record<'side' | 'shot' | 'enter' | 'fx' | 'emote' | 'tone', Spec> = {
  side: { prop: 'Lato', labels: { left: 'sinistra', right: 'destra' }, fallback: 'left' },
  shot: { prop: 'Piano', labels: same(SHOTS, { dettaglio: 'dettaglio sul viso' }) },
  enter: { prop: 'Ingresso', labels: same(ENTERS) },
  fx: { prop: 'Effetto', labels: same(FXS, { linee: 'linee di tensione', velocita: 'velocità' }), fallback: 'nessuno' },
  emote: { prop: 'Simbolo', labels: same(EMOTES, { nessuna: 'nessuno' }), fallback: 'nessuna' },
  tone: { prop: 'Tono', labels: same(TONES), fallback: 'normale' },
};
export type DirectionKey = keyof typeof DIRECTION;
export const DIRECTION_KEYS = Object.keys(DIRECTION) as DirectionKey[];
export const directionSet = (key: DirectionKey) => `Regia / ${DIRECTION[key].prop}`;
export const DIRECTION_TAG = 'regia:';
/** Le etichette che compaiono nella tendina, nell'ordine. Se il campo può restare vuoto c'è anche «come il gioco». */
export const labelsOf = (key: DirectionKey) => [...(DIRECTION[key].fallback ? [] : [AS_GAME]), ...Object.values(DIRECTION[key].labels)];
export const labelOf = (key: DirectionKey, value: unknown) => (typeof value === 'string' && DIRECTION[key].labels[value]) || (DIRECTION[key].fallback ? DIRECTION[key].labels[DIRECTION[key].fallback!] : AS_GAME);
/** Etichetta → valore del gioco; `null` = campo vuoto; `undefined` = etichetta sconosciuta. */
export function valueOfLabel(key: DirectionKey, label: string): string | null | undefined {
  if (label === AS_GAME && !DIRECTION[key].fallback) return null;
  return Object.entries(DIRECTION[key].labels).find(([, l]) => l === label)?.[0];
}

export type DirectionField = { pointer: string; path: (string | number)[]; key: DirectionKey; label: string };
type AnyBag = Record<string, Record<string, any>>;
/** Tutti i campi di regia esposti: ogni battuta dei dialoghi; il piano delle scene «scelta». */
export function directionFields(bag: AnyBag): DirectionField[] {
  const out: DirectionField[] = [], sorted = (c: string) => Object.keys(bag[c] ?? {}).sort().map((id) => bag[c][id]);
  for (const d of sorted('dialogues')) (d.lines ?? []).forEach((l: any, i: number) => {
    for (const key of DIRECTION_KEYS) out.push({ pointer: `@dialogues/${d.id}#lines.${i}.${key}`, path: ['lines', i, key], key, label: labelOf(key, l[key]) });
  });
  for (const c of sorted('choices')) out.push({ pointer: `@choices/${c.id}#shot`, path: ['shot'], key: 'shot', label: labelOf('shot', c.shot) });
  return out;
}
