/** Gran premio visto dall'alto. L'auto segue la pista da sola: chi gioca dosa gas e freno, cambia corsia per sorpassare
 *  e sfrutta la scia. Lungo il giro ci sono le prove (chicane a frecce, pit stop a quattro tasti, domanda al volo).
 *  Conta solo il primo posto. Si arriva sempre: allo scadere del tempo vale la posizione. */
import { useMemo, useRef, type CSSProperties } from 'react';
import type { Trial } from '../../../schemas';
import { assetUrl } from '../../render/theme';
import { Glyph, Prompts, fill, padHeld, usePad, type PadButton } from '../../ui/pad';
import { sfx } from '../../ui/sfx';
import { useFrame } from '../useClock';
import { useKey } from '../useKey';
import type { StageProps } from './types';

type Cfg = Trial['race'];
type Pt = { x: number; y: number };
export type RaceCar = { id: string; name: string; color: string; d: number; lane: number; shownLane: number; speed: number; pace: number; human: boolean; slip: number; boost: number; stall: number; blocked: number; pitted: number; finished?: number };
type Challenge = Cfg['challenges'][number];
const PIT: PadButton[] = ['x', 'y', 'b', 'a'];
const LANE = 30, CAR = 64, PIT_AI_MS = 2600, ARROW_MS = 750, ASK_MS = 5200;

/** Pista chiusa e morbida attraverso i punti dati (Catmull-Rom), con lunghezze e limiti di velocità in curva. */
export function buildTrack(points: Pt[], topSpeed: number) {
  const n = points.length, pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n], p1 = points[i], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    for (let k = 0; k < 24; k++) { const t = k / 24, t2 = t * t, t3 = t2 * t;
      pts.push({ x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3), y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3) }); }
  }
  const m = pts.length, len: number[] = [0];
  for (let i = 0; i < m; i++) len.push(len[i] + Math.hypot(pts[(i + 1) % m].x - pts[i].x, pts[(i + 1) % m].y - pts[i].y));
  const length = len[m], ang = pts.map((p, i) => Math.atan2(pts[(i + 1) % m].y - p.y, pts[(i + 1) % m].x - p.x));
  // Quanto gira la pista in un tratto: più gira, più bisogna alzare il piede.
  const limit = pts.map((_, i) => { let turn = 0; for (let k = -3; k < 3; k++) { let d = ang[(i + k + 1 + m) % m] - ang[(i + k + m) % m]; d = Math.atan2(Math.sin(d), Math.cos(d)); turn += Math.abs(d); } const per = turn / Math.max(1, len[Math.min(m, i + 3)] - len[Math.max(0, i - 3)]); return topSpeed * Math.max(0.42, Math.min(1.25, 1.25 - per * 150)); });
  const index = (d: number) => { const x = ((d % length) + length) % length; let lo = 0, hi = m; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (len[mid] <= x) lo = mid; else hi = mid; } return { i: lo, f: (x - len[lo]) / Math.max(1e-6, len[lo + 1] - len[lo]) }; };
  return {
    length, pts,
    path: `M${pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}Z`,
    limit: (d: number) => limit[index(d).i],
    /** Il limite più basso da qui a `dist` più avanti: serve per frenare in tempo. */
    limitAhead(d: number, dist: number) { let lo = Infinity; for (let x = 0; x <= dist; x += 30) lo = Math.min(lo, limit[index(d + x).i]); return lo; },
    at(d: number, lane = 0) { const { i, f } = index(d), a = pts[i], b = pts[(i + 1) % m], an = ang[i]; return { x: a.x + (b.x - a.x) * f - Math.sin(an) * lane * LANE, y: a.y + (b.y - a.y) * f + Math.cos(an) * lane * LANE, a: an }; },
  };
}

/** Regole della gara, senza disegno. `tune` sono i ricambi montati; con `live` il primo avversario lo guida una persona. */
export function raceSim(cfg: Cfg, seed = 1, tune: { topSpeed: number; acceleration: number } = { topSpeed: 0, acceleration: 0 }, live = false, guaranteed = false) {
  const top = cfg.topSpeed * (1 + tune.topSpeed / 300), accel = top * 0.85 * (1 + tune.acceleration / 200);
  const track = buildTrack(cfg.track, top), total = track.length * cfg.laps;
  let r = seed * 9301 + 49297; const rand = () => { r = (r * 233280 + 49297) % 2147483647; return (r % 1000) / 1000; };
  const lightsOut = 2400 + rand() * 900;
  const car = (id: string, name: string, color: string, pace: number, i: number, human: boolean): RaceCar => ({ id, name, color, d: -(i + 1) * 70, lane: i % 2 ? 1 : -1, shownLane: i % 2 ? 1 : -1, speed: 0, pace, human, slip: 0, boost: 0, stall: 0, blocked: 0, pitted: -1 });
  const me = car('me', '', '', 1, cfg.rivals.length, true);
  const rivals = cfg.rivals.map((v, i) => car(v.id, v.name, v.color, v.pace, i, live && i === 0));
  const cars = [...rivals, me];
  const react = rivals.map(() => 220 + rand() * 260);
  const todo = [...cfg.challenges].filter((c) => c.lap <= cfg.laps).sort((a, b) => a.lap - b.lap || a.at - b.at);
  const posOf = (c: Challenge) => (c.lap - 1 + c.at) * track.length;
  const s = { t: 0, phase: 'lights' as 'lights' | 'race' | 'over', lightsOut, jumped: false, rocket: false, won: false, place: cars.length, lap: 1, wide: 0, passed: 0, overtake: 0 as -1 | 0 | 1, overtakeAt: -9999,
    ch: undefined as undefined | { def: Challenge; t0: number; step: number; seq: string[]; miss: number; flash: number; picked?: string; done?: 'ok' | 'ko'; until?: number }, next: 0 };
  const place = (c: RaceCar) => 1 + cars.filter((o) => o !== c && (o.finished !== undefined ? c.finished === undefined || o.finished < c.finished : c.finished === undefined && o.d > c.d)).length;
  const ahead = (c: RaceCar) => cars.filter((o) => o !== c && o.lane === c.lane && o.finished === undefined && o.stall <= 0 && o.d > c.d).sort((a, b) => a.d - b.d)[0];
  const swap = (c: RaceCar) => { c.lane = -c.lane; if (c.slip > 0.25) { c.boost = Math.max(c.boost, c.slip * 1600); if (c === me) sfx('whoosh'); } c.slip = 0; c.blocked = 0; };
  const endCh = (ok: boolean) => { const c = s.ch!; c.done = ok ? 'ok' : 'ko'; c.until = s.t + 650; if (ok) me.boost = Math.max(me.boost, c.def.kind === 'domanda' ? 1600 : 1000); else me.stall = Math.max(me.stall, c.def.kind === 'domanda' ? 500 : 0); sfx(ok ? 'ok' : 'ko'); };

  const drive = (c: RaceCar, sec: number, gas: boolean, brake: boolean, cruise?: number) => {
    const lim = track.limit(c.d), max = (c.boost > 0 ? top * 1.2 : top) * (c.human ? 1 : c.pace);
    if (c.stall > 0) { c.stall -= sec * 1000; c.speed = Math.max(0, c.speed - top * 3 * sec); }
    else if (cruise !== undefined) c.speed += (Math.min(cruise, lim) - c.speed) * Math.min(1, 4 * sec);
    else if (brake) c.speed = Math.max(0, c.speed - top * 1.7 * sec);
    else if (gas) c.speed = Math.min(max, c.speed + accel * (c.boost > 0 ? 1.6 : 1) * sec);
    else c.speed = Math.max(0, c.speed - top * 0.3 * sec);
    c.boost = Math.max(0, c.boost - sec * 1000);
    // In curva troppo forte si va lunghi: si perde velocità, non la gara.
    if (c.human && c.speed > lim * 1.2 && c.stall <= 0) { c.speed = lim * 0.62; if (c === me) { s.wide = s.t; sfx('bump'); } }
    // Chi è davanti nella stessa corsia fa da tappo, ma tira la scia.
    const f = ahead(c), gap = f ? f.d - c.d : Infinity;
    if (gap < CAR + 6 && c.speed > f.speed) { c.speed = f.speed; c.blocked += sec * 1000; } else c.blocked = Math.max(0, c.blocked - sec * 500);
    c.slip = gap < 190 ? Math.min(1, c.slip + sec / 1.3) : Math.max(0, c.slip - sec / 2.5);
    c.d += c.speed * sec; c.shownLane += (c.lane - c.shownLane) * Math.min(1, 9 * sec);
    if (c.finished === undefined && c.d >= total) c.finished = s.t;
  };

  return {
    s, me, cars, track, total, top, lightsOut,
    /** Pressione di un tasto di chi gioca: corsia, oppure la prova in corso. */
    press(b: PadButton) {
      if (s.phase !== 'race') return;
      const c = s.ch;
      if (c && !c.done) {
        if (c.def.kind === 'chicane' && (b === 'left' || b === 'right')) { if (c.seq[c.step] === b) { c.step++; c.t0 = s.t; sfx('click'); if (c.step >= c.seq.length) endCh(c.miss === 0); } else { c.miss++; c.flash = s.t; me.speed *= 0.8; sfx('ko'); } return; }
        if (c.def.kind === 'pit' && PIT.includes(b)) { if (c.seq[c.step] === b) { c.step++; sfx('click'); if (c.step >= c.seq.length) { me.stall = 0; endCh(true); } } else { c.flash = s.t; me.stall += 300; sfx('ko'); } return; }
        if (c.def.kind === 'domanda') { const k = PIT.indexOf(b), q = c.def.question; if (q && k >= 0 && k < q.options.length) { c.picked = q.options[k].id; endCh(q.options[k].correct); } return; }
      }
      if (b === 'left' || b === 'right') { const to = b === 'left' ? -1 : 1; if (me.lane !== to) swap(me); }
    },
    /** Lo sfidante in sala cambia corsia. */
    press2(b: PadButton) { const c = rivals[0]; if (s.phase !== 'race' || !c?.human) return; if (b === 'left' || b === 'right') { const to = b === 'left' ? -1 : 1; if (c.lane !== to) swap(c); } },
    /** Chi gioca prova a partire: prima dello spegnimento è falsa partenza. */
    launch() { if (s.phase === 'lights' && !s.jumped && s.t > 600 && s.t < lightsOut) { s.jumped = true; sfx('ko'); } },
    step(dt: number, gas: boolean, brake: boolean, p2: { gas: boolean; brake: boolean } = { gas: false, brake: false }) {
      if (s.phase === 'over') return;
      s.t += dt; const sec = dt / 1000;
      if (s.phase === 'lights') { if (s.t < lightsOut) return; s.phase = 'race'; if (s.jumped) me.stall = 900; sfx('bell'); }
      const since = s.t - lightsOut;
      if (!s.rocket && !s.jumped && gas && since < 380 && me.speed < 5) { s.rocket = true; me.boost = 1300; }
      // Prove: si entra passando sul cartello.
      const before = place(me);
      if (!s.ch && s.next < todo.length && me.d >= posOf(todo[s.next])) {
        const def = todo[s.next++]; const seq = def.kind === 'chicane' ? Array.from({ length: def.steps }, () => (rand() < 0.5 ? 'left' : 'right')) : def.kind === 'pit' ? [...PIT] : [];
        s.ch = { def, t0: s.t, step: 0, seq, miss: 0, flash: -9999 }; if (def.kind === 'pit') me.stall = 60000; sfx('whoosh');
      }
      const c = s.ch;
      if (c && !c.done) {
        if (c.def.kind === 'chicane' && s.t - c.t0 > ARROW_MS) { c.miss++; c.step++; c.t0 = s.t; c.flash = s.t; me.speed *= 0.8; if (c.step >= c.seq.length) endCh(false); }
        if (c.def.kind === 'domanda' && (s.t - c.t0 > ASK_MS || !c.def.question)) endCh(false);
        if (c.def.kind === 'pit' && s.t - c.t0 > 6000) { me.stall = 0; endCh(false); }
      }
      if (c?.done && s.t >= (c.until ?? 0)) s.ch = undefined;
      drive(me, sec, gas, brake, c && !c.done && c.def.kind !== 'pit' ? top * 0.62 : undefined);
      rivals.forEach((v, i) => {
        // Tutti passano dai box nello stesso punto: chi è svelto coi tasti guadagna lì.
        const pit = todo.findIndex((x, k) => x.kind === 'pit' && k > v.pitted && v.d >= posOf(x)); if (pit >= 0) { v.pitted = pit; v.stall = PIT_AI_MS; }
        if (v.human) return drive(v, sec, p2.gas, p2.brake);
        if (since < react[i]) return;
        const gapMe = v.d - me.d;
        // Vittoria garantita: nell'ultimo tratto chi è davanti molla (batteria scarica), chi è dietro non rimonta.
        const fade = guaranteed && Math.max(v.d, me.d) > total - track.length * 0.45;
        const band = fade ? (gapMe > 0 ? 0.42 : 0.8) : gapMe > track.length * 0.18 ? 0.88 : gapMe < -track.length * 0.18 ? 1.08 : 1;
        const want = Math.min(top * v.pace * band, track.limitAhead(v.d, v.speed * 0.5) * 0.98);
        if (v.blocked > 350 || (v.slip > 0.85 && ahead(v) && ahead(v).d - v.d < 120)) swap(v);
        drive(v, sec, v.speed < want, v.speed > want * 1.06);
      });
      const now = place(me); if (now !== before && s.t - s.overtakeAt > 900) { s.overtake = now < before ? 1 : -1; s.overtakeAt = s.t; }
      s.place = now; s.lap = Math.min(cfg.laps, Math.floor(Math.max(0, me.d) / track.length) + 1);
      if (me.finished !== undefined || s.t - lightsOut >= cfg.durationSec * 1000) { s.phase = 'over'; s.place = guaranteed ? 1 : place(me); s.won = s.place === 1; }
    },
    /** Autoplay: guida pulita, prove riuscite con tempi umani. */
    bot() {
      const c = s.ch; let key: PadButton | undefined;
      if (c && !c.done) {
        const wait = s.t - Math.max(c.t0, c.flash);
        if (c.def.kind === 'chicane' && wait > 260) key = c.seq[c.step] as PadButton;
        if (c.def.kind === 'pit' && s.t - c.t0 > 300 * (c.step + 1)) key = c.seq[c.step] as PadButton;
        if (c.def.kind === 'domanda' && wait > 1100 && c.def.question) key = PIT[c.def.question.options.findIndex((o) => o.correct)];
      } else if (me.blocked > 150 || (me.slip > 0.6 && ahead(me) && ahead(me).d - me.d < 130)) key = me.lane < 0 ? 'right' : 'left';
      const lim = track.limitAhead(me.d, me.speed * 0.5);
      return { gas: s.phase === 'race' && me.speed < lim, brake: me.speed > lim * 1.05, key };
    },
  };
}

export function Race({ project, trial, auto, paused, seed, live, car, finish }: StageProps) {
  const cfg = trial.race, T = project.game.trials.labels, K = project.game.ui.pad;
  const sim = useRef<ReturnType<typeof raceSim>>(undefined); sim.current ??= raceSim(cfg, seed, car.mods, live, trial.guaranteed);
  const m = sim.current, s = m.s, me = m.me;
  const keys = useRef({ gas: false, brake: false, gas2: false, brake2: false }); const done = useRef(false); const botKey = useRef(0);
  const said = useRef({ text: '', at: -9999, wide: 0, over: -9999 });
  const say = (text?: string) => { if (text) said.current = { ...said.current, text, at: s.t }; };
  const pick = (lines: string[]) => lines[Math.floor(s.t / 700) % Math.max(1, lines.length)];
  /** Durante pit stop e domanda A e B sono risposte, non pedali. */
  const busy = () => !!(s.ch && !s.ch.done && s.ch.def.kind !== 'chicane');
  usePad((b, down) => {
    if (!down && b === 'a') keys.current.gas = false; if (!down && b === 'b') keys.current.brake = false;
    if (b === 'rt' || (b === 'a' && !busy())) { keys.current.gas = down; if (down) m.launch(); return true; }
    if (b === 'lt' || (b === 'b' && !busy())) { keys.current.brake = down; return true; }
    if (down) m.press(b);
    return true;
  });
  usePad((b, down) => { if (!live) return; if (b === 'rt' || b === 'a') keys.current.gas2 = down; else if (b === 'lt' || b === 'b') keys.current.brake2 = down; else if (down) m.press2(b); }, 1);
  const KEY: Record<string, PadButton> = { ArrowLeft: 'left', ArrowRight: 'right', '1': 'x', '2': 'y', '3': 'b', '4': 'a', x: 'x', y: 'y', b: 'b', a: 'a' };
  const hold = (e: KeyboardEvent, down: boolean) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === 'ArrowUp' || k === ' ') { e.preventDefault(); keys.current.gas = down; if (down && !e.repeat) m.launch(); }
    else if (k === 'ArrowDown') { e.preventDefault(); keys.current.brake = down; }
    else if (live && k === 'i') keys.current.gas2 = down; else if (live && k === 'k') keys.current.brake2 = down;
    else if (live && down && !e.repeat && (k === 'j' || k === 'l')) m.press2(k === 'j' ? 'left' : 'right');
    else if (down && !e.repeat && KEY[k]) { e.preventDefault(); m.press(KEY[k]); }
  };
  useKey((e) => hold(e, true)); useKey((e) => hold(e, false), 'keyup');
  useFrame(paused, (dt) => {
    const phase = s.phase;
    // A passi di 16 ms al massimo: un fotogramma perso (o il tempo accelerato) non deve cambiare l'esito della gara.
    for (let left = dt; left > 0.01; left -= 16) {
      let gas = keys.current.gas || padHeld().rt, brake = keys.current.brake || padHeld().lt;
      if (auto) { const b = m.bot(); gas = b.gas; brake = b.brake; if (b.key && s.t - botKey.current > 240) { botKey.current = s.t; m.press(b.key); } }
      m.step(Math.min(16, left), gas, brake, { gas: keys.current.gas2 || padHeld(1).rt, brake: keys.current.brake2 || padHeld(1).lt });
    }
    if (phase === 'lights' && s.phase === 'race') say(s.jumped ? cfg.lines.falseStart : cfg.lines.start);
    if (s.rocket && said.current.text !== cfg.lines.rocket && s.t - m.lightsOut < 500) say(cfg.lines.rocket);
    if (s.wide && s.wide !== said.current.wide) { said.current.wide = s.wide; say(pick(cfg.lines.wide) ?? T.tooFast); }
    if (s.overtakeAt !== said.current.over) { said.current.over = s.overtakeAt; say(pick(s.overtake > 0 ? cfg.lines.overtake : cfg.lines.overtaken)); }
    if (s.phase === 'over' && !done.current) { done.current = true; sfx(s.won ? 'arrive' : 'ko'); finish(s.won, fill(T.placeSummary, { n: s.place, testo: T.place.toLowerCase() })); }
  });

  const lamps = useMemo(() => Array.from({ length: Math.floor(m.track.length / 260) }, (_, i) => m.track.at(i * 260 + 130, i % 2 ? 3.4 : -3.4)), [m]);
  const start = m.track.at(0), who = (id?: string) => (id ? project.characters[id] : undefined);
  const names = [...cfg.rivals.map((v) => v.name || who(v.character)?.name || ''), who(trial.player)?.name ?? ''];
  const order = [...m.cars].sort((a, b) => (a.finished ?? Infinity) - (b.finished ?? Infinity) || b.d - a.d);
  const lightsOn = s.phase === 'lights' ? Math.min(5, Math.floor((s.t / m.lightsOut) * 6)) : 0;
  const ch = s.ch, q = ch?.def.question, since = s.t - m.lightsOut;
  const sprite = assetUrl(project, cfg.vehicle), bg = assetUrl(project, cfg.background);
  const rivalArt = cfg.rivals.map((v) => assetUrl(project, v.sprite));
  const line = s.t - said.current.at < 1800 ? said.current.text : '';
  const safeSpeed = Math.min(m.top, m.track.limitAhead(me.d, me.speed * .60));
  const needsBrake = me.speed > safeSpeed * 1.04;
  const gates = cfg.challenges.filter((c) => c.lap === s.lap);
  // Il circuito non cambia durante la gara: si disegna una volta sola.
  const circuit = useMemo(() => (
      <svg viewBox="0 0 1920 1080" className="circuit" aria-hidden>
        <defs>
          <radialGradient id="lamp"><stop offset="0" stopColor="#ffd98a" stopOpacity=".95" /><stop offset=".25" stopColor="#ffb84d" stopOpacity=".4" /><stop offset="1" stopColor="#ffb84d" stopOpacity="0" /></radialGradient>
          <mask id="lit-tarmac"><path d={m.track.path} fill="none" stroke="white" strokeWidth="168" strokeLinejoin="round" /></mask>
          <pattern id="flag" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="#fff" /><rect width="12" height="12" fill="#111" /><rect x="12" y="12" width="12" height="12" fill="#111" /></pattern>
        </defs>
        {bg && <image href={bg} width="1920" height="1080" preserveAspectRatio="xMidYMid slice" />}
        <path d={m.track.path} className="kerb" /><path d={m.track.path} className="kerb alt" /><path d={m.track.path} className="road" /><path d={m.track.path} className="wet" /><path d={m.track.path} className="mid" />
        <g transform={`translate(${start.x} ${start.y}) rotate(${(start.a * 180) / Math.PI})`}><rect x="-12" y={-LANE * 2.4} width="24" height={LANE * 4.8} fill="url(#flag)" /></g>
        {cfg.night && <>
          <g mask="url(#lit-tarmac)">{lamps.map((l, i) => <ellipse key={i} cx={l.x} cy={l.y} rx="185" ry="125" fill="url(#lamp)" className="lamp-reflection" />)}</g>
          {lamps.map((l, i) => <g key={i}><circle cx={l.x} cy={l.y} r="104" fill="url(#lamp)" className="lamp" /><circle cx={l.x} cy={l.y} r="5" fill="#fff2cf" /></g>)}
        </>}
      </svg>
  ), [m, bg, cfg.night, start.x, start.y, start.a, lamps]);
  return (
    <div className={`race ${cfg.night ? 'night' : ''}`} data-testid="trial-race" data-place={s.place} data-lap={s.lap} data-phase={s.phase}>
      {circuit}
      {/* Le auto stanno in un livello a parte, senza filtri né fusioni: su Firefox, filtri e mix-blend-mode ridisegnati a ogni fotogramma facevano sfarfallare la griglia di partenza. */}
      <svg viewBox="0 0 1920 1080" className="circuit cars" aria-hidden>
        <defs>
          <radialGradient id="beam" cx=".2" cy=".5" r=".8">
            <stop offset="0" stopColor="#fff0cc" stopOpacity=".52" />
            <stop offset=".46" stopColor="#ffde9e" stopOpacity=".17" />
            <stop offset="1" stopColor="#ffde9e" stopOpacity="0" />
          </radialGradient>
        </defs>
        {gates.map((g) => { const p = m.track.at(g.at * m.track.length, -3.6); const passed = me.d > (g.lap - 1 + g.at) * m.track.length; return (
          <g key={g.id} className={`gate ${passed ? 'done' : ''} kind-${g.kind}`} transform={`translate(${p.x} ${p.y})`}>
            <rect x="-24" y="-24" width="48" height="48" rx="10" />
            <text y="10">{g.kind === 'pit' ? T.gatePit : g.kind === 'domanda' ? T.gateAsk : T.gateChicane}</text>
          </g>
        ); })}
        {m.cars.map((c, i) => { const p = m.track.at(c.d, c.shownLane); const mine = c === me; const col = mine ? car.paint ?? '#9fc4dc' : c.color;
          return (
          <g key={c.id} className={`racer ${mine ? 'me' : ''} ${c.boost > 0 ? 'boost' : ''}`} transform={`translate(${p.x} ${p.y}) rotate(${(p.a * 180) / Math.PI})`}>
            {cfg.night && <g className="beam">{[-12, 12].map(y => <ellipse key={y} cx={CAR / 2 + 84} cy={y} rx="96" ry="24" fill="url(#beam)" />)}</g>}
            {c.boost > 0 && <path d={`M${-CAR / 2} -8 L${-CAR / 2 - 70} 0 L${-CAR / 2} 8Z`} className="flame" />}
            {mine && <ellipse rx={CAR / 2 + 12} ry="30" fill="#fff" opacity=".22" />}
            {mine && sprite ? <g transform="rotate(90)"><image href={sprite} x="-21" y={-CAR / 2} width="42" height={CAR} />{car.paint && <rect x="-21" y={-CAR / 2} width="42" height={CAR} rx="15" fill={car.paint} style={{ mixBlendMode: 'multiply' }} />}</g>
              : rivalArt[i] ? <image href={rivalArt[i]} x={-CAR / 2 - 6} y="-21" width={CAR + 12} height="42" preserveAspectRatio="xMidYMid meet" />
              : <><rect x={-CAR / 2} y="-20" width={CAR} height="40" rx="14" fill={col} stroke="#0b0b12" strokeWidth="4" /><rect x="2" y="-14" width="14" height="28" rx="5" fill="#0b0b12" opacity=".7" /></>}
            {[-17, 8].map(y => <g key={y}><rect x={-CAR / 2 - 7} y={y - 5} width="15" height="19" rx="7" fill="#ff2b2b" opacity=".3" /><rect x={-CAR / 2 - 2} y={y} width="5" height="9" fill="#ff2b2b" /></g>)}
            {mine && <g transform={`rotate(${(-p.a * 180) / Math.PI})`}><path className="racer-marker" d="M-12 -51 H12 L0 -34Z" /></g>}
          </g>
        ); })}
      </svg>

      <div className="race-hud">
        <div className={`place p${s.place}`} data-testid="race-place"><b>{fill(T.ordinal, { n: s.place })}</b><small>{T.place}</small></div>
        <div className="lap"><small>{s.lap === cfg.laps && cfg.laps > 1 ? T.lastLap : T.lap}</small><b>{fill(T.lapOf, { n: s.lap, totale: cfg.laps })}</b></div>
        <ol className="board">{order.map((c) => <li key={c.id} className={c === me ? 'me' : ''} style={{ '--car': c === me ? car.paint ?? '#9fc4dc' : c.color } as CSSProperties}><i />{names[m.cars.indexOf(c)]}</li>)}</ol>
        <div className="dash">
          <div className="speed"><b>{Math.round(me.speed * 0.42)}</b><small>{T.kmh}</small></div>
          <div className={`slip ${me.slip > 0.25 ? 'ready' : ''}`}><small>{T.slip}</small><div className="bar"><i style={{ width: `${me.slip * 100}%` }} /></div></div>
          <div className={`race-speed-guide ${needsBrake ? 'hot' : ''}`}>
            <small>{needsBrake ? T.brake : T.cornerSpeed}</small>
            <div className="race-speed-meter">
              <i style={{ width: `${Math.min(100, 100 * me.speed / m.top)}%` }} />
              <b style={{ left: `${100 * safeSpeed / m.top}%` }} />
            </div>
          </div>
        </div>
      </div>
      {line && <div className="race-line" key={line}>{line}</div>}

      {s.phase === 'lights' && <div className="lights" data-testid="race-lights"><div>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= lightsOn ? 'on' : ''} />)}</div><b>{s.jumped ? cfg.lines.falseStart || T.lights : T.lights}</b></div>}
      {s.phase === 'race' && since < 900 && <div className="lights go"><b>{T.go}</b></div>}

      {ch && ch.def.kind === 'chicane' && (
        <div className={`qte ${ch.done ?? ''} ${s.t - ch.flash < 250 ? 'miss' : ''}`} data-testid="race-chicane"><small>{ch.def.label || T.chicane}</small>
          <div className="arrows">{ch.seq.map((a, i) => <i key={i} className={i < ch.step ? 'hit' : i === ch.step && !ch.done ? 'now' : ''}>{a === 'left' ? T.chicaneLeft : T.chicaneRight}</i>)}</div>
          {!ch.done && <div className="fuse"><i style={{ transform: `scaleX(${Math.max(0, 1 - (s.t - ch.t0) / ARROW_MS)})` }} /></div>}</div>
      )}
      {ch && ch.def.kind === 'pit' && (
        <div className={`qte pit ${ch.done ?? ''} ${s.t - ch.flash < 250 ? 'miss' : ''}`} data-testid="race-pit"><small>{ch.done ? T.pitDone : ch.def.label || T.pit}</small>
          <div className="wheels">{ch.seq.map((b, i) => <span key={i} className={i < ch.step ? 'hit' : i === ch.step && !ch.done ? 'now' : ''}><Glyph pad={b as PadButton} kbd={i + 1} /></span>)}</div></div>
      )}
      {ch && ch.def.kind === 'domanda' && q && (
        <div className={`qte ask ${ch.done ?? ''}`} data-testid="race-ask"><small>{ch.def.label}</small><h3>{q.text}</h3>
          <div className="opts">{q.options.map((o, i) => <span key={o.id} className={ch.done ? (o.correct ? 'ok' : ch.picked === o.id ? 'ko' : 'out') : ''}><Glyph pad={PIT[i]} kbd={i + 1} />{o.text}</span>)}</div>
          {!ch.done && <div className="fuse"><i style={{ transform: `scaleX(${Math.max(0, 1 - (s.t - ch.t0) / ASK_MS)})` }} /></div>}</div>
      )}
      {live && <div className="p2-strip"><b>{fill(T.p2Tag, { giocatore: T.liveP2, nome: names[0] })}</b><span><Glyph pad="rt" kbd={T.keyP2Gas} player={1} /> {T.gas}</span><span><Glyph pad="lt" kbd={T.keyP2Brake} player={1} /> {T.brake}</span><span><Glyph pad="left" kbd={T.keyP2Left} player={1} /><Glyph pad="right" kbd={T.keyP2Right} player={1} /> {T.lane}</span></div>}
      <Prompts items={[{ pad: 'rt', kbd: K.up, label: T.gas }, { pad: 'lt', kbd: K.down, label: T.brake }, { pad: 'left', kbd: K.leftRight, label: T.lane }]} />
    </div>
  );
}
