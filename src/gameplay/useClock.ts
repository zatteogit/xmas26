import { useEffect, useRef, useState } from 'react';
import { time } from '../engine/time';

/** Clock di scena in ms: avanza solo quando non è in pausa. */
export function useClock(paused: boolean, resetKey: unknown) {
  const [state, setState] = useState({ key: resetKey, t: 0 });
  const acc = useRef({ key: resetKey, t: 0 });
  if (!Object.is(acc.current.key, resetKey)) acc.current = { key: resetKey, t: 0 };
  useEffect(() => {
    if (paused) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => { acc.current.t += Math.min(100, now - last) * time.scale; last = now; setState({ ...acc.current }); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [paused, resetKey]);
  // Dopo un cambio di chiave il valore vecchio non deve trapelare nemmeno per un frame.
  return Object.is(state.key, resetKey) ? state.t : 0;
}
/** Esegue `fn` una volta quando il clock supera `ms`. */
export function useAfter(t: number, ms: number | undefined, enabled: boolean, fn: () => void) {
  const done = useRef(false);
  useEffect(() => { if (enabled && ms !== undefined && t >= ms && !done.current) { done.current = true; fn(); } });
}
