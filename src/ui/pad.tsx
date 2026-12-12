/** Joypad e tastiera con le stesse regole in tutto il gioco.
 *  Ogni pressione diventa un evento «pad» con il nome del pulsante: la scena che lo gestisce lo ferma,
 *  altrimenti vale il comportamento comune (croce = sposta la selezione, A = conferma, B = indietro, Start = pausa). */
import { Fragment, createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Game } from '../../schemas';

export const PAD_BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'select', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right'] as const;
export type PadButton = (typeof PAD_BUTTONS)[number];
type PadEvent = CustomEvent<{ button: PadButton; down: boolean }>;
const STICK = 0.55;

const pads = () => (typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].filter((p): p is Gamepad => !!p && p.connected) : []);
export const padConnected = () => pads().length > 0;
/** Stato istantaneo: serve ai giochi che leggono i pulsanti tenuti premuti.
 *  `player` 0 è il primo joypad collegato (chi gioca), 1 il secondo (lo sfidante in sala). */
export function padHeld(player = 0): Record<PadButton, boolean> {
  const out = Object.fromEntries(PAD_BUTTONS.map((b) => [b, false])) as Record<PadButton, boolean>;
  const pad = pads()[player]; if (!pad) return out;
  PAD_BUTTONS.forEach((b, i) => { if ((pad.buttons[i]?.value ?? 0) > 0.5) out[b] = true; });
  const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0;
  if (x < -STICK) out.left = true; if (x > STICK) out.right = true; if (y < -STICK) out.up = true; if (y > STICK) out.down = true;
  return out;
}

const key = (k: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
const ARROWS: Partial<Record<PadButton, string>> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };

/** Sposta la selezione al pulsante più vicino nella direzione chiesta. */
export function moveFocus(dir: 'up' | 'down' | 'left' | 'right'): boolean {
  const root = document.querySelector('.fitbox [data-pad="focus"]'); if (!root) return false;
  const all = [...root.querySelectorAll<HTMLElement>('button:not(:disabled), [data-pad-item]')].filter((e) => e.offsetParent !== null);
  if (!all.length) return false;
  const cur = document.activeElement instanceof HTMLElement && all.includes(document.activeElement) ? document.activeElement : undefined;
  if (!cur) { (root.querySelector<HTMLElement>('[data-pad-first]:not(:disabled)') ?? all[0]).focus(); return true; }
  const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2;
  let best: HTMLElement | undefined, score = Infinity;
  for (const e of all) {
    if (e === cur) continue;
    const r = e.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
    const along = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy, across = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
    if (along < 4) continue;
    const s = along + across * 2.5; if (s < score) { score = s; best = e; }
  }
  best?.focus(); return true;
}

function fallback(b: PadButton) {
  document.body.classList.add('pad');
  if (document.querySelector('.stage.drive')) { // alla guida levetta, grilletti, A e B li legge l'auto
    if (b === 'start') key('p'); else if (b === 'select') key('o'); else if (b === 'y') key('e'); else if (b === 'lb' || b === 'l3') key('c');
    return;
  }
  if (b === 'start') return key('p');
  if (b === 'select') return key('o');
  if (b === 'up' || b === 'down' || b === 'left' || b === 'right') { if (!moveFocus(b)) key(ARROWS[b]!); return; }
  if (b === 'a') { const f = document.activeElement; if (f instanceof HTMLButtonElement && f.closest('.fitbox [data-pad="focus"]')) f.click(); else key('Enter'); return; }
  if (b === 'b') return key('Escape');
}

let users = 0, frame = 0;
/** Avvia la lettura del joypad (una sola, anche con più Player aperti). */
export function startPad(): () => void {
  if (users++ === 0) {
    const was: Partial<Record<PadButton, boolean>>[] = [{}, {}];
    const tick = () => {
      frame = requestAnimationFrame(tick);
      if (!padConnected()) return;
      for (const player of [0, 1]) { // il secondo joypad parla solo alle sfide dal vivo: non muove i menu
        const now = padHeld(player);
        for (const b of PAD_BUTTONS) {
          if (now[b] === !!was[player][b]) continue;
          const e = new CustomEvent(player ? 'pad2' : 'pad', { detail: { button: b, down: now[b] }, cancelable: true });
          if (window.dispatchEvent(e) && now[b] && !player) fallback(b);
        }
        was[player] = now;
      }
    };
    frame = requestAnimationFrame(tick);
    window.addEventListener('keydown', arrows);
  }
  return () => { if (--users === 0) { cancelAnimationFrame(frame); window.removeEventListener('keydown', arrows); } };
}
/** Anche da tastiera le frecce spostano la selezione, nelle scene che lo prevedono. */
function arrows(e: KeyboardEvent) {
  if (!e.isTrusted || !e.key.startsWith('Arrow')) return;
  const t = e.target as HTMLElement | null; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
  if (moveFocus(e.key.slice(5).toLowerCase() as 'up')) { e.preventDefault(); document.body.classList.add('pad'); }
}

/** Ascolta i pulsanti. Se il gestore restituisce `true` il comportamento comune non scatta. */
export function usePad(handler: (button: PadButton, down: boolean) => boolean | void, player = 0) {
  const ref = useRef(handler); ref.current = handler;
  useEffect(() => {
    const name = player ? 'pad2' : 'pad';
    const on = (e: Event) => { const d = (e as PadEvent).detail; if (ref.current(d.button, d.down)) e.preventDefault(); };
    window.addEventListener(name, on); return () => window.removeEventListener(name, on);
  }, [player]);
}
export function usePadConnected(player = 0) {
  const [on, setOn] = useState(() => pads().length > player);
  useEffect(() => {
    const check = () => setOn(pads().length > player); const iv = setInterval(check, 1000);
    window.addEventListener('gamepadconnected', check); window.addEventListener('gamepaddisconnected', check);
    return () => { clearInterval(iv); window.removeEventListener('gamepadconnected', check); window.removeEventListener('gamepaddisconnected', check); };
  }, []);
  return on;
}

/** Simboli dei pulsanti e nomi dei tasti stanno nei contenuti (game.ui.pad): FitBox li passa a tutto ciò che contiene.
 *  Fuori da un FitBox valgono i testi di partenza dello schema. */
export type PadText = Game['ui']['pad'];
const PadTextContext = createContext<PadText | undefined>(undefined);
export const PadTextProvider = PadTextContext.Provider;
let schemaText: PadText | undefined;
const usePadText = () => useContext(PadTextContext) ?? (schemaText ??= Game.shape.ui.parse(undefined).pad);

/** Riempie i segnaposto di una scritta dei contenuti: «Missione {n} di {totale}». */
export const fill = (text: string, values: Record<string, string | number | undefined>) => text.replace(/\{(\w+)\}/g, (all, k: string) => (k in values ? String(values[k] ?? '') : all));
/** Come `fill`, quando un valore è un elemento (un numero in grassetto) e non un testo. */
export const fillNodes = (text: string, values: Record<string, ReactNode>): ReactNode[] => text.split(/(\{\w+\})/).map((part, i) => { const k = /^\{(\w+)\}$/.exec(part)?.[1]; return k !== undefined && k in values ? <Fragment key={i}>{values[k]}</Fragment> : part; });

/** Il simbolo del comando: pulsante del joypad se ce n'è uno collegato, altrimenti il tasto. */
export function Glyph({ pad, kbd, force, player = 0 }: { pad: PadButton; kbd?: ReactNode; force?: boolean; player?: number }) {
  const on = usePadConnected(player), { glyphs } = usePadText();
  return on || force || kbd === undefined ? <i className={`glyph pad-${pad}`}>{glyphs[pad]}</i> : <kbd className="glyph">{kbd}</kbd>;
}
/** Riga di comandi in fondo alla scena: «A Compra · B Esci». */
export function Prompts({ items, style }: { items: { pad: PadButton; kbd?: ReactNode; label: string }[]; style?: CSSProperties }) {
  return <div className="prompts" style={style}>{items.filter((i) => i.label).map((i) => <span key={i.pad + i.label}><Glyph pad={i.pad} kbd={i.kbd} />{i.label}</span>)}</div>;
}
