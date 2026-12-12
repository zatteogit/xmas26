/** Palco 1920×1080 condiviso da gioco e Studio. Disegna ciò che evalStage restituisce. */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import type { Project } from '../../schemas';
import { evalStage, type Drawn, type Frame } from './evalStage';
import { activeTheme, assetUrl, cssColor, themeVars } from './theme';
import { uiPlace } from './slots';
import { PadTextProvider } from '../ui/pad';

/** Scala uniforme del canvas logico dentro lo spazio disponibile. */
export function FitBox({ project, children, onScale }: { project: Project; children: ReactNode; onScale?: (s: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const { width, height } = project.game.canvas;
  useEffect(() => {
    const el = ref.current!;
    const fit = () => { const s = Math.min(el.clientWidth / width, el.clientHeight / height) || 1; setScale(s); onScale?.(s); };
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    return () => ro.disconnect();
  }, [width, height]);
  return (
    <div ref={ref} className="fitbox">
      <div className="canvas" style={{ width, height, transform: `translate(-50%, -50%) scale(${scale})`, ...themeVars(activeTheme(project)), ...shotVars(project) }}><PadTextProvider value={project.game.ui.pad}>{children}</PadTextProvider></div>
    </div>
  );
}

/** Inquadratura dei dialoghi come variabili CSS: i valori stanno in game.json, non nello stile. */
const shotVars = (project: Project) => { const s = project.game.shot; return { '--shot-blur': `${s.blur}px`, '--shot-zoom': s.zoom, '--shot-dim': s.dim, '--actor-h': `${s.actorHeight}px`, '--actor-drop': `${s.actorDrop}px`, '--shot-pan': `${s.pan}px`, '--panel-blur': `${s.panelBlur}px` } as CSSProperties; };

export const elementStyle = (el: Drawn): CSSProperties => ({
  position: 'absolute',
  left: el.x - el.anchorX * el.width, top: el.y - el.anchorY * el.height, width: el.width, height: el.height,
  transformOrigin: `${el.anchorX * 100}% ${el.anchorY * 100}%`,
  transform: `rotate(${el.rotation}deg) scale(${el.scale * (el.flipX ? -1 : 1)}, ${el.scale})`,
  opacity: el.opacity,
  filter: el.blur > 0.05 ? `blur(${el.blur}px)` : undefined,
});

type StageProps = {
  project: Project; layoutId?: string; timelineId?: string; t?: number;
  /** Solo Studio: clic sugli elementi e overlay di selezione. */
  onElementDown?: (e: PointerEvent, el: Drawn) => void;
  overlay?: (frame: Frame) => ReactNode;
  captions?: boolean;
  className?: string;
  children?: ReactNode;
};

export function Stage({ project, layoutId, timelineId, t = 0, onElementDown, overlay, captions = true, className, children }: StageProps) {
  const layout = layoutId ? project.layouts[layoutId] : undefined;
  const frame = evalStage(layout, timelineId ? project.timelines[timelineId] : undefined, t);
  const cam = frame.camera;
  return (
    <div className={`stage ${className ?? ''}`} style={{ background: cssColor(layout?.background, 'var(--c-bg)') }}>
      <div className="stage-world" style={{ transform: `translate(${-cam.x}px, ${-cam.y}px) scale(${cam.scale})` }}>
        {frame.elements.map((el) => {
          // I posti del dialogo sono segni a terra: si vedono e si spostano nello Studio, in gioco ci va chi parla.
          if (el.role && !onElementDown) return null;
          const common = { 'data-el': el.id, style: elementStyle(el), onPointerDown: onElementDown && ((e: PointerEvent) => onElementDown(e, el)) };
          if (el.kind === 'image') { const src = assetUrl(project, el.assetId); return src ? <img key={el.id} {...common} className={el.role ? 'mark' : el.assetId?.startsWith('char.') ? 'alive' : undefined} data-role={el.role} src={src} alt="" draggable={false} /> : <div key={el.id} {...common} className="missing">{el.assetId ?? project.game.ui.stage.noAsset}</div>; }
          if (el.kind === 'rect') return <div key={el.id} {...common} style={{ ...common.style, background: cssColor(el.color, 'var(--c-surface)'), borderRadius: el.radius ?? 0 }} />;
          return <div key={el.id} {...common} className="stage-text" style={{ ...common.style, color: cssColor(el.color, 'var(--c-text)'), fontSize: el.fontSize ?? 34, fontFamily: `var(--f-${el.fontToken ?? 'body'})`, textAlign: el.align ?? 'left' }}>{el.text}</div>;
        })}
        {overlay?.(frame)}
      </div>
      {children}
      {captions && frame.captions.map((c, i) => (
        <div key={i} className="caption" style={uiPlace(project, 'sottotitoli')}>{c.speaker && <b>{project.characters[c.speaker]?.name ?? c.speaker}</b>}{c.text}</div>
      ))}
    </div>
  );
}
