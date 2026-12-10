/** Joypad (schema standard del browser): levetta o croce per sterzare, grilletti o A/B per gas e freno, X per il freno a mano. */
export type Pad = { steer: number; gas: number; brake: number; handbrake: boolean; connected: boolean };
const DEAD = 0.18;

export function readPad(): Pad {
  const pad = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].find((p) => p && p.connected) : null;
  if (!pad) return { steer: 0, gas: 0, brake: 0, handbrake: false, connected: false };
  const b = (i: number) => pad.buttons[i]?.value ?? 0;
  const x = pad.axes[0] ?? 0, stick = Math.abs(x) < DEAD ? 0 : (x - Math.sign(x) * DEAD) / (1 - DEAD);
  return {
    steer: Math.max(-1, Math.min(1, stick + b(15) - b(14))),
    gas: Math.max(b(7), b(0), b(12)), // grilletto destro, A, croce su
    brake: Math.max(b(6), b(1), b(13)), // grilletto sinistro, B, croce giù
    handbrake: b(2) > 0.5 || b(5) > 0.5, // X o dorsale destro
    connected: true,
  };
}

