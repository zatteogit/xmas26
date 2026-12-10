/** Joypad e tastiera con le stesse regole in tutto il gioco.
 *  Ogni pressione diventa un evento «pad» con il nome del pulsante: la scena che lo gestisce lo ferma,
 *  altrimenti vale il comportamento comune (croce = sposta la selezione, A = conferma, B = indietro, Start = pausa). */
import { useEffect, useRef, useState, type ReactNode } from 'react';

export const PAD_BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'select', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right'] as const;
export type PadButton = (typeof PAD_BUTTONS)[number];
type PadEvent = CustomEvent<{ button: PadButton; down: boolean }>;
const STICK = 0.55;

const pads = () => (typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].filter((p): p is Gamepad => !!p && p.connected) : []);
export const padConnected = () => pads().length > 0;
/** Stato istantaneo: serve ai giochi che leggono i pulsanti tenuti premuti. */
export function padHeld(): Record<PadButton, boolean> {
  const out = Object.fromEntries(PAD_BUTTONS.map((b) => [b, false])) as Record<PadButton, boolean>;
  for (const pad of pads()) {
    PAD_BUTTONS.forEach((b, i) => { if ((pad.buttons[i]?.value ?? 0) > 0.5) out[b] = true; });
    const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0;
    if (x < -STICK) out.left = true; if (x > STICK) out.right = true; if (y < -STICK) out.up = true; if (y > STICK) out.down = true;
  }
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
    let was: Partial<Record<PadButton, boolean>> = {};
    const tick = () => {
      frame = requestAnimationFrame(tick);
      if (!padConnected()) return;
      const now = padHeld();
      for (const b of PAD_BUTTONS) {
        if (now[b] === !!was[b]) continue;
        const e = new CustomEvent('pad', { detail: { button: b, down: now[b] }, cancelable: true });
        if (window.dispatchEvent(e) && now[b]) fallback(b);
      }
      was = now;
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
export function usePad(handler: (button: PadButton, down: boolean) => boolean | void) {
  const ref = useRef(handler); ref.current = handler;
  useEffect(() => {
    const on = (e: Event) => { const d = (e as PadEvent).detail; if (ref.current(d.button, d.down)) e.preventDefault(); };
    window.addEventListener('pad', on); return () => window.removeEventListener('pad', on);
  }, []);
}
export function usePadConnected() {
  const [on, setOn] = useState(padConnected);
  useEffect(() => {
    const check = () => setOn(padConnected()); const iv = setInterval(check, 1000);
    window.addEventListener('gamepadconnected', check); window.addEventListener('gamepaddisconnected', check);
    return () => { clearInterval(iv); window.removeEventListener('gamepadconnected', check); window.removeEventListener('gamepaddisconnected', check); };
  }, []);
  return on;
}

const GLYPH: Record<PadButton, string> = { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', select: '⧉', start: '☰', l3: 'L3', r3: 'R3', up: '▲', down: '▼', left: '◀', right: '▶' };
/** Il simbolo del comando: pulsante del joypad se ce n'è uno collegato, altrimenti il tasto. */
export function Glyph({ pad, kbd, force }: { pad: PadButton; kbd?: ReactNode; force?: boolean }) {
  const on = usePadConnected();
  return on || force || kbd === undefined ? <i className={`glyph pad-${pad}`}>{GLYPH[pad]}</i> : <kbd className="glyph">{kbd}</kbd>;
}
/** Riga di comandi in fondo alla scena: «A Compra · B Esci». */
export function Prompts({ items }: { items: { pad: PadButton; kbd?: ReactNode; label: string }[] }) {
  return <div className="prompts">{items.filter((i) => i.label).map((i) => <span key={i.pad + i.label}><Glyph pad={i.pad} kbd={i.kbd} />{i.label}</span>)}</div>;
}
