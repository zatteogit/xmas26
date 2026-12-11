/** Joypad (schema standard del browser): levetta o croce per sterzare, grilletti o A/B per gas e freno, X per il freno a mano. */
export type Pad = { steer: number; walkY: number; gas: number; brake: number; handbrake: boolean; connected: boolean };
const DEAD = 0.18;
const axis = (value: number) => Math.abs(value) < DEAD ? 0 : (value - Math.sign(value) * DEAD) / (1 - DEAD);

export function readPad(): Pad {
  const pad = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].find((p) => p && p.connected) : null;
  if (!pad) return { steer: 0, walkY: 0, gas: 0, brake: 0, handbrake: false, connected: false };
  const b = (i: number) => pad.buttons[i]?.value ?? 0;
  return {
    steer: Math.max(-1, Math.min(1, axis(pad.axes[0] ?? 0) + b(15) - b(14))),
    walkY: Math.max(-1, Math.min(1, axis(pad.axes[1] ?? 0) + b(13) - b(12))),
    gas: Math.max(b(7), b(0), b(12)), // grilletto destro, A, croce su
    brake: Math.max(b(6), b(1), b(13)), // grilletto sinistro, B, croce giù
    handbrake: b(2) > 0.5 || b(5) > 0.5, // X o dorsale destro
    connected: true,
  };
}

