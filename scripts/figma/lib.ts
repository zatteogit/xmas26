// Lettura dei contenuti per gli script Figma: dove stanno i file. Le regole su che cosa si espone stanno in src/figma.
import { readFileSync, readdirSync } from 'node:fs';
import { COLLECTION_NAMES } from '../../schemas';
import type { Bag } from '../../src/figma/applyDump';

export const OUT = '.studio/figma/';
export const CONTENT_PAGE = '1 · Contenuti del gioco';
export const read = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
export const fileOf = (collection: string, id: string) => (collection === 'game' ? 'content/game.json' : `content/${collection}/${id}.json`);
export const FILE_KEY: string = read('content/figma-map.json').fileKey;
/** I contenuti così come sono su disco (senza i valori predefiniti dello schema). */
export function loadBag(): Bag {
  const bag: any = { game: read('content/game.json') };
  for (const c of COLLECTION_NAMES) bag[c] = Object.fromEntries(readdirSync(`content/${c}`).filter((f) => f.endsWith('.json')).map((f) => read(`content/${c}/${f}`)).map((d) => [d.id, d]));
  return bag;
}
