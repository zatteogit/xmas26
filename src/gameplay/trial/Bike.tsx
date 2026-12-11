/** Volata in bici. Si pedala alternando i due grilletti: conta il ritmo, non la furia.
 *  Stare a ruota dell'avversario fa recuperare fiato; lo scatto lo consuma. Si arriva sempre: allo scadere vince chi è davanti. */
import { useRef, type CSSProperties } from 'react';
import { assetUrl } from '../../render/theme';
import { Glyph, Prompts, fill, padHeld, usePad } from '../../ui/pad';
import { sfx } from '../../ui/sfx';
import { useFrame } from '../useClock';
import { useKey } from '../useKey';
import type { StageProps } from './types';

const DRAFT = 14; // metri dietro l'avversario in cui si sente la scia

/** Chi pedala a mano: chi gioca e, nelle sfide dal vivo, anche l'avversario. */
type Legs = { speed: number; breath: number; cadence: number; lastSide: '' | 'l' | 'r'; lastStroke: number; drafting: boolean; sprinting: boolean; slip: number; streak: number; timing: 'early' | 'late' | 'good' | '' };
const legs = (): Legs => ({ speed: 0, breath: 100, cadence: 0, lastSide: '', lastStroke: -9999, drafting: false, sprinting: false, slip: 0, streak: 0, timing: '' });

/** Regole della gara, senza disegno: così si provano da sole. Con `live` l'avversario pedala con le stesse regole di chi gioca. */
export function bikeSim(cfg: StageProps['trial']['bike'], live = false) {
  const s = { ...legs(), t: 0, me: 0, rival: 0, hill: false, surge: -1, over: false, won: false, live, p2: legs() };
  const hillAt = (d: number) => cfg.hills.some((h) => d / cfg.distance >= h.from && d / cfg.distance < h.to);
  /** Avanza chi pedala: ritmo, scia, scatto, fiato. Restituisce i metri fatti. */
  const push = (r: Legs, at: number, other: number, sec: number, sprint: boolean) => {
    if (s.t - r.lastStroke > 450) r.cadence = Math.max(0, r.cadence - 6 * sec); // chi smette di pedalare rallenta
    const ratio = r.cadence / cfg.cadence;
    const eff = ratio <= 1 ? ratio : Math.max(0.55, 1 - (ratio - 1) * 0.9); // frullare a vuoto non paga
    const hill = hillAt(at), gapM = other - at;
    r.drafting = gapM > 0.5 && gapM < DRAFT;
    r.sprinting = sprint && r.breath > 0 && r.cadence > 0.5;
    const rhythmBoost = 1 + .025 * Math.min(4, r.streak);
    const top = rhythmBoost * cfg.rivalSpeed * 1.1 * (hill ? 0.8 : 1) * (r.drafting ? 1.07 : 1) * (r.sprinting ? 1.32 : 1) * (r.breath <= 0 ? 0.8 : 1);
    r.speed += (top * eff - r.speed) * Math.min(1, 2.4 * sec);
    r.breath = Math.max(0, Math.min(100, r.breath + ((r.drafting ? 20 : 5) - (r.sprinting ? 34 : 0) - (ratio > 1.3 ? 14 : 0)) * sec));
    return r.speed * sec;
  };
  return {
    s,
    /** Una pedalata: vale solo se alterna il lato. `player` 1 è l'avversario dal vivo. */
    stroke(side: 'l' | 'r', player = 0) {
      const r: Legs = player ? s.p2 : s;
      if (s.over) return false;
      if (side === r.lastSide) { r.slip = s.t; return false; }
      const gap = s.t - r.lastStroke;
      const beat = 1000 / cfg.cadence;
      r.timing = r.lastSide === '' ? '' : gap < beat * .68 ? 'early' : gap > beat * 1.35 ? 'late' : 'good';
      r.streak = r.timing === 'good' ? r.streak + 1 : 0;
      r.lastSide = side;
      r.lastStroke = s.t;
      if (gap < 2000) r.cadence += (1000 / Math.max(50, gap) - r.cadence) * 0.5;
      else r.cadence = Math.max(r.cadence, 1);
      return true;
    },
    step(dt: number, sprint: boolean, sprint2 = false) {
      if (s.over) return;
      s.t += dt; const sec = dt / 1000;
      s.hill = hillAt(s.me); const gapM = s.rival - s.me, was = s.me;
      s.me += push(s, s.me, s.rival, sec, sprint);
      if (s.live) s.rival += push(s.p2, s.rival, was, sec, sprint2);
      else {
        // L'avversario: passo regolare, scatti scritti nei contenuti, e un elastico perché la gara resti viva fino in fondo.
        const k = cfg.surges.findIndex((u, i) => i > s.surge && s.rival / cfg.distance >= u.at); if (k >= 0) s.surge = k;
        const surging = s.surge >= 0 && s.rival / cfg.distance < cfg.surges[s.surge].at + 0.12;
        const band = gapM > 30 ? 0.8 : gapM < -30 ? 1.12 : 1;
        s.rival += cfg.rivalSpeed * (hillAt(s.rival) ? 0.8 : 1) * (surging ? cfg.surges[s.surge].boost : 1) * band * Math.min(1, s.t / 900) * sec;
      }
      if (s.me >= cfg.distance || s.rival >= cfg.distance || s.t >= cfg.durationSec * 1000) { s.over = true; s.won = s.me >= s.rival; }
    },
  };
}

function Rider({ src, sprite, lean, spin, tag }: { src?: string; sprite?: string; lean: number; spin: number; tag: string }) {
  if (sprite) return <img className="rider sprite" src={sprite} alt="" style={{ transform: `rotate(${lean}deg)` }} />;
  return (
    <div className="rider" style={{ transform: `rotate(${lean}deg)` }}>
      <svg viewBox="0 0 200 130" aria-hidden>
        <g className="wheel" style={{ transform: `rotate(${spin}deg)`, transformOrigin: '42px 92px' }}><circle cx="42" cy="92" r="32" /><path d="M42 60V124M10 92H74" /></g>
        <g className="wheel" style={{ transform: `rotate(${spin}deg)`, transformOrigin: '158px 92px' }}><circle cx="158" cy="92" r="32" /><path d="M158 60V124M126 92H190" /></g>
        <path className="frame" d="M42 92 L84 44 L140 44 L158 92 M84 44 L100 92 L42 92 M100 92 L140 44 M134 30 L146 60 M124 30 H148 M70 40 H96" />
      </svg>
      {src && <img className="head" src={src} alt="" />}
      <span>{tag}</span>
    </div>
  );
}

export function Bike({ project, trial, auto, paused, live, finish }: StageProps) {
  const cfg = trial.bike, T = project.game.trials.labels, K = project.game.ui.pad;
  const sim = useRef<ReturnType<typeof bikeSim>>(undefined); sim.current ??= bikeSim(cfg, live);
  const keys = useRef({ sprint: false, sprint2: false }); const done = useRef(false); const said = useRef('');
  const s = sim.current.s;
  const stroke = (side: 'l' | 'r') => { if (!paused && !auto && sim.current!.stroke(side)) sfx('pedal'); };
  const pedal = () => stroke(s.lastSide === 'l' ? 'r' : 'l');
  usePad((b, down) => {
    if (b === 'a') { keys.current.sprint = down; return true; }
    if (!down) return;
    if (b === 'x') { pedal(); return true; }
    if (b === 'lt' || b === 'lb' || b === 'left') { stroke('l'); return true; }
    if (b === 'rt' || b === 'rb' || b === 'right') { stroke('r'); return true; }
  });
  // Lo sfidante in sala: secondo joypad con gli stessi tasti, oppure J e L per pedalare e K per lo scatto.
  usePad((b, down) => { if (!live || (paused && down)) return; if (b === 'a') { keys.current.sprint2 = down; return true; } if (!down) return; if (b === 'lt' || b === 'lb' || b === 'left') sim.current!.stroke('l', 1); else if (b === 'rt' || b === 'rb' || b === 'right') sim.current!.stroke('r', 1); }, 1);
  useKey((e) => { if (!live || paused || e.repeat) return; const k = e.key.toLowerCase(); if (k === 'j') sim.current!.stroke('l', 1); else if (k === 'l') sim.current!.stroke('r', 1); else if (k === 'k') { keys.current.sprint2 = true; setTimeout(() => { keys.current.sprint2 = false; }, 600); } });
  useKey((e) => { if (e.repeat) return; if (e.key === ' ') { e.preventDefault(); pedal(); } else if (e.key === 'ArrowLeft' || e.key === 'a') stroke('l'); else if (e.key === 'ArrowRight' || e.key === 'd') stroke('r'); else if (e.key === 'ArrowUp') { e.preventDefault(); keys.current.sprint = true; setTimeout(() => { keys.current.sprint = false; }, 600); } });
  useFrame(paused, (dt) => {
    const m = sim.current!;
    if (auto && !m.s.over) { // pedala da solo, al ritmo giusto, e scatta sul finale
      if (m.s.t - m.s.lastStroke >= 1000 / cfg.cadence) m.stroke(m.s.lastSide === 'l' ? 'r' : 'l');
      keys.current.sprint = m.s.me / cfg.distance > 0.7 || m.s.rival - m.s.me > DRAFT;
    }
    m.step(dt, keys.current.sprint || padHeld().a, keys.current.sprint2 || padHeld(1).a);
    const u = m.s.surge >= 0 ? cfg.surges[m.s.surge].line : ''; if (u && u !== said.current) { said.current = u; sfx('whoosh'); }
    if (m.s.over && !done.current) { done.current = true; sfx(m.s.won ? 'arrive' : 'ko'); finish(m.s.won, fill(T.meters, { n: Math.round(Math.abs(m.s.me - m.s.rival)) })); }
  });

  const who = trial.challenger ? project.characters[trial.challenger] : undefined, me = trial.player ? project.characters[trial.player] : undefined;
  const beat = 1000 / cfg.cadence;
  const elapsed = s.t - s.lastStroke;
  const beatProgress = s.lastSide ? Math.min(1.55, elapsed / beat) / 1.55 : 0;
  const timing = elapsed < beat && s.timing;
  const gap = Math.round(s.me - s.rival);
  const spin = s.me * 12;
  const gapPx = Math.max(-560, Math.min(560, (s.rival - s.me) * 16));
  const bg = assetUrl(project, cfg.background);
  return (
    <div className={`bike ${bg ? 'with-art' : ''} ${s.hill ? 'hill' : ''}`} data-testid="trial-bike" data-me={Math.round(s.me)} data-rival={Math.round(s.rival)} style={{ '--scroll': `${-s.me * 16}px` } as CSSProperties}>
      <div className="bike-sky" style={bg ? { backgroundImage: `url("${bg}")` } : undefined} />{!bg && <div className="bike-far" />}<div className="bike-road" />
      {s.hill && <div className="bike-sign">{T.hill}</div>}
      <div className="bike-finish" style={{ transform: `translateX(${(cfg.distance - s.me) * 16}px)` }}>{T.finish}</div>
      <div className="lane rival" style={{ transform: `translateX(${gapPx}px)` }}><Rider src={assetUrl(project, who?.avatar)} sprite={assetUrl(project, cfg.rivalSprite)} lean={0} spin={s.rival * 12} tag={who?.name ?? ''} />{s.surge >= 0 && said.current && s.rival / cfg.distance < cfg.surges[s.surge].at + 0.12 && <em className="shout">{said.current}</em>}</div>
      <div className={`lane me ${s.sprinting ? 'sprint' : ''} ${s.drafting ? 'draft' : ''}`}><Rider src={assetUrl(project, me?.avatar)} sprite={assetUrl(project, cfg.playerSprite)} lean={s.sprinting ? -6 : 0} spin={spin} tag={me?.name ?? ''} /></div>
      <div className="bike-hud">
        <div className="track"><i className="r" style={{ left: `${Math.min(100, (s.rival / cfg.distance) * 100)}%` }} /><i className="m" style={{ left: `${Math.min(100, (s.me / cfg.distance) * 100)}%` }} /></div>
        <div className="gauges">
          <div className="bike-position"><b>{fill(T.meters, { n: `${gap > 0 ? '+' : ''}${gap}` })}</b><small>{gap > 0 ? T.ahead : gap < 0 ? T.behind : T.level}</small></div>
          <div className={`gauge breath ${s.breath < 20 ? 'low' : ''}`}><small>{T.breath}</small><div className="bar"><i style={{ width: `${s.breath}%` }} /></div></div>
          <div className="speed"><b>{Math.round(s.speed * 3.6)}</b><small>{T.kmh}</small></div>
        </div>
        {s.drafting && <div className="draft-tag">{T.draft}</div>}
      </div>
      {live && <div className="p2-strip"><b>{fill(T.p2Tag, { giocatore: T.liveP2, nome: who?.name })}</b><span><Glyph pad="lt" kbd={T.keyP2Left} player={1} /><Glyph pad="rt" kbd={T.keyP2Right} player={1} /> {T.pedal}</span><span><Glyph pad="a" kbd={T.keyP2Sprint} player={1} /> {T.sprint}</span><div className="bar"><i style={{ width: `${s.p2.breath}%` }} /></div></div>}
      <div className="cadence-control">
        <button type="button" className="beat-button" onClick={pedal} disabled={paused || auto}><Glyph pad="x" kbd={K.space} /> {T.pedalBtn}</button>
        <div className="beat-meter"><i style={{ left: `${beatProgress * 100}%` }} /></div>
        <strong className={timing || ''}>{timing === 'good' ? fill(T.onBeat, { n: s.streak }) : timing === 'early' ? T.early : timing === 'late' ? T.late : T.beatHint}</strong>
      </div>
      <Prompts items={[{ pad: 'lt', kbd: K.leftRight, label: T.alternate }, { pad: 'a', kbd: K.up, label: T.sprint }]} />

    </div>
  );
}
