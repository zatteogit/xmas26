/** Trascinamento generico: delta in pixel schermo, una sola voce di cronologia per gesto. */
import type { PointerEvent as RPointerEvent } from 'react';
import { useStudio } from './store';

export function startDrag(e: RPointerEvent | PointerEvent, onMove: (dx: number, dy: number, ev: PointerEvent) => void, onEnd?: () => void) {
  e.preventDefault(); e.stopPropagation();
  const x0 = e.clientX, y0 = e.clientY;
  const move = (ev: PointerEvent) => onMove(ev.clientX - x0, ev.clientY - y0, ev);
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); useStudio.getState().endMerge(); onEnd?.(); };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
}
export const snap = (v: number, step: number, off = false) => (off ? v : Math.round(v / step) * step);
