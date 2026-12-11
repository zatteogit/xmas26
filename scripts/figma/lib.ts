// Lettura dei contenuti per gli script Figma: un solo punto che sa dove stanno i file e quali campi si espongono.
import { readFileSync, readdirSync } from 'node:fs';
import { entries, sequenceText, BREAK, type Entry } from '../../src/figma/contentMap';

export const OUT = '.studio/figma/';
export const CONTENT_PAGE = '1 · Contenuti del gioco';
export const read = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
export const fileOf = (collection: string, id: string) => (collection === 'game' ? 'content/game.json' : `content/${collection}/${id}.json`);
export const coll = (c: string) => readdirSync(`content/${c}`).filter((f) => f.endsWith('.json')).map((f) => read(`content/${c}/${f}`));
export const FILE_KEY: string = read('content/figma-map.json').fileKey;
export const SEQUENCE = '@game#sequence';

/** Tutti i campi esposti in Figma, scaletta compresa, per collezione. */
export function allEntries(collections: string[]): { collection: string; doc: any; entries: Entry[] }[] {
  const game = read('content/game.json'), out: { collection: string; doc: any; entries: Entry[] }[] = [];
  for (const c of collections) {
    if (c === '@sequence') {
      const titles = Object.fromEntries(coll('nodes').map((n) => [n.id, n.title]));
      out.push({ collection: c, doc: game, entries: [{ pointer: SEQUENCE, path: ['sequence'], value: sequenceText(game.sequence, titles).replace(/\n/g, BREAK) }] });
      continue;
    }
    for (const d of c === 'game' ? [game] : coll(c)) out.push({ collection: c, doc: d, entries: entries(c, d.id, d).filter((e) => !(c === 'game' && e.path[0] === 'sequence')) });
  }
  return out;
}
export const BOARDS: [string, string[]][] = [
  ['Gioco, messaggi e tema', ['game', 'themes']],
  ['Scaletta e scene', ['@sequence', 'nodes']],
  ['Dialoghi e scelte', ['dialogues', 'choices']],
  ['Prove, quiz e puzzle', ['quizzes', 'puzzles', 'trials']],
  ['Negozi, oggetti e premi', ['shops', 'rewards', 'items']],
  ['Persone, tributo, musica e luoghi', ['characters', 'galleries', 'music', 'cities', 'routes']],
  ['Testi delle scene e sottotitoli', ['layouts', 'timelines']],
];
