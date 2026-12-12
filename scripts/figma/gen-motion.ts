// Timeline del gioco → .studio/figma/motion.json (fotogrammi chiave per Figma Motion). La logica sta in src/figma/motion.ts.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { motionOf } from '../../src/figma/motion';
import { Layout, Timeline } from '../../schemas';

const load = (dir: string, schema: any) => Object.fromEntries(readdirSync(`content/${dir}`).map((f) => { const d = schema.parse(JSON.parse(readFileSync(`content/${dir}/${f}`, 'utf8'))); return [d.id, d]; }));
const layouts = load('layouts', Layout) as Record<string, any>, timelines = load('timelines', Timeline) as Record<string, any>;
const nodes = readdirSync('content/nodes').map((f) => JSON.parse(readFileSync('content/nodes/' + f, 'utf8'))).filter((n) => n.timeline);
const NAMES: Record<string, string> = Object.fromEntries(readdirSync('content/characters').map((f) => JSON.parse(readFileSync('content/characters/' + f, 'utf8'))).map((c) => [c.id, c.name]));
const out = Object.values(timelines).flatMap((tl) => { const node = nodes.find((n) => n.timeline === tl.id); return node ? [motionOf(layouts[node.layout], tl, (id) => (id ? NAMES[id] ?? id : ''))] : []; });
mkdirSync('.studio/figma', { recursive: true });
writeFileSync('.studio/figma/motion.json', JSON.stringify(out));
for (const o of out) console.log(o.id, '→', o.layout, o.d + 's', Object.keys(o.tracks).length, 'livelli', o.captions.length, 'sottotitoli', o.blur.length ? 'blur:' + o.blur : '');
