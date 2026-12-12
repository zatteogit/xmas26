/** Modelli delle schermate: una scena (layout) i cui elementi sono «posti». La schermata mette il contenuto vero
 *  (nome, titolo, risposte…) nel riquadro dell'elemento con lo stesso ID. Quali scene sono modelli lo dice
 *  game.json (trials.templates); si disegnano in Figma come le altre scene. Rendering: src/render/slots.tsx. */
import type { Element, Project } from '../../schemas';

/** I posti che ogni modello deve avere (ID degli elementi). */
export const SLOTS = {
  versus: ['chi-gioca', 'nome-chi-gioca', 'sfidante', 'nome-sfidante', 'argomento', 'titolo', 'vs', 'frase', 'scelta', 'via', 'dal-vivo'],
  questions: ['intestazione', 'tempo', 'domanda', 'risposte', 'verdetto'],
  // interfaccia: conta dove sta il riquadro (e l'opacità); l'altezza la decide il contenuto, che cresce dal lato agganciato
  interface: ['barra', 'fumetto', 'premio', 'sottotitoli'],
  // negozio e garage: insegna, portafoglio, le tre colonne (vetrina, scaffale, scheda), comandi e uscita
  shop: ['insegna', 'portafoglio', 'vetrina', 'scaffale', 'scheda', 'comandi', 'uscita'],
  // autoradio: la console (manopole, display, tasti) e la riga sotto (sintonizza, metti in moto)
  radio: ['console', 'comandi'],
  // tributo: dove sta la scheda dell'avatar (al centro del riquadro), le frecce e la barra di avanzamento
  gallery: ['scheda', 'navigazione', 'avanzamento'],
  // schermata iniziale: titolo, sottotitolo e pulsanti centrati nel loro riquadro; la riga dei tasti è una pillola centrata
  title: ['titolo', 'sottotitolo', 'pulsanti', 'tasti'],
  // fine: il pulsante «Ricomincia», centrato nel riquadro e agganciato al bordo basso
  end: ['ricomincia'],
} as const;
export type TemplateKind = keyof typeof SLOTS;
export type Slots = Partial<Record<string, Element>>;

/** I posti del modello di una schermata, o undefined se il gioco non ne ha uno (vale l'impaginazione di base). */
export function slotsOf(project: Project, kind: TemplateKind): Slots | undefined {
  const id = project.game.trials.templates[kind], layout = id ? project.layouts[id] : undefined;
  if (!layout) return undefined;
  return Object.fromEntries(layout.elements.filter((e) => e.visible !== false).map((e) => [e.id, e]));
}

/** I posti che mancano nel modello (per la validazione). */
export const missingSlots = (project: Project, kind: TemplateKind) => {
  const id = project.game.trials.templates[kind], layout = id ? project.layouts[id] : undefined;
  return layout ? SLOTS[kind].filter((s) => !layout.elements.some((e) => e.id === s)) : [];
};
