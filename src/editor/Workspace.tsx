import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

const key = 'xmas26.studio.workspace';
const defaults = { left: 280, right: 360, bottom: 260 };
type Panel = keyof typeof defaults;
type Sizes = typeof defaults;

function restore(): Sizes {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
    return Object.fromEntries(Object.entries(defaults).map(([name, value]) => [
      name, Number.isFinite(saved?.[name]) ? saved[name] : value,
    ])) as Sizes;
  } catch { return defaults; }
}

export function Workspace({ children, timeline }: { children: ReactNode; timeline: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 1440, height: 900 });
  const [sizes, setSizes] = useState(restore);
  const drag = useRef<{ panel: Panel; origin: number; size: number }>(undefined);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setDimensions(entry.contentRect));
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(sizes)); } catch { /* preferenze facoltative */ } }, [sizes]);

  const width = dimensions.width;
  const min = { left: Math.min(196, width * .23), right: Math.min(226, width * .25), bottom: 100 };
  const max = { left: Math.max(min.left, width * .38), right: Math.max(min.right, width * .40), bottom: Math.max(min.bottom, dimensions.height * .58) };
  const clamp = (panel: Panel, value: number) => Math.round(Math.max(min[panel], Math.min(max[panel], value)));
  const current = { left: clamp('left', sizes.left), right: clamp('right', sizes.right), bottom: clamp('bottom', sizes.bottom) };
  const style = {
    '--studio-left': current.left + 'px',
    '--studio-right': current.right + 'px',
    '--studio-bottom': (timeline ? current.bottom : 0) + 'px',
  } as CSSProperties;
  const resize = (panel: Panel, value: number) => setSizes((prev) => ({ ...prev, [panel]: clamp(panel, value) }));
  const separator = (panel: Panel, label: string) => {
    const horizontal = panel === 'bottom';
    return <div className={`workspace-divider divider-${panel}`} role="separator" tabIndex={0} aria-label={label}
      aria-orientation={horizontal ? 'horizontal' : 'vertical'} aria-controls={horizontal ? 'scene-timeline' : `studio-${panel}`}
      aria-valuemin={Math.ceil(min[panel])} aria-valuemax={Math.floor(max[panel])} aria-valuenow={current[panel]}
      title={label + ' · trascina o usa le frecce · doppio clic ripristina'}
      onDoubleClick={() => resize(panel, defaults[panel])}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.focus();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { panel, origin: horizontal ? event.clientY : event.clientX, size: current[panel] };
      }}
      onPointerMove={(event) => {
        const d = drag.current;
        if (d?.panel !== panel || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const delta = (horizontal ? event.clientY : event.clientX) - d.origin;
        resize(panel, d.size + (panel === 'left' ? delta : -delta));
      }}
      onLostPointerCapture={() => { drag.current = undefined; }}
      onKeyDown={(event) => {
        const delta = horizontal ? ({ ArrowUp: 1, ArrowDown: -1 }) : ({ ArrowLeft: panel === 'left' ? -1 : 1, ArrowRight: panel === 'left' ? 1 : -1 });
        const direction = delta[event.key as keyof typeof delta];
        if (!direction && event.key !== 'Home' && event.key !== 'End') return;
        event.preventDefault();
        event.stopPropagation();
        resize(panel, event.key === 'Home' ? min[panel] : event.key === 'End' ? max[panel] : current[panel] + (direction ?? 0) * (event.shiftKey ? 40 : 12));
      }} />;
  };
  return <div ref={root} className={`studio${timeline ? '' : ' studio-canvas-only'}`} style={style}>
    {children}
    {separator('left', 'Larghezza del pannello Scene')}
    {separator('right', 'Larghezza dell’ispettore')}
    {timeline && separator('bottom', 'Altezza della timeline')}
  </div>;
}
