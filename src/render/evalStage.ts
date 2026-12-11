/**
 * Valutazione pura di una scena: (layout, timeline, t) → cosa disegnare.
 * Nessun effetto collaterale: è ciò che rende sicuro lo scrub nello Studio.
 */
import { CAMERA_TARGET, type Clip, type Element, type Layout, type Props, type Timeline } from '../../schemas';

export type Drawn = Element & { scale: number };
export type Caption = { text: string; speaker?: string };
export type Frame = { elements: Drawn[]; camera: { x: number; y: number; scale: number }; captions: Caption[]; audio: Clip[] };

const EASE: Record<string, (k: number) => number> = {
  linear: (k) => k,
  in: (k) => k * k,
  out: (k) => 1 - (1 - k) * (1 - k),
  inOut: (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2),
  back: (k) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); },
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const KEYS = ['x', 'y', 'scale', 'opacity', 'rotation', 'blur'] as const;

function applyTweens(base: Required<Props>, clips: Clip[], t: number): Required<Props> {
  const out = { ...base };
  for (const c of clips) {
    if (t < c.startMs) continue; // i tween futuri non influiscono
    const k = EASE[c.ease](Math.min(1, (t - c.startMs) / c.durationMs));
    for (const key of KEYS) {
      const to = c.to?.[key]; if (to === undefined) continue;
      out[key] = lerp(c.from?.[key] ?? out[key], to, k);
    }
  }
  return out;
}

export function evalStage(layout: Layout | undefined, timeline: Timeline | undefined, t: number): Frame {
  const clips = (timeline?.tracks ?? []).filter((tr) => !tr.muted).flatMap((tr) => tr.clips).sort((a, b) => a.startMs - b.startMs);
  const by = (type: Clip['type'], target?: string) => clips.filter((c) => c.type === type && (target === undefined || c.target === target));
  const active = (c: Clip) => t >= c.startMs && t < c.startMs + c.durationMs;

  const elements: Drawn[] = [];
  for (const el of layout?.elements ?? []) {
    if (!el.visible) continue;
    const shows = by('show', el.id);
    let opacity = el.opacity, assetId = el.assetId;
    if (shows.length) { // con clip «show» l'elemento esiste solo dentro i clip
      const c = shows.find(active); if (!c) continue;
      const local = t - c.startMs, left = c.durationMs - local;
      if (c.fadeInMs > 0) opacity *= Math.min(1, local / c.fadeInMs);
      if (c.fadeOutMs > 0) opacity *= Math.min(1, left / c.fadeOutMs);
      if (c.assetId) assetId = c.assetId;
    }
    const p = applyTweens({ x: el.x, y: el.y, scale: 1, opacity, rotation: el.rotation, blur: el.blur }, by('tween', el.id), t);
    elements.push({ ...el, ...p, assetId });
  }
  const cam = applyTweens({ x: 0, y: 0, scale: 1, opacity: 1, rotation: 0, blur: 0 }, by('tween', CAMERA_TARGET), t);
  return {
    elements,
    camera: { x: cam.x, y: cam.y, scale: cam.scale },
    captions: by('caption').filter(active).map((c) => ({ text: c.text ?? '', speaker: c.speaker })),
    audio: by('audio').filter(active),
  };
}
