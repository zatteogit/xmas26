/** Posti dei modelli delle schermate (src/content/templates.ts): il contenuto sta nel riquadro dell'elemento,
 *  con il suo corpo, colore, rotazione e opacità. */
import type { CSSProperties, ReactNode } from 'react';
import type { Element } from '../../schemas';
import { cssColor } from './theme';
export { slotsOf } from '../content/templates';

export const slotStyle = (el: Element): CSSProperties => ({
  left: el.x - el.anchorX * el.width, top: el.y - el.anchorY * el.height, width: el.width, height: el.height,
  transformOrigin: `${el.anchorX * 100}% ${el.anchorY * 100}%`,
  transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
  opacity: el.opacity,
  fontSize: el.fontSize,
  color: el.kind === 'text' && el.color ? cssColor(el.color) : undefined,
});

/** Un posto del modello. Senza modello mette solo il contenuto, dove lo mette l'impaginazione di base. */
export function Slot({ at, children }: { at?: Element; children: ReactNode }) {
  if (!at) return <>{children}</>;
  return (
    <div className={`slot k-${at.kind}`} data-slot={at.id} data-size={at.fontSize ? '' : undefined} data-color={at.kind === 'text' && at.color ? '' : undefined} style={slotStyle(at)}>
      {children}
    </div>
  );
}

/** Pezzi dell'interfaccia (modello «interface»): dove si aggancia il pezzo. L'altezza la decide il contenuto:
 *  il fumetto e i sottotitoli crescono verso l'alto dal bordo basso, il premio resta centrato, la barra parte dall'angolo in alto a destra. */
export type UiPart = 'barra' | 'fumetto' | 'premio' | 'sottotitoli';
export function uiPlace(project: { game: { canvas: { width: number; height: number }; trials: { templates: { interface?: string } } }; layouts: Record<string, { elements: Element[] }> }, part: UiPart): CSSProperties | undefined {
  const id = project.game.trials.templates.interface, el = id ? project.layouts[id]?.elements.find((e) => e.id === part && e.visible !== false) : undefined;
  if (!el) return undefined;
  const { width: W, height: H } = project.game.canvas, left = el.x - el.anchorX * el.width, top = el.y - el.anchorY * el.height, right = left + el.width, bottom = top + el.height;
  const op = el.opacity !== undefined && el.opacity !== 1 ? { opacity: el.opacity } : {};
  if (part === 'fumetto') return { left, width: el.width, bottom: H - bottom, ...op };
  if (part === 'sottotitoli') return { left: left + el.width / 2, bottom: H - bottom, maxWidth: el.width, ...op };
  if (part === 'premio') return { left: left + el.width / 2, top: top + el.height / 2, width: el.width, ...op };
  return { right: W - right, top, ...op };
}
