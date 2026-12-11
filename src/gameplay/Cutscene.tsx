import { useEffect, useRef } from 'react';
import { Stage } from '../render/Stage';
import { evalStage } from '../render/evalStage';
import { assetUrl } from '../render/theme';
import type { ModuleProps } from './types';
import { useAfter, useClock } from './useClock';

export function Cutscene({ project, node, runner, complete, paused, muted }: ModuleProps) {
  const t = useClock(paused, runner.state.game.visit);
  const tl = node.timeline ? project.timelines[node.timeline] : undefined;
  useAfter(t, tl?.durationMs ?? node.targetDurationSec * 1000, true, () => complete());

  // Audio: solo in riproduzione reale, mai durante lo scrub dello Studio.
  const playing = useRef(new Map<string, HTMLAudioElement>());
  const frame = evalStage(node.layout ? project.layouts[node.layout] : undefined, tl, t);
  const activeIds = frame.audio.map((c) => c.id).join(',');
  useEffect(() => {
    const map = playing.current;
    for (const c of frame.audio) if (!map.has(c.id)) {
      const url = assetUrl(project, c.assetId); if (!url) continue;
      const a = new Audio(url); a.volume = c.volume; a.currentTime = Math.max(0, (t - c.startMs) / 1000); a.play().catch(() => {}); map.set(c.id, a);
    }
    for (const [id, a] of map) if (!frame.audio.some((c) => c.id === id)) { a.pause(); map.delete(id); }
  }, [activeIds]);
  useEffect(() => { for (const a of playing.current.values()) { a.muted = muted; paused ? a.pause() : a.play().catch(() => {}); } }, [muted, paused]);
  useEffect(() => () => { for (const a of playing.current.values()) a.pause(); }, []);

  return <Stage project={project} layoutId={node.layout} timelineId={node.timeline} t={t} />;
}
