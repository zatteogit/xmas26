import { useEffect, useMemo, useRef, useState } from 'react';
import type { City, Node, Project } from '../../schemas';
import { StoryRunner } from '../engine/runner';
import { Drive, type DriveSample } from '../gameplay/Drive';
import { FitBox } from '../render/Stage';

type CameraKey = 'closeZoom' | 'farZoom' | 'leadSec';
const cameraFields: { key: CameraKey; title: string; min: number; max: number; step: number }[] = [
  { key: 'closeZoom', title: 'Zoom da fermo', min: .3, max: 8, step: .01 },
  { key: 'farZoom', title: 'Zoom in velocità', min: .3, max: 8, step: .01 },
  { key: 'leadSec', title: 'Sguardo in avanti (s)', min: 0, max: 3, step: .05 },
];

export function DriveWorkbench({ project, node, openCity }: { project: Project; node: Node; openCity: (id: string) => void }) {
  const route = node.content ? project.routes[node.content] : undefined;
  const source = route?.city ? project.cities[route.city] : undefined;
  const [cameraChanges, setCameraChanges] = useState<Partial<City['camera']>>({});
  const [traffic, setTraffic] = useState(false);
  const [collisions, setCollisions] = useState(false);
  const [paused, setPaused] = useState(false);
  const [assisted, setAssisted] = useState(false);
  const [run, setRun] = useState(0);
  const [trafficDraft, setTrafficDraft] = useState<number | null>(null);
  const [trafficOverride, setTrafficOverride] = useState<number | null>(null);
  const [pace, setPace] = useState(100);
  const [sample, setSample] = useState<DriveSample>();
  const [finished, setFinished] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const trafficCount = trafficDraft ?? source?.traffic ?? 0;
  const camera = source?.id === 'eur' && source.ground && source.look.vectorMap ? { ...source.camera, ...cameraChanges } : undefined;
  const simulation = useMemo(() => {
    if (!source || trafficOverride === null) return project;
    return { ...project, cities: { ...project.cities, [source.id]: { ...source, traffic: trafficOverride } } };
  }, [project, source, trafficOverride]);
  const runner = useMemo(() => new StoryRunner(simulation, { from: node.id, mode: 'play' }), [simulation, node.id, run]);
  useEffect(() => { stage.current?.focus({ preventScroll: true }); }, [run]);
  const restart = () => {
    setTrafficOverride(trafficDraft);
    setRun(run + 1);
    setSample(undefined);
    setFinished(false);
    setPaused(false);
  };
  if (!route || route.points.length < 2) return <div className="empty">Assegna un percorso valido alla scena nell’ispettore per guidare.</div>;

  return (
    <section className="drive-workbench" data-testid="drive-workbench" aria-label="Anteprima di guida">
      <header className="workspace-toolbar">
        <button onClick={() => { setPaused(!paused); stage.current?.focus(); }}>{paused ? 'Riprendi' : 'Pausa'}</button>
        <button onClick={restart}>Ricomincia</button>
        <label><input type="checkbox" checked={assisted} onChange={(event) => { setAssisted(event.target.checked); stage.current?.focus(); }} /> Guida assistita</label>
        <label><input type="checkbox" checked={traffic} onChange={(event) => { setTraffic(event.target.checked); stage.current?.focus(); }} /> Traffico</label>
        <label><input type="checkbox" checked={collisions} onChange={(event) => { setCollisions(event.target.checked); stage.current?.focus(); }} /> Collisioni</label>
      </header>
      <details className="drive-adjust">
        <summary>Regolazioni per la prova</summary>
        <div className="drive-controls">
          {camera && cameraFields.map(field => <label key={field.key}>
            <span>{field.title} <output>{camera[field.key].toFixed(2)}</output></span>
            <input type="range" aria-label={field.title} min={field.min} max={field.max} step={field.step} value={camera[field.key]}
              onChange={(event) => setCameraChanges({ ...cameraChanges, [field.key]: Number(event.target.value) })} />
          </label>)}
          {source && <label><span>Auto previste <output>{trafficCount}</output></span>
            <input type="range" aria-label="Auto previste" min="0" max="40" step="1" value={trafficCount} onChange={event => setTrafficDraft(Number(event.target.value))} />
          </label>}
          <label><span>Ritmo traffico <output>{pace}%</output></span>
            <input type="range" aria-label="Ritmo traffico" min="20" max="150" step="5" value={pace} onChange={event => setPace(Number(event.target.value))} />
          </label>
          <div className="drive-adjust-actions">
            {source && trafficCount !== (trafficOverride ?? source.traffic) && <button onClick={restart}>Riavvia con {trafficCount} auto</button>}
            <button onClick={() => { setCameraChanges({}); setPace(100); setTrafficDraft(null); if (trafficOverride !== null) { setTrafficOverride(null); setRun(run + 1); setSample(undefined); setFinished(false); } }}>Ripristina valori</button>
            {source && <button onClick={() => openCity(source.id)}>Modifica città nell’ispettore</button>}
          </div>
        </div>
      </details>
      <div className="drive-test-stage" tabIndex={0} ref={stage} aria-label="Volante, guida con le frecce o il controller"
        onPointerDown={(event) => { if (!(event.target as Element).closest('button, input')) stage.current?.focus({ preventScroll: true }); }}>
        <FitBox project={simulation}>
          <Drive key={run} project={simulation} node={node} runner={runner} paused={paused || finished}
            autopilot={assisted} auto={false} muted complete={() => setFinished(true)}
            diagnostics={{ camera, trafficPace: pace / 100, traffic, collisions, sample: setSample }} />
        </FitBox>
      </div>
      <footer className="drive-readings" data-testid="drive-readings">
        {sample ? <>
          <span data-testid="drive-debug-zoom">Zoom <strong>{sample.zoom.toFixed(2)}×</strong></span>
          <span>Velocità <strong>{Math.round(sample.kmh)} km/h</strong></span>
          <span data-testid="drive-debug-traffic" data-cars={sample.cars} title={`${sample.cars} auto. Il totale può includere altri veicoli.`}>Traffico in vista <strong>{sample.nearby}/{sample.trafficTotal}</strong>{sample.nearby > 0 && ` · media ${Math.round(sample.averageKmh)} km/h`}</span>
          <span data-testid="drive-debug-impacts">Urti <strong>{sample.bumps}</strong>{sample.lastImpactKmh !== undefined && ` · ultimo ${Math.round(sample.lastImpactKmh)} km/h`}</span>
        </> : <span>Carico la scena…</span>}
        {finished && <strong>Prova conclusa</strong>}
        {collisions && <small>Veicoli e ostacoli in arancio. Celle solide rosse, acqua blu.</small>}
      </footer>
    </section>
  );
}
