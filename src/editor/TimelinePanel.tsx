/** Timeline multitraccia: scrub, drag, trim. Lo scrub non tocca lo stato di gioco: valuta solo evalStage. */
import { sure } from './backend';
import { useEffect, useState } from 'react';
import { valueLabel } from './labels';
import { CAMERA_TARGET, TRACK_KINDS, type Clip, type Project, type Timeline, type Track } from '../../schemas';
import { snap, startDrag } from './drag';
import { newId, setDoc, useStudio } from './store';

const STEP = 50; // ms
const CLIP_TYPES: Clip['type'][] = ['show', 'tween', 'caption', 'audio'];
const fmt = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

export function patchClip(tl: Timeline, clipId: string, patch: Partial<Clip> | null): Timeline {
  return { ...tl, tracks: tl.tracks.map((tr) => ({ ...tr, clips: patch === null ? tr.clips.filter((c) => c.id !== clipId) : tr.clips.map((c) => (c.id === clipId ? { ...c, ...patch } : c)) })) };
}

export function TimelinePanel({ project, nodeId }: { project: Project; nodeId: string }) {
  const { sel, t, playing, commit, select, set } = useStudio();
  const [zoom, setZoom] = useState(0.06); // px per ms
  const node = project.nodes[nodeId];
  const tl = node.timeline ? project.timelines[node.timeline] : undefined;
  const live = () => { const p = useStudio.getState().project!; return { p, tl: p.timelines[tl!.id] }; };
  const save = (next: Timeline, key?: string) => commit(setDoc(useStudio.getState().project!, 'timelines', next), key);

  // Clock di anteprima: indipendente dal clock di gioco.
  useEffect(() => {
    if (!playing || !tl) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const next = useStudio.getState().t + (now - last); last = now;
      if (next >= tl.durationMs) { set({ t: tl.durationMs, playing: false }); return; }
      set({ t: next }); raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [playing, tl?.id, tl?.durationMs]);

  if (!tl) return (
    <div className="timeline empty">
      Questa scena non ha animazioni. Una timeline serve per far entrare, muovere e far parlare gli elementi nel tempo.
      <button onClick={() => { const id = newId(nodeId, Object.keys(project.timelines)); let p = setDoc(project, 'timelines', { id, title: node.title, durationMs: Math.max(1000, node.targetDurationSec * 1000), tracks: [{ id: 'personaggi', name: 'Personaggi', kind: 'personaggi', volume: 1, muted: false, clips: [] }, { id: 'dialoghi', name: 'Sottotitoli', kind: 'dialoghi', volume: 1, muted: false, clips: [] }] }); p = setDoc(p, 'nodes', { ...node, timeline: id }); commit(p); }}>+ Crea timeline</button>
    </div>
  );

  const scrub = (e: React.PointerEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const at = (x: number) => set({ t: Math.max(0, Math.min(tl.durationMs, (x - rect.left) / zoom)), playing: false });
    at(e.clientX); startDrag(e, (_dx, _dy, ev) => at(ev.clientX));
  };
  const dragClip = (e: React.PointerEvent, c: Clip, edge: 'body' | 'start' | 'end') => {
    select({ nodeId, clipId: c.id, elementId: c.target });
    startDrag(e, (dx, _dy, ev) => {
      const d = dx / zoom; const s = (v: number) => snap(v, STEP, ev.altKey);
      const patch = edge === 'body' ? { startMs: Math.max(0, s(c.startMs + d)) }
        : edge === 'end' ? { durationMs: Math.max(STEP, s(c.durationMs + d)) }
        : (() => { const start = Math.max(0, Math.min(c.startMs + c.durationMs - STEP, s(c.startMs + d))); return { startMs: start, durationMs: c.startMs + c.durationMs - start }; })();
      save(patchClip(live().tl, c.id, patch), `clip:${c.id}:${edge}`);
    });
  };
  const addClip = (track: Track, type: Clip['type']) => {
    const layout = node.layout ? project.layouts[node.layout] : undefined;
    const el = layout?.elements.find((e) => e.id === sel.elementId);
    if ((type === 'show' || type === 'tween') && !el) { set({ status: 'Seleziona prima un elemento sul canvas: il clip agirà su quello.' }); return; }
    const id = newId(type, tl.tracks.flatMap((tr) => tr.clips.map((c) => c.id)));
    const clip: Clip = { id, type, startMs: snap(t, STEP), durationMs: 2000, ease: 'inOut', fadeInMs: 0, fadeOutMs: 0, volume: 1,
      ...(el && type !== 'caption' && type !== 'audio' ? { target: el.id } : {}), ...(type === 'tween' && el ? { to: { x: el.x, y: el.y } } : {}), ...(type === 'caption' ? { text: 'Nuovo sottotitolo' } : {}) };
    save({ ...tl, tracks: tl.tracks.map((tr) => (tr.id === track.id ? { ...tr, clips: [...tr.clips, clip] } : tr)) });
    select({ nodeId, clipId: id, elementId: clip.target });
  };
  const patchTrack = (id: string, patch: Partial<Track> | null) => save({ ...tl, tracks: patch === null ? tl.tracks.filter((tr) => tr.id !== id) : tl.tracks.map((tr) => (tr.id === id ? { ...tr, ...patch } : tr)) });
  const width = tl.durationMs * zoom;
  const names: Record<string, string> = { [CAMERA_TARGET]: 'Camera', ...Object.fromEntries((node.layout ? project.layouts[node.layout]?.elements ?? [] : []).map((e) => [e.id, e.name])) };

  return (
    <div className="timeline" data-testid="timeline">
      <div className="tl-toolbar">
        <button onClick={() => set({ playing: !playing, t: t >= tl.durationMs ? 0 : t })} data-testid="tl-play">{playing ? '⏸' : '▶'}</button>
        <button onClick={() => set({ t: 0, playing: false })}>⏮</button>
        <span className="tl-time" data-testid="tl-time">{fmt(t)} / {fmt(tl.durationMs)}</span>
        <label>Durata (s) <input type="number" step="0.5" min="0.5" value={tl.durationMs / 1000} onChange={(e) => save({ ...tl, durationMs: Math.max(500, Number(e.target.value) * 1000) })} /></label>
        <label>Zoom <input type="range" min="0.01" max="0.3" step="0.01" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
        <select value="" onChange={(e) => { const kind = e.target.value as Track['kind']; if (kind) save({ ...tl, tracks: [...tl.tracks, { id: newId(kind, tl.tracks.map((x) => x.id)), name: kind[0].toUpperCase() + kind.slice(1), kind, volume: 1, muted: false, clips: [] }] }); }}>
          <option value="">+ Traccia…</option>{TRACK_KINDS.map((k) => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}
        </select>
        <span className="hint">Trascina i clip, allungali dai bordi · Alt = senza calamita · Canc elimina</span>
      </div>
      <div className="tl-body">
        <div className="tl-heads">
          <div className="tl-head ruler-head" />
          {tl.tracks.map((tr) => (
            <div className="tl-head" key={tr.id}>
              <input value={tr.name} title={`Traccia «${tr.name}»: clic per rinominarla`} onChange={(e) => patchTrack(tr.id, { name: e.target.value })} />
              <button title={tr.muted ? 'Traccia spenta: clic per riaccenderla' : 'Traccia accesa: clic per spegnerla (i suoi clip non agiscono)'} className={tr.muted ? 'off' : ''} onClick={() => patchTrack(tr.id, { muted: !tr.muted })}>{tr.muted ? '◌' : '●'}</button>
              <select value="" title="Aggiungi un clip nel punto della testina" onChange={(e) => e.target.value && addClip(tr, e.target.value as Clip['type'])} data-testid={`add-clip-${tr.id}`}>
                <option value="">＋</option>{CLIP_TYPES.map((k) => <option key={k} value={k}>{valueLabel('type', k)}</option>)}
              </select>
              <button title="Elimina traccia" onClick={() => (tr.clips.length === 0 || sure(`Eliminare la traccia «${tr.name}» con ${tr.clips.length} clip?`)) && patchTrack(tr.id, null)}>✕</button>
            </div>
          ))}
        </div>
        <div className="tl-scroll">
          <div className="tl-lanes" style={{ width: width + 200 }}>
            <div className="tl-ruler" style={{ width }} onPointerDown={scrub} data-testid="tl-ruler">
              {Array.from({ length: Math.floor(tl.durationMs / 1000) + 1 }, (_, i) => <span key={i} style={{ left: i * 1000 * zoom }}>{i}s</span>)}
            </div>
            {tl.tracks.map((tr) => (
              <div className={`tl-lane ${tr.muted ? 'muted' : ''}`} key={tr.id} style={{ width }}>
                {tr.clips.map((c) => (
                  <div key={c.id} data-testid={`clip-${c.id}`} className={`clip ${c.type} ${sel.clipId === c.id ? 'selected' : ''}`} style={{ left: c.startMs * zoom, width: Math.max(8, c.durationMs * zoom) }} onPointerDown={(e) => dragClip(e, c, 'body')}>
                    <i className="trim start" onPointerDown={(e) => dragClip(e, c, 'start')} />
                    <span>{c.type === 'caption' ? c.text : `${valueLabel('type', c.type)} · ${names[c.target ?? ''] ?? c.target ?? c.assetId ?? ''}`}</span>
                    <i className="trim end" data-testid={`clip-${c.id}-end`} onPointerDown={(e) => dragClip(e, c, 'end')} />
                  </div>
                ))}
              </div>
            ))}
            <div className="playhead" style={{ left: t * zoom }} />
          </div>
        </div>
      </div>
    </div>
  );
}
