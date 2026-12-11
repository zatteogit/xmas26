// Timeline del gioco → fotogrammi chiave per Figma Motion (campionando evalStage, la stessa funzione del gioco).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { evalStage } from '../../src/render/evalStage';
import { Layout, Timeline } from '../../schemas';

const load = (dir: string, schema: any) => Object.fromEntries(readdirSync(`content/${dir}`).map((f) => { const d = schema.parse(JSON.parse(readFileSync(`content/${dir}/${f}`, 'utf8'))); return [d.id, d]; }));
const layouts = load('layouts', Layout) as Record<string, any>, timelines = load('timelines', Timeline) as Record<string, any>;
const nodes = readdirSync('content/nodes').map((f) => JSON.parse(readFileSync('content/nodes/' + f, 'utf8'))).filter((n) => n.timeline);
const r = (v: number, d = 2) => Number(v.toFixed(d));
const NAMES: Record<string, string> = Object.fromEntries(readdirSync('content/characters').map((f) => JSON.parse(readFileSync('content/characters/' + f, 'utf8'))).map((c) => [c.id, c.name]));
const who = (id?: string) => (id ? NAMES[id] ?? id : '');
const out: any[] = [];
for (const tl of Object.values(timelines)) {
  const node = nodes.find((n) => n.timeline === tl.id); if (!node) continue;
  const layout = layouts[node.layout], D = tl.durationMs;
  const clips = tl.tracks.filter((t: any) => !t.muted).flatMap((t: any) => t.clips);
  const timesFor = (target: string) => {
    const s = new Set<number>([0, D]);
    for (const c of clips) if (c.target === target) {
      const a = c.startMs, b = c.startMs + c.durationMs;
      if (c.type === 'show') { for (const t of [a - 1, a, a + (c.fadeInMs || 0), b - (c.fadeOutMs || 0), b - 1, b]) s.add(t); }
      if (c.type === 'tween') { const n = c.ease && c.ease !== 'linear' ? 6 : 1; for (let i = 0; i <= n; i++) s.add(a + (c.durationMs * i) / n); s.add(a - 1); }
    }
    return [...s].filter((t) => t >= 0 && t <= D).sort((x, y) => x - y);
  };
  const tracks: Record<string, Record<string, [number, number][]>> = {};
  const put = (name: string, field: string, pts: [number, number][], neutral: number) => {
    // toglie i punti ridondanti (allineati) e le tracce che non cambiano mai
    const keep = pts.filter((p, i) => i === 0 || i === pts.length - 1 || !(Math.abs(p[1] - pts[i - 1][1]) < 1e-3 && Math.abs(p[1] - pts[i + 1][1]) < 1e-3));
    if (keep.every((p) => Math.abs(p[1] - neutral) < 1e-3)) return;
    (tracks[name] ??= {})[field] = keep.map(([t, v]) => [r(t / 1000, 3), r(v)]);
  };
  for (const el of layout.elements) {
    if (!el.visible || el.role) continue;
    const ts = timesFor(el.id); if (ts.length <= 2 && !clips.some((c: any) => c.target === el.id)) continue;
    const S = ts.map((t) => { const e = evalStage(layout, tl, Math.min(t, D - 0.5)).elements.find((x) => x.id === el.id); return { t, e }; });
    const ax = el.anchorX ?? 0.5, ay = el.anchorY ?? 0.5;
    put(el.name, 'OPACITY', S.map(({ t, e }) => [t, e ? e.opacity : 0]), el.opacity);
    put(el.name, 'SCALE_XY', S.map(({ t, e }) => [t, e ? e.scale : 1]), 1);
    put(el.name, 'ROTATION', S.map(({ t, e }) => [t, e ? -(e.rotation - el.rotation) : 0]), 0);
    // la scala in gioco parte dall'ancora, in Figma dal centro: si compensa con lo spostamento
    put(el.name, 'TRANSLATION_X', S.map(({ t, e }) => [t, e ? e.x - el.x - (ax - 0.5) * el.width * (e.scale - 1) : 0]), 0);
    put(el.name, 'TRANSLATION_Y', S.map(({ t, e }) => [t, e ? e.y - el.y - (ay - 0.5) * el.height * (e.scale - 1) : 0]), 0);
  }
  const ct = timesFor('@camera');
  if (clips.some((c: any) => c.target === '@camera')) {
    const C = ct.map((t) => ({ t, c: evalStage(layout, tl, Math.min(t, D - 0.5)).camera }));
    put('@camera', 'SCALE_XY', C.map(({ t, c }) => [t, c.scale]), 1);
    put('@camera', 'TRANSLATION_X', C.map(({ t, c }) => [t, -c.x]), 0);
    put('@camera', 'TRANSLATION_Y', C.map(({ t, c }) => [t, -c.y]), 0);
  }
  const captions = clips.filter((c: any) => c.type === 'caption').map((c: any) => [r(c.startMs / 1000, 3), r((c.startMs + c.durationMs) / 1000, 3), who(c.speaker), c.text ?? '']);
  const blur = clips.filter((c: any) => c.to?.blur !== undefined).map((c: any) => c.target);
  out.push({ id: tl.id, title: tl.title, layout: layout.title, d: D / 1000, tracks, captions, blur });
}
writeFileSync('.studio/figma/motion.json', JSON.stringify(out));
for (const o of out) console.log(o.id, '→', o.layout, o.d + 's', Object.keys(o.tracks).length, 'livelli', o.captions.length, 'sottotitoli', JSON.stringify(o).length + 'B', o.blur.length ? 'blur:' + o.blur : '');
