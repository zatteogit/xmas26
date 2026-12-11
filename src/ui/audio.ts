/**
 * Audio del gioco in Web Audio, con sintesi e campioni locali per la guida.
 * Le musiche sono contenuti (content/music): qui c'è solo lo strumento che le suona.
 * Se una musica ha un file audio, suona quello al posto della base sintetizzata.
 */
import type { Music } from '../../schemas';

export const audio = { muted: false };
type Bus = { ctx: AudioContext; master: GainNode; music: GainNode; sfx: GainNode; echo: GainNode; noise: AudioBuffer };
let bus: Bus | undefined;
let levels = { music: 0.5, sfx: 1 };
let ducked = false;

function get(): Bus | undefined {
  if (bus) return bus;
  try {
    const ctx = new AudioContext();
    const limiter = ctx.createDynamicsCompressor(); limiter.threshold.value = -14; limiter.ratio.value = 6; limiter.connect(ctx.destination);
    const master = ctx.createGain(); master.connect(limiter);
    const music = ctx.createGain(); music.connect(master); const sfx = ctx.createGain(); sfx.connect(master);
    // Eco leggera per dare aria alle melodie.
    const echo = ctx.createGain(); const delay = ctx.createDelay(1); delay.delayTime.value = 0.31; const fb = ctx.createGain(); fb.gain.value = 0.32; const wet = ctx.createGain(); wet.gain.value = 0.28;
    echo.connect(delay); delay.connect(fb).connect(delay); delay.connect(wet).connect(music);
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Misuratore d'uscita: serve ai test per verificare che l'audio suoni davvero e non saturi.
    const meter = ctx.createAnalyser(); meter.fftSize = 2048; limiter.connect(meter); const buf = new Float32Array(meter.fftSize);
    (window as any).__audioLevel = () => { meter.getFloatTimeDomainData(buf); let peak = 0, sum = 0; for (const v of buf) { peak = Math.max(peak, Math.abs(v)); sum += v * v; } return { state: ctx.state, peak, rms: Math.sqrt(sum / buf.length) }; };
    bus = { ctx, master, music, sfx, echo, noise }; apply();
    // I browser fanno partire l'audio solo dopo un gesto: al primo tasto o clic si sblocca.
    const unlock = () => { void ctx.resume(); };
    window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock);
  } catch { /* audio non disponibile: il gioco prosegue muto */ }
  return bus;
}
function apply() {
  if (!bus) return; const t = bus.ctx.currentTime;
  bus.master.gain.setTargetAtTime(audio.muted ? 0 : 1, t, 0.03);
  bus.music.gain.setTargetAtTime(levels.music * (ducked ? 0.3 : 1), t, 0.15);
  bus.sfx.gain.setTargetAtTime(levels.sfx, t, 0.03);
}
export function setMuted(m: boolean) { audio.muted = m; apply(); }
export function setLevels(music: number, sfx: number) { levels = { music, sfx }; apply(); }
/** In pausa la musica si abbassa: chi presenta deve poter parlare sopra. */
export function duckMusic(on: boolean) { ducked = on; apply(); }

/* ---------- voci di base ---------- */
type Env = { a?: number; d: number; gain: number };
function tone(b: Bus, out: AudioNode, freq: number, t0: number, type: OscillatorType, env: Env, slideTo?: number, cutoff?: number) {
  const osc = b.ctx.createOscillator(), g = b.ctx.createGain(); osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + env.d);
  const a = env.a ?? 0.005; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(env.gain, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + env.d);
  let node: AudioNode = osc;
  if (cutoff) { const f = b.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; osc.connect(f); node = f; }
  node.connect(g).connect(out); osc.start(t0); osc.stop(t0 + a + env.d + 0.05);
  return g;
}
function hiss(b: Bus, out: AudioNode, t0: number, type: BiquadFilterType, freq: number, env: Env, q = 1) {
  const src = b.ctx.createBufferSource(); src.buffer = b.noise; src.loop = true; const f = b.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = b.ctx.createGain(); g.gain.setValueAtTime(env.gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + env.d);
  src.connect(f).connect(g).connect(out); src.start(t0, Math.random()); src.stop(t0 + env.d + 0.05);
}

/* ---------- effetti ---------- */
const SOUNDS = {
  click: (b, t) => tone(b, b.sfx, 520, t, 'triangle', { d: 0.05, gain: 0.08 }),
  pickup: (b, t) => { tone(b, b.sfx, 880, t, 'square', { d: 0.08, gain: 0.05 }); tone(b, b.sfx, 1320, t + 0.06, 'square', { d: 0.14, gain: 0.05 }); },
  ok: (b, t) => [523, 659, 784].forEach((f, i) => tone(b, b.sfx, f, t + i * 0.09, 'triangle', { d: 0.2, gain: 0.1 })),
  ko: (b, t) => { tone(b, b.sfx, 220, t, 'sawtooth', { d: 0.3, gain: 0.07 }, 90, 900); },
  bump: (b, t) => { tone(b, b.sfx, 110, t, 'sine', { d: 0.18, gain: 0.3 }, 45); hiss(b, b.sfx, t, 'lowpass', 900, { d: 0.12, gain: 0.25 }); },
  buy: (b, t) => { tone(b, b.sfx, 1200, t, 'square', { d: 0.05, gain: 0.04 }); tone(b, b.sfx, 1600, t + 0.05, 'triangle', { d: 0.22, gain: 0.08 }); },
  reward: (b, t) => [392, 523, 659, 784, 1047].forEach((f, i) => tone(b, b.sfx, f, t + i * 0.1, 'triangle', { d: 0.3, gain: 0.1 })),
  whoosh: (b, t) => hiss(b, b.sfx, t, 'bandpass', 900, { d: 0.4, gain: 0.12 }, 0.7),
  arrive: (b, t) => { tone(b, b.sfx, 659, t, 'triangle', { d: 0.14, gain: 0.1 }); tone(b, b.sfx, 988, t + 0.12, 'triangle', { d: 0.4, gain: 0.1 }); },
  horn: (b, t) => { for (const f of [392, 494]) { tone(b, b.sfx, f, t, 'square', { a: 0.01, d: 0.16, gain: 0.07 }, undefined, 1600); tone(b, b.sfx, f, t + 0.2, 'square', { a: 0.01, d: 0.34, gain: 0.07 }, undefined, 1600); } },
  driverHorn: (b, t) => {
    for (const f of [299, 397]) {
      tone(b, b.sfx, f, t, 'triangle', { d: .11, gain: .09 }, undefined, 1500);
      tone(b, b.sfx, f, t + .18, 'triangle', { d: .19, gain: .10 }, undefined, 1500);
    }
  },
  siren: (b, t) => {
    tone(b, b.sfx, 630, t, 'triangle', { a: .09, d: .4, gain: .052 }, 980, 1900);
    tone(b, b.sfx, 980, t + .42, 'triangle', { a: .06, d: .6, gain: .045 }, 630, 1900);
  },
  whistle: (b, t) => { tone(b, b.sfx, 2300, t, 'sine', { a: 0.01, d: 0.12, gain: 0.09 }, 2700); tone(b, b.sfx, 2500, t + 0.16, 'sine', { a: 0.01, d: 0.4, gain: 0.09 }, 2100); },
  door: (b, t) => { tone(b, b.sfx, 150, t, 'sine', { d: 0.09, gain: 0.25 }, 70); hiss(b, b.sfx, t, 'lowpass', 1400, { d: 0.06, gain: 0.18 }); },
  punch: (b, t) => { tone(b, b.sfx, 170, t, 'sine', { d: 0.1, gain: 0.3 }, 60); hiss(b, b.sfx, t, 'lowpass', 2200, { d: 0.07, gain: 0.28 }); },
  swish: (b, t) => hiss(b, b.sfx, t, 'bandpass', 1800, { d: 0.16, gain: 0.1 }, 0.9),
  bell: (b, t) => [0, 0.22, 0.44].forEach((d) => { tone(b, b.sfx, 1244, t + d, 'triangle', { d: 0.5, gain: 0.1 }); tone(b, b.sfx, 1866, t + d, 'sine', { d: 0.4, gain: 0.05 }); }),
  tick: (b, t) => tone(b, b.sfx, 1400, t, 'square', { d: 0.03, gain: 0.04 }),
  pedal: (b, t) => hiss(b, b.sfx, t, 'bandpass', 600, { d: 0.07, gain: 0.07 }, 1.2),
  petals: (b, t) => [1568, 1319, 1175, 988, 880, 784].forEach((f, i) => tone(b, b.sfx, f, t + i * 0.13, 'sine', { d: 0.6, gain: 0.05 })),
} satisfies Record<string, (b: Bus, t: number) => void>;
export type SoundName = keyof typeof SOUNDS;

export function sfx(name: SoundName) {
  const b = get(); if (!b || audio.muted) return;
  try { SOUNDS[name](b, b.ctx.currentTime); } catch { /* muto */ }
}
/** «Voce» di chi parla: una nota breve per sillaba, più acuta o più grave secondo il personaggio. */
export function voice(pitch: number) {
  const b = get(); if (!b || audio.muted) return;
  tone(b, b.sfx, pitch * (0.94 + Math.random() * 0.12), b.ctx.currentTime, 'square', { d: 0.045, gain: 0.035 }, undefined, 1800);
}
/** Altezza della voce di un personaggio: quella scritta nei contenuti, altrimenti una stabile ricavata dall'ID. */
export const voicePitch = (id: string, declared?: number) => declared ?? 150 + ([...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 9) * 22;

/* ---------- audio della guida EUR ---------- */
const driveSamples = ['engine', 'skid', 'horn', 'impact'] as const;
type DriveSample = typeof driveSamples[number];
const driveBuffers = new Map<string, Promise<AudioBuffer | undefined>>();
const decodedDriveBuffers = new Map<DriveSample, AudioBuffer>();
/** Campioni e volumi scelti nei contenuti della città; ciò che manca resta com'era. */
export type DriveSounds = { urls?: Partial<Record<DriveSample, string>>; engine?: number; engineRev?: number; skid?: number };

function loadDriveSample(b: Bus, name: DriveSample, url = `${import.meta.env.BASE_URL}eur/${name}.wav`) {
  const cached = driveBuffers.get(url);
  if (cached) return cached.then((buffer) => { if (buffer) decodedDriveBuffers.set(name, buffer); return buffer; });
  const loading = fetch(url).then(async (response) => {
    if (!response.ok) return;
    const buffer = await b.ctx.decodeAudioData(await response.arrayBuffer());
    decodedDriveBuffers.set(name, buffer);
    return buffer;
  }).catch(() => undefined);
  driveBuffers.set(url, loading);
  return loading;
}

export function driveSound(name: 'horn' | 'bump' | 'door' | 'whistle' | 'siren' | 'driverHorn', volume?: number) {
  if (audio.muted) return;
  if (name === 'door' || name === 'whistle' || name === 'siren' || name === 'driverHorn') return sfx(name);
  const buffer = decodedDriveBuffers.get(name === 'bump' ? 'impact' : 'horn');
  const b = get();
  if (!b || !buffer) return sfx(name);
  const src = b.ctx.createBufferSource(), gain = b.ctx.createGain();
  src.buffer = buffer;
  gain.gain.value = volume ?? (name === 'bump' ? .34 : .26);
  src.connect(gain).connect(b.sfx);
  src.onended = () => { src.disconnect(); gain.disconnect(); };
  src.start();
}


export function engine(sampled: boolean | DriveSounds = false) {
  const mix = { engine: .08, engineRev: .12, skid: .16, ...(typeof sampled === 'object' ? sampled : {}) };
  const b = get(); if (!b) return { set: () => {}, stop: () => {} };
  const t = b.ctx.currentTime; const out = b.ctx.createGain(); out.gain.value = 0; out.connect(b.sfx);
  const lp = b.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; lp.connect(out);
  const o1 = b.ctx.createOscillator(); o1.type = 'sawtooth'; const o2 = b.ctx.createOscillator(); o2.type = 'square'; const g2 = b.ctx.createGain(); g2.gain.value = 0.5;
  o1.connect(lp); o2.connect(g2).connect(lp); o1.start(t); o2.start(t);
  const skidSrc = b.ctx.createBufferSource(); skidSrc.buffer = b.noise; skidSrc.loop = true; const sf = b.ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 1500; sf.Q.value = 2.5;
  const sg = b.ctx.createGain(); sg.gain.value = 0; skidSrc.connect(sf).connect(sg).connect(b.sfx); skidSrc.start(t);
  let stopped = false;
  const layers: Partial<Record<'engine' | 'skid', { src: AudioBufferSourceNode; gain: GainNode }>> = {};
  if (sampled) {
    for (const name of driveSamples) {
      void loadDriveSample(b, name, mix.urls?.[name]).then((buffer) => {
        if (stopped || !buffer || (name !== 'engine' && name !== 'skid')) return;
        const src = b.ctx.createBufferSource(), gain = b.ctx.createGain();
        gain.gain.value = 0;
        src.buffer = buffer;
        src.loop = true;
        src.connect(gain).connect(b.sfx);
        src.start();
        layers[name] = { src, gain };
      });
    }
  }
  return {
    /** Il regime sale in ogni marcia e scende al cambio. */
    set(kmh: number, slip: number, on: boolean) {
      const now = b.ctx.currentTime, gear = kmh / 34, rev = gear % 1, f = 46 + Math.floor(gear) * 9 + rev * 52;
      const motor = layers.engine, tyres = layers.skid;
      const skid = Math.min(1, Math.max(0, (slip - .4) / .55));
      o1.frequency.setTargetAtTime(f, now, .06); o2.frequency.setTargetAtTime(f / 2, now, .06);
      lp.frequency.setTargetAtTime(380 + kmh * 9, now, .1);
      const volume = .035 + Math.min(.045, kmh / 2600);
      out.gain.setTargetAtTime(on ? volume * (motor ? .38 : 1) : 0, now, .12);
      sg.gain.setTargetAtTime(on ? skid * (tyres ? .012 : .05) : 0, now, .05);
      motor?.src.playbackRate.setTargetAtTime(.57 + Math.min(.3, Math.floor(gear) * .075) + rev * .45, now, .12);
      motor?.gain.gain.setTargetAtTime(on ? mix.engine + Math.min(mix.engineRev, kmh / 680) : 0, now, .12);
      tyres?.gain.gain.setTargetAtTime(on ? skid * mix.skid : 0, now, .07);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      const now = b.ctx.currentTime;
      for (const gain of [out, sg]) gain.gain.setTargetAtTime(0, now, .06);
      for (const src of [o1, o2, skidSrc]) src.stop(now + .35);
      skidSrc.onended = () => { out.disconnect(); sg.disconnect(); };
      for (const { gain, src } of Object.values(layers)) {
        gain.gain.setTargetAtTime(0, now, .06);
        src.onended = () => { src.disconnect(); gain.disconnect(); };
        src.stop(now + .35);
      }
    },
  };
}

/* ---------- musica: sequencer a passi ---------- */
const STEPS = 16;
const clean = (s: string) => s.replace(/[\s|]/g, '');
const degree = (ch: string) => { const n = parseInt(ch, 36); return Number.isNaN(n) ? undefined : n; };
const hz = (m: Music, deg: number, octave: number) => { const n = m.scale.length; return 440 * 2 ** ((m.root + m.scale[((deg % n) + n) % n] + 12 * Math.floor(deg / n) + 12 * octave - 69) / 12); };
/** Durata in passi di una nota: si allunga sui «-» che la seguono. */
const held = (p: string, i: number) => { let n = 1; while (n < p.length && p[(i + n) % p.length] === '-') n++; return n; };

type Playing = { id: string; source?: string; stop: () => void };
let playing: Playing | undefined;

function playFile(m: Music, url: string): Playing {
  const el = new Audio(url);
  el.loop = true;
  el.volume = 0;
  let fadingOut = false;
  const attempt = () => { if (!fadingOut && el.paused) void el.play().catch(() => {}); };
  attempt();
  window.addEventListener('keydown', attempt);
  window.addEventListener('pointerdown', attempt);
  const mix = setInterval(() => {
    el.muted = audio.muted;
    const target = fadingOut ? 0 : m.volume * levels.music * (ducked ? .3 : 1);
    el.volume += (target - el.volume) * .28;
    if (fadingOut && el.volume < .005) {
      clearInterval(mix);
      el.pause();
      el.removeAttribute('src');
      el.load();
    }
  }, 50);
  return {
    id: m.id,
    source: url,
    stop() {
      fadingOut = true;
      window.removeEventListener('keydown', attempt);
      window.removeEventListener('pointerdown', attempt);
    },
  };
}

function playSynth(b: Bus, m: Music): Playing {
  const out = b.ctx.createGain(); out.gain.setValueAtTime(0.0001, b.ctx.currentTime); out.gain.exponentialRampToValueAtTime(m.volume, b.ctx.currentTime + 0.6); out.connect(b.music);
  const send = b.ctx.createGain(); send.gain.value = m.volume; send.connect(b.echo);
  const kick = clean(m.kick), snare = clean(m.snare), hat = clean(m.hat), bass = clean(m.bass), lead = clean(m.lead), rhythm = clean(m.chordRhythm) || 'x';
  const stepDur = 60 / m.bpm / 4; let step = 0, next = b.ctx.currentTime + 0.08;
  const at = (p: string) => (p.length ? p[step % p.length] : '.');
  const schedule = () => {
    while (next < b.ctx.currentTime + 0.2) {
      const t = next + (step % 2 ? m.swing * stepDur : 0);
      const k = at(kick); if (k !== '.') tone(b, out, 150, t, 'sine', { d: 0.22, gain: k === 'x' ? 0.7 : 0.35 }, 42);
      const s = at(snare); if (s !== '.') { hiss(b, out, t, 'bandpass', 1900, { d: 0.13, gain: s === 'x' ? 0.3 : 0.1 }, 0.8); if (s === 'x') tone(b, out, 190, t, 'triangle', { d: 0.08, gain: 0.12 }); }
      const h = at(hat); if (h !== '.') hiss(b, out, t, 'highpass', 7500, { d: h === 'x' ? 0.04 : 0.025, gain: h === 'x' ? 0.1 : 0.05 });
      const bd = degree(at(bass)); if (bass.length && bd !== undefined && at(bass) !== '-') { const d = held(bass, step % bass.length) * stepDur * 0.95; const f = hz(m, bd, 0); tone(b, out, f, t, 'sawtooth', { a: 0.01, d, gain: 0.2 }, undefined, 420); tone(b, out, f, t, 'sine', { a: 0.01, d, gain: 0.25 }); }
      const ld = degree(at(lead)); if (lead.length && ld !== undefined && at(lead) !== '-') { const d = Math.max(0.18, held(lead, step % lead.length) * stepDur); const g = tone(b, out, hz(m, ld, 2), t, m.leadWave, { a: 0.01, d: d * 1.6, gain: 0.11 }, undefined, 3200); g.connect(send); }
      const r = at(rhythm);
      if (m.chords.length && r !== '.' && r !== '-') {
        const chord = m.chords[Math.floor(step / STEPS) % m.chords.length].trim().split(/[\s,]+/).map(Number).filter((n) => !Number.isNaN(n));
        const len = held(rhythm, step % rhythm.length) * stepDur; const pad = len > stepDur * 6;
        for (const dg of chord) { const f = hz(m, dg, 1); tone(b, out, f, t, 'triangle', { a: pad ? 0.25 : 0.012, d: pad ? len : Math.max(0.16, len * 0.9), gain: pad ? 0.055 : 0.075 }, undefined, 2400); tone(b, out, f * 1.004, t, 'sine', { a: pad ? 0.3 : 0.012, d: pad ? len : Math.max(0.16, len * 0.9), gain: 0.05 }); }
      }
      step++; next += stepDur;
    }
  };
  schedule(); const iv = setInterval(schedule, 60);
  return { id: m.id, stop: () => { clearInterval(iv); const t = b.ctx.currentTime; out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0, t, 0.25); send.gain.setTargetAtTime(0, t, 0.1); setTimeout(() => out.disconnect(), 2500); } };
}

/** Cambia musica con una dissolvenza. La stessa musica su scene consecutive non riparte. */
export function setMusic(m: Music | undefined, fileUrl?: string) {
  if (playing?.id === m?.id && playing?.source === fileUrl) return;
  playing?.stop(); playing = undefined;
  const b = get(); if (!b || !m) return;
  try { playing = m.asset && fileUrl ? playFile(m, fileUrl) : playSynth(b, m); } catch { /* muto */ }
}
