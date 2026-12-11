import { useEffect, useMemo, useRef, useState } from 'react';
import type { Project } from '../../schemas';
import { END } from '../engine/graph';
import { valueLabel } from './labels';
import { blocksOf } from './scaletta';
import { storyLinks, type StoryLink } from './storyLinks';

const cardWidth = 202;
const cardHeight = 68;
const column = 252;
const rowHeight = 128;

function arrange(project: Project, links: StoryLink[]) {
  const groups = blocksOf(project).map((block) => ({ title: block.title, ids: project.game.sequence.slice(block.from, block.to + 1).filter(id => project.nodes[id]) }));
  const main = new Set(groups.flatMap(group => group.ids));
  const others = [...new Set([...Object.keys(project.nodes), ...links.map(link => link.to)])].filter(id => !main.has(id));
  for (let i = 0; i < others.length; i += 6) groups.push({ title: i === 0 ? 'Fuori scaletta e fine' : '', ids: others.slice(i, i + 6) });
  const points = new Map(groups.flatMap((group, row) => group.ids.map((id, i) => [id, { x: 28 + i * column, y: 38 + row * rowHeight }] as const)));
  return { groups, points, width: Math.max(1, ...groups.map(group => group.ids.length)) * column + 28, height: groups.length * rowHeight + 20 };
}

export function StoryGraph({ project, currentId, select, edit }: {
  project: Project; currentId: string; select: (id: string) => void; edit: () => void;
}) {
  const links = useMemo(() => storyLinks(project), [project]);
  const chart = useMemo(() => arrange(project, links), [project, links]);
  const [whole, setWhole] = useState(false);
  const [zoom, setZoom] = useState(.9);
  const view = useRef<HTMLDivElement>(null);
  const pan = useRef<{ x: number; y: number; left: number; top: number }>(undefined);
  const titleOf = (id: string) => id === END ? 'Fine del gioco' : project.nodes[id]?.title ?? (id ? id + ' · scena mancante' : 'Seleziona una scena');
  const center = () => {
    const box = view.current, point = chart.points.get(currentId);
    if (box && point) box.scrollTo({ left: (point.x + cardWidth / 2) * zoom - box.clientWidth / 2, top: (point.y + cardHeight / 2) * zoom - box.clientHeight / 2 });
  };
  useEffect(center, [currentId, whole, zoom, chart]);
  const incoming = links.filter(link => link.to === currentId);
  const outgoing = links.filter(link => link.from === currentId);
  const focusLinks = (rows: StoryLink[], endpoint: 'from' | 'to') => rows.length ? rows.map((link, index) => (
    <button className={`graph-route ${link.kind}`} key={index} disabled={!project.nodes[link[endpoint]]} onClick={() => select(link[endpoint])}>
      <small>{link.label}</small><strong>{titleOf(link[endpoint])}</strong>
    </button>
  )) : <p className="hint">{endpoint === 'from' ? 'Punto di partenza o scena isolata' : 'Nessuna uscita'}</p>;
  return (
    <section className="story-graph" data-testid="story-graph" aria-label="Grafo delle diramazioni">
      <header className="workspace-toolbar">
        <h2>Diramazioni</h2>
        <div className="group">
          <button aria-pressed={!whole} onClick={() => setWhole(false)}>Intorno alla scena</button>
          <button aria-pressed={whole} onClick={() => setWhole(true)}>Tutto il gioco</button>
        </div>
        {whole && <>
          <button onClick={center}>Centra scena</button>
          <button onClick={() => {
            const box = view.current;
            if (box) setZoom(Math.max(.12, Math.min(1, (box.clientWidth - 8) / chart.width, (box.clientHeight - 8) / chart.height)));
          }}>Adatta</button>
          <label>Zoom <input type="range" min=".12" max="1.3" step=".01" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} aria-label="Zoom del grafo" /></label>
        </>}
      </header>
      {whole ? <div ref={view} className="graph-overview" tabIndex={0} aria-label="Panoramica del grafo"
          onPointerDown={(event) => {
            if (event.button !== 0 || (event.target as Element).closest('button')) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            pan.current = { x: event.clientX, y: event.clientY, left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop };
          }}
          onPointerMove={(event) => {
            const p = pan.current;
            if (!p) return;
            event.currentTarget.scrollTo(p.left + p.x - event.clientX, p.top + p.y - event.clientY);
          }}
          onLostPointerCapture={() => { pan.current = undefined; }}>
        <div className="graph-scroll-space" style={{ width: chart.width * zoom, height: chart.height * zoom }}>
          <div className="graph-board" style={{ width: chart.width, height: chart.height, transform: `scale(${zoom})` }}>
            <svg width={chart.width} height={chart.height} aria-hidden="true">
              <defs><marker id="story-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto" markerUnits="userSpaceOnUse"><path d="M1 1L7 4L1 7" /></marker></defs>
              {links.map((link, i) => {
                const from = chart.points.get(link.from), to = chart.points.get(link.to);
                if (!from || !to) return null;
                const x = from.x + cardWidth, y = from.y + cardHeight / 2;
                const bx = to.x, by = to.y + cardHeight / 2;
                const active = link.from === currentId || link.to === currentId;
                const curve = from.y === to.y && bx > x
                  ? `M${x},${y} C${x + 25},${y} ${bx - 25},${by} ${bx},${by}`
                  : `M${x},${y} C${x + 28},${y} ${x + 28},${y + 53} ${x},${y + 53} H${bx - 14} Q${bx - 9},${y + 53} ${bx - 9},${y + 53 + Math.sign(by - y - 53) * 5} V${by} H${bx}`;
                return <path key={i} className={`${link.kind}${active ? ' active' : ''}`} d={curve} markerEnd="url(#story-arrow)"><title>{link.label}</title></path>;
              })}
            </svg>
            {chart.groups.map((group, i) => <h3 key={i} style={{ top: i * rowHeight + 8 }}>{group.title}</h3>)}
            {[...chart.points].map(([id, point]) => <button key={id} className="graph-node" style={{ left: point.x, top: point.y, width: cardWidth, height: cardHeight }}
              aria-pressed={id === currentId} disabled={!project.nodes[id]} onClick={() => select(id)}>
              <strong>{titleOf(id)}</strong><small>{project.nodes[id] ? valueLabel('type', project.nodes[id].type) : id === END ? 'Terminale' : 'Collegamento interrotto'}</small>
            </button>)}
          </div>
        </div>
      </div> : <div className="graph-neighborhood">
        <section><h3>Da dove si arriva</h3>{focusLinks(incoming, 'from')}</section>
        <section className="graph-current"><small>Scena selezionata</small><h3>{titleOf(currentId)}</h3><button onClick={edit}>Apri scena</button></section>
        <section><h3>Dove si va</h3>{focusLinks(outgoing, 'to')}</section>
      </div>}
      <footer className="graph-legend"><span>Sequenza</span><span className="outcome">Esito</span><span className="jump">Salto</span><span className="gate">Varco</span></footer>
    </section>
  );
}
