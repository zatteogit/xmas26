/** Posti dei modelli delle schermate (src/content/templates.ts): il contenuto sta nel riquadro dell'elemento,
 *  con il suo corpo, colore, rotazione e opacità. */
import type { CSSProperties, ReactNode } from 'react';
import type { Element } from '../../schemas';
import { cssColor } from './theme';
import { SLOTS, type TemplateKind } from '../content/templates';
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

/** Pezzi dell'interfaccia (modelli «interface», «shop», «radio», «gallery», «title», «end»): dove si aggancia il pezzo.
 *  Le misure che contano dipendono dal pezzo: alcuni hanno un riquadro fisso (le colonne del negozio, la barra del tributo),
 *  altri crescono con il contenuto dal lato agganciato (il fumetto e i sottotitoli verso l'alto dal bordo basso,
 *  il premio resta centrato, la barra parte dall'angolo in alto a destra). */
type UiProject = { game: { canvas: { width: number; height: number }; trials: { templates: Partial<Record<TemplateKind, string>> } }; layouts: Record<string, { elements: Element[] }> };
export type UiKind = Exclude<TemplateKind, 'versus' | 'questions'>;
export type UiPart<K extends UiKind = 'interface'> = (typeof SLOTS)[K][number];
type Box = { left: number; top: number; width: number; height: number; right: number; bottom: number; cx: number; cy: number };

/** Il riquadro di un posto del modello, in px sul palco; undefined se il gioco non ha il modello o il posto è nascosto. */
export function uiBox<K extends UiKind>(project: UiProject, part: UiPart<K>, kind: K): (Box & { opacity: number }) | undefined {
  const id = project.game.trials.templates[kind], el = id ? project.layouts[id]?.elements.find((e) => e.id === part && e.visible !== false) : undefined;
  if (!el) return undefined;
  const { width: W, height: H } = project.game.canvas, left = el.x - el.anchorX * el.width, top = el.y - el.anchorY * el.height;
  return { left, top, width: el.width, height: el.height, right: W - left - el.width, bottom: H - top - el.height, cx: left + el.width / 2, cy: top + el.height / 2, opacity: el.opacity ?? 1 };
}

const box = (b: Box): CSSProperties => ({ left: b.left, top: b.top, width: b.width, height: b.height, right: 'auto', bottom: 'auto' });
const topLeftWidth = (b: Box): CSSProperties => ({ left: b.left, top: b.top, width: b.width });
const RULES: { [K in UiKind]: Record<UiPart<K>, (b: Box) => CSSProperties> } = {
  interface: {
    fumetto: (b) => ({ left: b.left, width: b.width, bottom: b.bottom }),
    sottotitoli: (b) => ({ left: b.cx, bottom: b.bottom, maxWidth: b.width }),
    premio: (b) => ({ left: b.cx, top: b.cy, width: b.width }),
    barra: (b) => ({ right: b.right, top: b.top }),
  },
  shop: {
    insegna: (b) => ({ left: b.left, top: b.top }),
    portafoglio: (b) => ({ right: b.right, top: b.top }),
    vetrina: box, scaffale: box, scheda: box,
    comandi: (b) => ({ left: b.left, right: 'auto', width: b.width, bottom: b.bottom }),
    // l'uscita ha due aspetti (normale e «vai»): il foglio di stile li aggancia allo stesso angolo
    uscita: (b) => ({ '--uscita-r': `${b.right}px`, '--uscita-b': `${b.bottom}px` }) as CSSProperties,
  },
  radio: { console: topLeftWidth, comandi: topLeftWidth },
  gallery: {
    scheda: box,
    navigazione: (b) => ({ left: b.cx, bottom: b.bottom }),
    avanzamento: box,
  },
  // schermata iniziale: il testo si centra nel riquadro (se è più lungo va a capo); la riga dei tasti è una pillola centrata
  title: {
    titolo: topLeftWidth, sottotitolo: topLeftWidth, pulsanti: topLeftWidth,
    tasti: (b) => ({ left: b.cx, top: b.top, width: 'max-content', maxWidth: b.width, transform: 'translateX(-50%)' }),
  },
  end: { ricomincia: (b) => ({ left: b.left, right: 'auto', width: b.width, bottom: b.bottom }) },
};

/** Lo stile che mette il pezzo dove sta nel modello; undefined senza modello (vale il foglio di stile). */
export function uiPlace<K extends UiKind = 'interface'>(project: UiProject, part: UiPart<K>, kind: K = 'interface' as K): CSSProperties | undefined {
  const b = uiBox(project, part, kind);
  if (!b) return undefined;
  const st = (RULES[kind] as Record<string, (b: Box) => CSSProperties>)[part](b);
  return b.opacity !== 1 ? { ...st, opacity: b.opacity } : st;
}
