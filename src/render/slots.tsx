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
