/** Galleria (tributo): scorre da sola al proprio ritmo. Si può andare avanti e indietro, mai saltarla in automatico. */
import { useState } from 'react';
import { Stage } from '../render/Stage';
import { uiPlace } from '../render/slots';
import { assetUrl } from '../render/theme';
import type { ModuleProps } from './types';
import { useAfter, useClock } from './useClock';
import { useKey } from './useKey';

export const galleryDurationSec = (g: { secondsPerEntry: number; entries: unknown[] }) => g.secondsPerEntry * (g.entries.length + 2);

export function Gallery({ project, node, complete, paused }: ModuleProps) {
  const g = project.galleries[node.content!], T = project.game.ui.gallery;
  const [offset, setOffset] = useState(0);
  const step = g.secondsPerEntry * 1000;
  const t = useClock(paused, 'gallery') + offset;
  const total = step * (g.entries.length + 2); // introduzione + voci + chiusura
  const slide = Math.max(0, Math.min(g.entries.length + 1, Math.floor(t / step)));
  useAfter(t, total, true, () => complete());
  const go = (d: number) => setOffset(offset + (slide + d) * step - t + 1);
  useKey((e) => { if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft' && slide > 0) go(-1); });
  const entry = g.entries[slide - 1];
  return (
    <Stage project={project} layoutId={node.layout}>
      <div className="gallery" data-testid="gallery">
        <div className="gallery-slot" style={uiPlace(project, 'scheda', 'gallery')}>
          {slide === 0 && <div className="gallery-card" key="intro"><h1>{g.title}</h1><p>{g.intro}</p></div>}
          {entry && (
            <div className="gallery-entry" key={entry.id} data-testid={`gallery-${entry.id}`}>
              <img src={assetUrl(project, entry.image)} alt="" />
              <div><span className="year">{entry.year}</span><h2>{entry.title}</h2><p>{entry.caption}</p></div>
            </div>
          )}
          {slide > g.entries.length && <div className="gallery-card" key="outro"><p className="outro">{g.outro}</p></div>}
        </div>
        <div className="gallery-nav" style={uiPlace(project, 'navigazione', 'gallery')}>
          <button onClick={() => go(-1)} disabled={slide === 0} aria-label={T.back}>{T.backIcon}</button>
          <span className="dots">{Array.from({ length: g.entries.length + 2 }, (_, i) => <i key={i} className={i === slide ? 'on' : i < slide ? 'seen' : ''} />)}</span>
          <button onClick={() => go(1)} aria-label={T.next} data-testid="gallery-next">{T.nextIcon}</button>
        </div>
        <div className="gallery-progress" style={uiPlace(project, 'avanzamento', 'gallery')}><i style={{ width: `${((t % step) / step) * 100}%` }} /></div>
      </div>
    </Stage>
  );
}
