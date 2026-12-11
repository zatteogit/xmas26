/**
 * Timeline del gioco → fotogrammi chiave per Figma Motion, campionando evalStage (la stessa funzione del gioco).
 * Serve in due versi: per creare i frame «Motion · …» e, al rientro, per sapere dove stavano i fotogrammi chiave.
 */
import { evalStage } from '../render/evalStage';
import type { Layout, Timeline } from '../../schemas';

export type Motion = { id: string; title: string; layout: string; d: number; tracks: Record<string, Record<string, [number, number][]>>; captions: [number, number, string, string][]; blur: string[] };
export const CAMERA = '@camera';
const r = (v: number, d = 2) => Number(v.toFixed(d));

/** I clip che il motore esegue: quelli delle tracce non mute, nell'ordine delle tracce. */
export const liveClips = (tl: Timeline): any[] => tl.tracks.filter((t: any) => !t.muted).flatMap((t: any) => t.clips);

export function motionOf(layout: Layout, tl: Timeline, speaker: (id?: string) => string = (id) => id ?? ''): Motion {
  const D = tl.durationMs, clips = liveClips(tl);
  const timesFor = (target: string) => {
    const s = new Set<number>([0, D]);
    for (const c of clips) if (c.target === target) {
      const a = c.startMs, b = c.startMs + c.durationMs;
      if (c.type === 'show') { for (const t of [a - 1, a, a + (c.fadeInMs || 0), b - (c.fadeOutMs || 0), b - 1, b]) s.add(t); }
      if (c.type === 'tween') { const n = c.ease && c.ease !== 'linear' ? 6 : 1; for (let i = 0; i <= n; i++) s.add(a + (c.durationMs * i) / n); s.add(a - 1); }
    }
    return [...s].filter((t) => t >= 0 && t <= D).sort((x, y) => x - y);
  };
  const tracks: Motion['tracks'] = {};
  const put = (name: string, field: string, pts: [number, number][], neutral: number) => {
    // toglie i punti ridondanti (allineati) e le tracce che non cambiano mai
    const keep = pts.filter((p, i) => i === 0 || i === pts.length - 1 || !(Math.abs(p[1] - pts[i - 1][1]) < 1e-3 && Math.abs(p[1] - pts[i + 1][1]) < 1e-3));
    if (keep.every((p) => Math.abs(p[1] - neutral) < 1e-3)) return;
    (tracks[name] ??= {})[field] = keep.map(([t, v]) => [r(t / 1000, 3), r(v)]);
  };
  for (const el of layout.elements) {
    if (!el.visible || el.role) continue;
    const ts = timesFor(el.id); if (ts.length <= 2 && !clips.some((c) => c.target === el.id)) continue;
    const S = ts.map((t) => ({ t, e: evalStage(layout, tl, Math.min(t, D - 0.5)).elements.find((x) => x.id === el.id) }));
    const ax = el.anchorX ?? 0.5, ay = el.anchorY ?? 0.5;
    put(el.name, 'OPACITY', S.map(({ t, e }) => [t, e ? e.opacity : 0]), el.opacity);
    put(el.name, 'SCALE_XY', S.map(({ t, e }) => [t, e ? e.scale : 1]), 1);
    put(el.name, 'ROTATION', S.map(({ t, e }) => [t, e ? -(e.rotation - el.rotation) : 0]), 0);
    // la scala in gioco parte dall'ancora, in Figma dal centro: si compensa con lo spostamento
    put(el.name, 'TRANSLATION_X', S.map(({ t, e }) => [t, e ? e.x - el.x - (ax - 0.5) * el.width * (e.scale - 1) : 0]), 0);
    put(el.name, 'TRANSLATION_Y', S.map(({ t, e }) => [t, e ? e.y - el.y - (ay - 0.5) * el.height * (e.scale - 1) : 0]), 0);
  }
  if (clips.some((c) => c.target === CAMERA)) {
    const C = timesFor(CAMERA).map((t) => ({ t, c: evalStage(layout, tl, Math.min(t, D - 0.5)).camera }));
    put(CAMERA, 'SCALE_XY', C.map(({ t, c }) => [t, c.scale]), 1);
    put(CAMERA, 'TRANSLATION_X', C.map(({ t, c }) => [t, -c.x]), 0);
    put(CAMERA, 'TRANSLATION_Y', C.map(({ t, c }) => [t, -c.y]), 0);
  }
  const captions = clips.filter((c) => c.type === 'caption').map((c) => [r(c.startMs / 1000, 3), r((c.startMs + c.durationMs) / 1000, 3), speaker(c.speaker), c.text ?? ''] as [number, number, string, string]);
  const blur = clips.filter((c) => c.to?.blur !== undefined).map((c) => c.target);
  return { id: tl.id, title: tl.title, layout: layout.title, d: D / 1000, tracks, captions, blur };
}

/** Gli istanti (in secondi) in cui un livello ha un fotogramma chiave, su qualunque proprietà. */
export const keyTimes = (fields: Record<string, [number, number][]>) => [...new Set(Object.values(fields).flatMap((pts) => pts.map((p) => p[0])))].sort((a, b) => a - b);

/** Funzione che porta un istante «di prima» all'istante «di adesso», dati gli stessi fotogrammi chiave prima e dopo. */
export function warp(before: number[], after: number[]): (t: number) => number {
  return (t) => {
    if (!before.length) return t;
    if (t <= before[0]) return t + (after[0] - before[0]);
    for (let i = 1; i < before.length; i++) if (t <= before[i]) { const span = before[i] - before[i - 1]; return span < 1e-6 ? after[i] : after[i - 1] + ((t - before[i - 1]) / span) * (after[i] - after[i - 1]); }
    return t + (after[after.length - 1] - before[before.length - 1]);
  };
}
