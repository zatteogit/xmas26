/** Canvas dello Studio: lo stesso Stage del gioco, con selezione e manipolazione diretta. */
import { useMemo, useRef, useState } from 'react';
import { StoryRunner } from '../engine/runner';
import { MODULES } from '../ui/Player';
import type { Element, Layout, Project, Route } from '../../schemas';
import { sampleRoute } from '../gameplay/route';
import { FitBox, Stage } from '../render/Stage';
import type { Drawn } from '../render/evalStage';
import { assetUrl } from '../render/theme';
import { snap, startDrag } from './drag';
import { setDoc, useStudio } from './store';

const GRID = 10;

export function patchElement(p: Project, layout: Layout, id: string, patch: Partial<Element>): Project {
  return setDoc(p, 'layouts', { ...layout, elements: layout.elements.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
}

export function StageEditor({ project, nodeId }: { project: Project; nodeId: string }) {
  const { sel, t, commit, select } = useStudio();
  const scale = useRef(1);
  const [guides, setGuides] = useState(true);
  const [baseLayout, setBaseLayout] = useState(false);
  const node = project.nodes[nodeId];
  const layout = node.layout ? project.layouts[node.layout] : undefined;
  // Anteprima fedele dei moduli interattivi: lo stesso componente del gioco, fermo e non cliccabile.
  const ghostRunner = useMemo(() => new StoryRunner(project, { from: nodeId }), [project, nodeId]);
  const Ghost = node.type !== 'drive' && node.type !== 'cutscene' && node.type !== 'end' ? MODULES[node.type] : null;
  const live = () => { const p = useStudio.getState().project!; return { p, layout: p.layouts[layout!.id] }; };

  const move = (e: React.PointerEvent, el: Drawn) => {
    select({ nodeId, elementId: el.id });
    const base = layout!.elements.find((x) => x.id === el.id)!; if (base.locked) return;
    startDrag(e, (dx, dy, ev) => { const { p, layout: l } = live(); commit(patchElement(p, l, el.id, { x: snap(base.x + dx / scale.current, GRID, ev.altKey), y: snap(base.y + dy / scale.current, GRID, ev.altKey) }), `move:${el.id}`); });
  };
  /** Ridimensiona in modo uniforme attorno all'anchor: l'anchor (es. i piedi) resta fermo. */
  const resize = (e: React.PointerEvent, el: Drawn) => {
    const base = layout!.elements.find((x) => x.id === el.id)!;
    const rect = (e.currentTarget as HTMLElement).closest('.canvas')!.getBoundingClientRect();
    const dist = (ev: { clientX: number; clientY: number }) => Math.hypot((ev.clientX - rect.left) / scale.current - el.x, (ev.clientY - rect.top) / scale.current - el.y) || 1;
    const d0 = dist(e);
    startDrag(e, (_dx, _dy, ev) => { const k = dist(ev) / d0; const { p, layout: l } = live(); commit(patchElement(p, l, el.id, { width: Math.max(4, Math.round(base.width * k)), height: Math.max(4, Math.round(base.height * k)) }), `resize:${el.id}`); });
  };
  const rotate = (e: React.PointerEvent, el: Drawn) => {
    const rect = (e.currentTarget as HTMLElement).closest('.canvas')!.getBoundingClientRect();
    startDrag(e, (_dx, _dy, ev) => {
      const a = (Math.atan2((ev.clientY - rect.top) / scale.current - el.y, (ev.clientX - rect.left) / scale.current - el.x) * 180) / Math.PI + 90;
      const { p, layout: l } = live(); commit(patchElement(p, l, el.id, { rotation: snap(a, 5, ev.altKey) }), `rotate:${el.id}`);
    });
  };

  if (node.type === 'drive') return <FitBox project={project} onScale={(s) => (scale.current = s)}><RouteEditor project={project} route={project.routes[node.content!]} scale={scale} /></FitBox>;
  // Senza layout (prove, gare): si vede comunque il modulo com'è in gioco, fermo sul primo fotogramma.
  if (!layout && Ghost && node.content) return <div className="stage-editor"><FitBox project={project}><div className="module-solo" data-testid="module-ghost"><Ghost project={project} node={node} runner={ghostRunner} complete={() => {}} auto={false} paused autopilot={false} muted /></div></FitBox></div>;
  if (!layout) return <div className="empty">Questa scena non ha un layout. Creane uno dall'ispettore.</div>;
  return (
    <div className="stage-editor" onPointerDown={() => select({ nodeId })}>
      <FitBox project={project} onScale={(s) => (scale.current = s)}>
        <Stage project={project} layoutId={layout.id} timelineId={baseLayout ? undefined : node.timeline} t={baseLayout ? 0 : t} onElementDown={move}
          overlay={(frame) => {
            const el = frame.elements.find((x) => x.id === sel.elementId); if (!el) return null;
            const w = el.width * el.scale, h = el.height * el.scale;
            return (
              <div className="selection" data-testid="selection" style={{ left: el.x - el.anchorX * w, top: el.y - el.anchorY * h, width: w, height: h, transformOrigin: `${el.anchorX * 100}% ${el.anchorY * 100}%`, transform: `rotate(${el.rotation}deg)` }}>
                {(['nw', 'ne', 'sw', 'se'] as const).map((c) => <i key={c} className={`handle ${c}`} onPointerDown={(e) => resize(e, el)} />)}
                <i className="handle rot" onPointerDown={(e) => rotate(e, el)} />
                <i className="anchor" style={{ left: `${el.anchorX * 100}%`, top: `${el.anchorY * 100}%` }} />
              </div>
            );
          }}>
          {guides && <div className="guides"><div className="safe" /></div>}
        </Stage>
        {Ghost && (node.content || node.type === 'radio') && <div className="module-ghost" data-testid="module-ghost"><Ghost project={project} node={node} runner={ghostRunner} complete={() => {}} auto={false} paused autopilot={false} muted /></div>}
      </FitBox>
      <div className="guides-toggle stage-view-options">
        <label><input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} /> Guide e area sicura</label>
        {node.timeline && <label title="Mostra le posizioni originali e i livelli visibili anche fuori dai clip. Vale solo mentre modifichi.">
          <input type="checkbox" checked={baseLayout} onChange={(e) => setBaseLayout(e.target.checked)} /> Layout base
        </label>}
      </div>
    </div>
  );
}

/** Editor del percorso guida: punti trascinabili, doppio clic per aggiungere. */
function RouteEditor({ project, route, scale }: { project: Project; route: Route; scale: { current: number } }) {
  const commit = useStudio((s) => s.commit);
  const city = project.cities[route.city];
  // La mappa della città ha le sue misure: si adatta al canvas dell'editor mantenendo le proporzioni.
  const canvas = project.game.canvas; const fit = Math.min(canvas.width / city.width, canvas.height / city.height);
  const width = city.width * fit, height = city.height * fit, left = (canvas.width - width) / 2, top = (canvas.height - height) / 2;
  const dot = Math.max(city.width, city.height) / 70;
  const samples = sampleRoute(route.points, 120, city.laneWidth * 0.9);
  const save = (r: Route, key?: string) => commit(setDoc(useStudio.getState().project!, 'routes', r), key);
  const cur = () => useStudio.getState().project!.routes[route.id];
  return (
    <div className="stage">
      <img src={assetUrl(project, city.background)} alt="" style={{ position: 'absolute', left, top, width, height }} />
      <svg className="route-editor" viewBox={`0 0 ${city.width} ${city.height}`} width={width} height={height} style={{ position: 'absolute', left, top }}
        onDoubleClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); save({ ...route, points: [...route.points, { x: Math.round((e.clientX - r.left) / (scale.current * fit)), y: Math.round((e.clientY - r.top) / (scale.current * fit)) }] }); }}>
        {city.streets.map((st) => <polyline key={st.id} points={st.points.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="var(--c-road)" strokeWidth={city.laneWidth} strokeLinecap="round" opacity=".45" />)}
        <polyline points={samples.map((s) => `${s.x},${s.y}`).join(' ')} fill="none" stroke="var(--c-accent)" strokeWidth={city.laneWidth} strokeLinecap="round" strokeLinejoin="round" opacity=".85" />
        <polyline points={samples.map((s) => `${s.x},${s.y}`).join(' ')} fill="none" stroke="var(--c-roadLine)" strokeWidth={dot * 0.2} strokeDasharray={`${dot} ${dot}`} />
        {city.areas.map((ar) => <polygon key={ar.id} points={ar.points.map((q) => `${q.x},${q.y}`).join(' ')} fill={ar.kind === 'water' ? 'var(--c-water, #6fb7d9)' : ar.kind === 'park' ? 'var(--c-park, #6aa86f)' : 'var(--c-sidewalk, #cfc8b8)'} opacity=".55" />)}
        {city.landmarks.map((l) => l.shape === 'circle' ? <ellipse key={l.id} cx={l.x} cy={l.y} rx={l.w / 2} ry={l.h / 2} fill="var(--c-landmark, #f4efe2)" /> : <rect key={l.id} x={l.x - l.w / 2} y={l.y - l.h / 2} width={l.w} height={l.h} rx={l.shape === 'water' ? l.h / 2 : 0} fill={l.shape === 'water' ? 'var(--c-water, #6fb7d9)' : 'var(--c-landmark, #f4efe2)'} />)}
        {route.pickups.map((pk) => { const s = samples[Math.round(pk.at * (samples.length - 1))]; return <circle key={pk.id} cx={s.x} cy={s.y} r={dot * 0.7} fill="var(--c-accent2)" />; })}
        {route.points.map((pt, i) => (
          <g key={i}>
            <circle cx={pt.x} cy={pt.y} r={dot} className="route-point" data-testid={`route-point-${i}`}
              onPointerDown={(e) => startDrag(e, (dx, dy) => save({ ...cur(), points: cur().points.map((q, j) => (j === i ? { x: Math.round(pt.x + dx / (scale.current * fit)), y: Math.round(pt.y + dy / (scale.current * fit)) } : q)) }, `route:${i}`))}
              onContextMenu={(e) => { e.preventDefault(); if (route.points.length > 2) save({ ...route, points: route.points.filter((_, j) => j !== i) }); }} />
            <text x={pt.x} y={pt.y + dot * 0.35} textAnchor="middle" fontSize={dot} fill="#fff" pointerEvents="none">{i + 1}</text>
          </g>
        ))}
      </svg>
      <div className="caption">Trascina i punti · doppio clic per aggiungerne uno · clic destro per toglierlo</div>
    </div>
  );
}
