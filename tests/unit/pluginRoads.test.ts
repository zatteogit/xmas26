/**
 * Il plugin Figma ricalcola da solo la strada di un percorso quando si spostano partenza o arrivo. Deve essere la stessa
 * strada che guida il gioco: qui si confronta la sua copia del calcolo (tools/figma-plugin/code.ts) con src/gameplay/eurRoads.ts.
 */
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import { describe, expect, it } from 'vitest';
import geometry from '../../assets/sorgenti-gioco/eur-vettoriale.json';
import { CITY_DEFAULTS } from '../../schemas';
import { eurDirections, setEurRoadWidths } from '../../src/gameplay/eurRoads';

const code = readFileSync('tools/figma-plugin/code.ts', 'utf8');
const section = code.slice(code.indexOf('// —— Strade: la strada'), code.indexOf('// —— fine strade ——'));
const js = transformSync(`type L = any;\nconst r1 = (n: number) => Math.round(n * 10) / 10;\n${section}\nreturn { ROAD_WIDTHS, roadNet, roadDirections, thinRoute };`, { loader: 'ts' }).code;
// eslint-disable-next-line no-new-func -- codice nostro, solo nel test
const plugin = new Function(js)() as { ROAD_WIDTHS: Record<string, number>; roadNet: Function; roadDirections: Function; thinRoute: Function };
const routes = ['eur-analytics', 'eur-copy', 'eur-design', 'eur-social', 'eur-finale'].map((id) => JSON.parse(readFileSync(`content/routes/${id}.json`, 'utf8')));

describe('plugin Figma: strade', () => {
  it('usa le larghezze predefinite della città', () => {
    const { majorScale, majorMin, minorScale, minorMin } = CITY_DEFAULTS.roads;
    expect(plugin.ROAD_WIDTHS).toEqual({ majorScale, majorMin, minorScale, minorMin });
  });

  it('legge il ramo da cui il sito prende i contenuti', () => {
    const branch = /"GITHUB_BRANCH":\s*"([^"]+)"/.exec(readFileSync('wrangler.jsonc', 'utf8'))![1];
    expect(code).toContain(`const REPO_BRANCHES = ['${branch}', 'main']`);
  });

  const net = plugin.roadNet(geometry.roads, CITY_DEFAULTS.roads);
  it.each(routes)('trova la stessa strada del gioco per $id', (route) => {
    const S = 5.5, start = route.points[0], end = route.points.at(-1);
    setEurRoadWidths(CITY_DEFAULTS.roads);
    const game = eurDirections({ x: start.x * S, y: start.y * S }, { x: end.x * S, y: end.y * S }, S)!.points.map((p) => ({ x: p.x / S, y: p.y / S }));
    const mine = plugin.roadDirections(net, start, end) as { x: number; y: number }[];
    expect(mine.length).toBe(game.length);
    expect(Math.max(...mine.map((p, i) => Math.hypot(p.x - game[i].x, p.y - game[i].y)))).toBeLessThan(1e-6);
    expect(plugin.thinRoute(mine).length).toBeLessThanOrEqual(162);
  });
});
