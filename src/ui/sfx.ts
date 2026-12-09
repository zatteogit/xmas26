/** Effetti sonori sintetizzati (WebAudio): nessun file, nessuna licenza, funzionano offline. */
export const audio = { muted: false };
let ctx: AudioContext | undefined;

function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.12, delay = 0, slideTo?: number) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay; const osc = ctx.createOscillator(); const g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination); osc.start(t0); osc.stop(t0 + dur + 0.02);
}

const SOUNDS = {
  click: () => tone(520, 0.05, 'triangle', 0.08),
  pickup: () => { tone(880, 0.08, 'square', 0.06); tone(1320, 0.12, 'square', 0.06, 0.06); },
  ok: () => [523, 659, 784].forEach((f, i) => tone(f, 0.16, 'triangle', 0.1, i * 0.09)),
  ko: () => tone(220, 0.35, 'sawtooth', 0.08, 0, 90),
  buy: () => { tone(1200, 0.05, 'square', 0.05); tone(1600, 0.18, 'triangle', 0.08, 0.05); },
  reward: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.1, i * 0.1)),
  whoosh: () => tone(200, 0.35, 'sine', 0.06, 0, 900),
  arrive: () => { tone(659, 0.12, 'triangle', 0.1); tone(988, 0.3, 'triangle', 0.1, 0.12); },
} as const;

export function sfx(name: keyof typeof SOUNDS) {
  if (audio.muted) return;
  try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume(); SOUNDS[name](); } catch { /* audio non disponibile: il gioco prosegue muto */ }
}
