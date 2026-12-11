/** Pugilato a letture: l'avversario annuncia ogni colpo, si schiva dal lato giusto e si contrattacca nella finestra che si apre.
 *  Picchiare a caso non serve (il colpo viene parato e si resta scoperti). Andare al tappeto fa ridere ma non ferma l'incontro. */
import { useRef } from 'react';
import type { BoxMove } from '../../../schemas';
import { assetUrl } from '../../render/theme';
import { Glyph, Prompts, fill, usePad } from '../../ui/pad';
import { sfx } from '../../ui/sfx';
import { useFrame } from '../useClock';
import { useKey } from '../useKey';
import type { StageProps } from './types';

export type Guard = 'left' | 'right' | 'block';
/** Come si evita ogni colpo: il sinistro arriva da destra dello schermo, quindi si va a sinistra; il montante si para. */
export const ANSWER: Record<BoxMove, Guard> = { sinistro: 'left', destro: 'right', montante: 'block' };
type Phase = 'rest' | 'windup' | 'strike' | 'open' | 'hit' | 'floor';

export function boxSim(cfg: StageProps['trial']['boxing']) {
  const s = { t: 0, phase: 'rest' as Phase, until: cfg.restMs + 600, n: 0, move: cfg.pattern[0] as BoxMove, energy: cfg.rivalEnergy, hearts: cfg.hearts, stars: 0, landed: 0, taken: 0, falls: 0,
    guard: undefined as Guard | undefined, guardAt: -9999, read: false, windupMs: cfg.windupMs, lock: 0, lastPunch: -9999, punchHand: 'l' as 'l' | 'r', combo: 0, flash: '' as '' | 'hit' | 'ouch' | 'blocked' | 'perfect', flashAt: -9999, over: false, won: false, taunt: -1 };
  const speed = () => Math.max(0.6, 0.93 ** Math.floor(s.n / cfg.pattern.length)); // a ogni giro della sequenza va un po' più svelto
  const flash = (f: typeof s.flash) => { s.flash = f; s.flashAt = s.t; };
  const end = () => { s.over = true; s.won = s.energy <= 0 || (s.falls === 0 && s.landed >= Math.ceil(cfg.rivalEnergy / 2)); };
  return {
    s,
    /** La difesa scelta resta valida per il colpo annunciato. */
    evade(g: Guard) { if (s.over || s.t < s.lock || s.phase === 'floor') return; s.guard = g; s.guardAt = s.t; s.lock = s.t + 260;
      if (s.phase === 'windup') s.read = g === ANSWER[s.move]; },
    punch(power = false): 'hit' | 'blocked' | 'none' {
      if (s.over || s.t < s.lock || s.phase === 'floor' || s.t - s.lastPunch < 170) return 'none';
      if (power && s.stars < 1) return 'none';
      s.lastPunch = s.t; s.punchHand = s.punchHand === 'l' ? 'r' : 'l';
      if (s.phase !== 'open') { s.lock = s.t + 380; flash('blocked'); return 'blocked'; }
      const dmg = power ? 3 : 1; if (power) s.stars--;
      s.energy = Math.max(0, s.energy - dmg); s.landed += dmg; s.combo++; flash('hit');
      if (s.energy <= 0) end();
      return 'hit';
    },
    step(dt: number) {
      if (s.over) return;
      s.t += dt;
      if (s.t >= cfg.durationSec * 1000) return end();
      if (s.t < s.until) return;
      if (s.phase === 'rest' || s.phase === 'open' || s.phase === 'hit' || s.phase === 'floor') {
        if (s.phase === 'floor') s.hearts = cfg.hearts;
        s.move = cfg.pattern[s.n % cfg.pattern.length]; s.n++; s.phase = 'windup'; s.read = false; s.windupMs = cfg.windupMs * speed(); s.until = s.t + s.windupMs; s.combo = 0;
      } else if (s.phase === 'windup') {
        if (s.read) {
          if (s.t - s.guardAt < 230) { s.stars = Math.min(3, s.stars + 1); flash('perfect'); } // schivata all'ultimo: una stella
          s.phase = 'open'; s.until = s.t + cfg.openMs;
        } else {
          s.taken++; s.hearts--; flash('ouch');
          if (s.hearts <= 0) { s.falls++; s.phase = 'floor'; s.until = s.t + 1500; s.taunt++; } else { s.phase = 'hit'; s.until = s.t + cfg.restMs + 250; }
        }
      }
    },
  };
}

export function Boxing({ project, trial, auto, paused, finish }: StageProps) {
  const cfg = trial.boxing, T = project.game.trials.labels, K = project.game.ui.pad;
  const sim = useRef<ReturnType<typeof boxSim>>(undefined); sim.current ??= boxSim(cfg);
  const done = useRef(false); const rang = useRef(false);
  const s = sim.current.s;
  const evade = (g: Guard) => { if (paused || auto) return; sim.current!.evade(g); sfx('swish'); };
  const punch = (power = false) => { if (paused || auto) return; const r = sim.current!.punch(power); if (r === 'hit') sfx('punch'); else if (r === 'blocked') sfx('click'); };
  usePad((b, down) => {
    if (!down) return;
    if (b === 'left' || b === 'lb' || b === 'lt') evade('left'); else if (b === 'right' || b === 'rb' || b === 'rt') evade('right'); else if (b === 'down' || b === 'b') evade('block');
    else if (b === 'a' || b === 'x') punch(); else if (b === 'y') punch(true); else return;
    return true;
  });
  useKey((e) => { if (e.repeat) return; const k = e.key.toLowerCase(); if (k === 'arrowleft' || k === 'a') evade('left'); else if (k === 'arrowright' || k === 'd') evade('right'); else if (k === 'arrowdown' || k === 's') evade('block'); else if (k === ' ' || k === 'enter' || k === 'j') { e.preventDefault(); punch(); } else if (k === 'k' || k === 'arrowup') punch(true); });
  useFrame(paused, (dt) => {
    const m = sim.current!; const before = m.s.phase, hearts = m.s.hearts;
    if (!rang.current) { rang.current = true; sfx('bell'); }
    if (auto && !m.s.over) { // legge il colpo, schiva all'ultimo e contrattacca
      if (m.s.phase === 'windup' && m.s.until - m.s.t < 200 && m.s.t - m.s.guardAt > 400) m.evade(ANSWER[m.s.move]);
      if (m.s.phase === 'open') { if (m.punch(m.s.stars > 0) === 'hit') sfx('punch'); }
    }
    m.step(dt);
    if (m.s.hearts < hearts) sfx('bump');
    if (before !== 'windup' && m.s.phase === 'windup') sfx('tick');
    if (m.s.over && !done.current) { done.current = true; sfx('bell'); finish(m.s.won, fill(T.tally, { a: m.s.landed, b: m.s.taken })); }
  });

  const who = trial.challenger ? project.characters[trial.challenger] : undefined;
  const pose = who ? who.poses[trial.challengerPose ?? ''] ?? who.poses[who.defaultPose] : undefined;
  const P = cfg.sprites;
  const recent = (ms: number) => s.t - s.flashAt < ms;
  const figure = s.phase === 'windup' ? P[s.move]
    : s.phase === 'open' ? (s.flash === 'hit' && recent(220) ? P.colpito ?? P.scoperto : P.scoperto)
    : s.phase === 'hit' || s.phase === 'floor' ? P.colpo : P.guardia;
  const figureUrl = assetUrl(project, figure);
  const rivalUrl = figureUrl ?? assetUrl(project, pose);
  const dodging = s.t - s.guardAt < 320 ? s.guard : undefined;
  const cue = s.phase === 'windup' ? ANSWER[s.move] : undefined;
  const left = Math.max(0, cfg.durationSec - s.t / 1000);
  const taunt = s.phase === 'floor' && cfg.taunts.length ? cfg.taunts[s.taunt % cfg.taunts.length] : '';
  const bg = assetUrl(project, cfg.background), gloves = assetUrl(project, cfg.gloves);
  return (
    <div className={`boxing phase-${s.phase} ${dodging ? `dodge-${dodging}` : ''} ${recent(220) ? `flash-${s.flash}` : ''}`} data-testid="trial-boxing" data-phase={s.phase} data-move={s.move} data-energy={s.energy} data-hearts={s.hearts}>
      <div className={bg ? "ring with-art" : "ring"} style={bg ? { backgroundImage: `url("${bg}")` } : undefined}>{!bg && <><i /><i /><i /></>}</div>
      <div className="box-world">
        <div className={`rival move-${s.phase === 'windup' && !figureUrl ? s.move : 'none'}`}>
          {rivalUrl && <img src={rivalUrl} alt="" />}
          {!figureUrl && <><b className="glove l" /><b className="glove r" /></>}
          {s.phase === 'open' && <span className="dizzy">{T.dizzy}</span>}
        </div>
      </div>
      {cue && <button type="button" onClick={() => evade(cue)} className={`cue cue-${cue} ${s.read ? 'defended' : ''}`} key={s.n}>
        <Glyph pad={cue === 'block' ? 'b' : cue} kbd={cue === 'left' ? K.left : cue === 'right' ? K.right : K.down} />
        <b>{s.read ? T.ready : cue === 'block' ? T.block : T.dodge}</b>
        <i style={{ transform: `scaleX(${Math.max(0, (s.until - s.t) / s.windupMs)})` }} />
      </button>}
      {s.phase === 'open' && <button type="button" onClick={() => punch()} className="cue cue-open" key={`o${s.n}`}><Glyph pad="a" kbd={K.space} /><b>{T.open}</b></button>}
      {s.phase === 'floor' && <div className="floor-card"><b>{T.down}</b>{taunt && <span>{taunt}</span>}</div>}
      {recent(500) && s.flash === 'perfect' && <div className="pop star" key={s.flashAt}>{T.star}</div>}
      {recent(350) && s.flash === 'hit' && <div className="pop" key={s.flashAt}>{s.combo > 1 ? fill(T.combo, { n: s.combo }) : T.hit}</div>}
      <div className={`my-gloves ${s.t - s.lastPunch < 140 ? `jab-${s.punchHand}` : ''} ${dodging === 'block' ? 'guard' : ''}`} data-art={gloves ? '' : undefined}>{gloves ? <><span style={{ backgroundImage: `url("${gloves}")` }} /><span style={{ backgroundImage: `url("${gloves}")` }} /></> : <><b /><b /></>}</div>
      <div className="box-hud">
        <div className="side me"><span className="hearts">{Array.from({ length: cfg.hearts }, (_, i) => <i key={i} className={i < s.hearts ? 'on' : ''}>{T.heart}</i>)}</span><span className="stars">{[0, 1, 2].map((i) => <i key={i} className={i < s.stars ? 'on' : ''}>{T.star}</i>)}</span></div>
        <div className="clock"><small>{T.round}</small><b>{Math.ceil(left)}</b></div>
        <div className="side foe"><small>{who?.name}</small><div className="bar"><i style={{ width: `${(s.energy / cfg.rivalEnergy) * 100}%` }} /></div></div>
      </div>
      <Prompts items={[{ pad: 'left', kbd: K.leftRight, label: T.dodge }, { pad: 'b', kbd: K.down, label: T.block }, { pad: 'a', kbd: K.space, label: T.punch }, { pad: 'y', kbd: T.keyPower, label: s.stars ? T.power : '' }]} />
    </div>
  );
}
