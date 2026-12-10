/** Volata in bici. Si pedala alternando i due grilletti: conta il ritmo, non la furia.
 *  Stare a ruota dell'avversario fa recuperare fiato; lo scatto lo consuma. Si arriva sempre: allo scadere vince chi è davanti. */
import { useRef, type CSSProperties } from 'react';
import { assetUrl } from '../../render/theme';
import { Glyph, Prompts, padHeld, usePad } from '../../ui/pad';
import { sfx } from '../../ui/sfx';
import { useFrame } from '../useClock';
import { useKey } from '../useKey';
import type { StageProps } from './types';

const DRAFT = 14; // metri dietro l'avversario in cui si sente la scia

/** Regole della gara, senza disegno: così si provano da sole. */
export function bikeSim(cfg: StageProps['trial']['bike']) {
  const s = { t: 0, me: 0, rival: 0, speed: 0, breath: 100, cadence: 0, lastSide: '' as '' | 'l' | 'r', lastStroke: -9999, drafting: false, sprinting: false, hill: false, surge: -1, over: false, won: false, slip: 0 };
  const hillAt = (d: number) => cfg.hills.some((h) => d / cfg.distance >= h.from && d / cfg.distance < h.to);
  return {
    s,
    /** Una pedalata: vale solo se alterna il lato. */
    stroke(side: 'l' | 'r') {
      if (s.over) return false;
      if (side === s.lastSide) { s.slip = s.t; return false; }
      const gap = s.t - s.lastStroke; s.lastSide = side; s.lastStroke = s.t;
      if (gap < 2000) s.cadence += (1000 / gap - s.cadence) * 0.5; else s.cadence = Math.max(s.cadence, 1);
      return true;
    },
    step(dt: number, sprint: boolean) {
      if (s.over) return;
      s.t += dt; const sec = dt / 1000;
      if (s.t - s.lastStroke > 450) s.cadence = Math.max(0, s.cadence - 6 * sec); // chi smette di pedalare rallenta
      const ratio = s.cadence / cfg.cadence;
      const eff = ratio <= 1 ? ratio : Math.max(0.55, 1 - (ratio - 1) * 0.9); // frullare a vuoto non paga
      s.hill = hillAt(s.me); const gapM = s.rival - s.me;
      s.drafting = gapM > 0.5 && gapM < DRAFT;
      s.sprinting = sprint && s.breath > 0 && s.cadence > 0.5;
      const top = cfg.rivalSpeed * 1.1 * (s.hill ? 0.8 : 1) * (s.drafting ? 1.07 : 1) * (s.sprinting ? 1.32 : 1) * (s.breath <= 0 ? 0.8 : 1);
      s.speed += (top * eff - s.speed) * Math.min(1, 2.4 * sec);
      s.breath = Math.max(0, Math.min(100, s.breath + ((s.drafting ? 20 : 5) - (s.sprinting ? 34 : 0) - (ratio > 1.3 ? 14 : 0)) * sec));
      s.me += s.speed * sec;
      // L'avversario: passo regolare, scatti scritti nei contenuti, e un elastico perché la gara resti viva fino in fondo.
      const k = cfg.surges.findIndex((u, i) => i > s.surge && s.rival / cfg.distance >= u.at); if (k >= 0) s.surge = k;
      const surging = s.surge >= 0 && s.rival / cfg.distance < cfg.surges[s.surge].at + 0.12;
      const band = gapM > 30 ? 0.8 : gapM < -30 ? 1.12 : 1;
      s.rival += cfg.rivalSpeed * (hillAt(s.rival) ? 0.8 : 1) * (surging ? cfg.surges[s.surge].boost : 1) * band * Math.min(1, s.t / 900) * sec;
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

export function Bike({ project, trial, auto, paused, finish }: StageProps) {
  const cfg = trial.bike, T = project.game.trials.labels;
  const sim = useRef<ReturnType<typeof bikeSim>>(undefined); sim.current ??= bikeSim(cfg);
  const keys = useRef({ sprint: false }); const done = useRef(false); const said = useRef('');
  const s = sim.current.s;
  const stroke = (side: 'l' | 'r') => { if (sim.current!.stroke(side)) sfx('pedal'); };
  usePad((b, down) => {
    if (b === 'a') { keys.current.sprint = down; return true; }
    if (!down) return;
    if (b === 'lt' || b === 'lb' || b === 'left') { stroke('l'); return true; }
    if (b === 'rt' || b === 'rb' || b === 'right') { stroke('r'); return true; }
  });
  useKey((e) => { if (e.repeat) return; if (e.key === 'ArrowLeft' || e.key === 'a') stroke('l'); else if (e.key === 'ArrowRight' || e.key === 'd') stroke('r'); else if (e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); keys.current.sprint = true; setTimeout(() => { keys.current.sprint = false; }, 600); } });
  useFrame(paused, (dt) => {
    const m = sim.current!;
    if (auto && !m.s.over) { // pedala da solo, al ritmo giusto, e scatta sul finale
      if (m.s.t - m.s.lastStroke >= 1000 / cfg.cadence) m.stroke(m.s.lastSide === 'l' ? 'r' : 'l');
      keys.current.sprint = m.s.me / cfg.distance > 0.7 || m.s.rival - m.s.me > DRAFT;
    }
    m.step(dt, keys.current.sprint || padHeld().a);
    const u = m.s.surge >= 0 ? cfg.surges[m.s.surge].line : ''; if (u && u !== said.current) { said.current = u; sfx('whoosh'); }
    if (m.s.over && !done.current) { done.current = true; sfx(m.s.won ? 'arrive' : 'ko'); finish(m.s.won, `${Math.round(Math.abs(m.s.me - m.s.rival))} m`); }
  });

  const who = trial.challenger ? project.characters[trial.challenger] : undefined, me = trial.player ? project.characters[trial.player] : undefined;
  const ratio = Math.min(1.6, s.cadence / cfg.cadence), spin = s.me * 12;
  const gapPx = Math.max(-560, Math.min(560, (s.rival - s.me) * 16));
  const bg = assetUrl(project, cfg.background);
  return (
    <div className={`bike ${s.hill ? 'hill' : ''}`} data-testid="trial-bike" data-me={Math.round(s.me)} data-rival={Math.round(s.rival)} style={{ '--scroll': `${-s.me * 16}px` } as CSSProperties}>
      <div className="bike-sky" style={bg ? { backgroundImage: `url("${bg}")` } : undefined} /><div className="bike-far" /><div className="bike-road" />
      {s.hill && <div className="bike-sign">{T.hill}</div>}
      <div className="bike-finish" style={{ transform: `translateX(${(cfg.distance - s.me) * 16}px)` }}>{T.finish}</div>
      <div className="lane rival" style={{ transform: `translateX(${gapPx}px)` }}><Rider src={assetUrl(project, who?.avatar)} sprite={assetUrl(project, cfg.rivalSprite)} lean={0} spin={s.rival * 12} tag={who?.name ?? ''} />{s.surge >= 0 && said.current && s.rival / cfg.distance < cfg.surges[s.surge].at + 0.12 && <em className="shout">{said.current}</em>}</div>
      <div className={`lane me ${s.sprinting ? 'sprint' : ''} ${s.drafting ? 'draft' : ''}`}><Rider src={assetUrl(project, me?.avatar)} sprite={assetUrl(project, cfg.playerSprite)} lean={s.sprinting ? -6 : 0} spin={spin} tag={me?.name ?? ''} /></div>
      <div className="bike-hud">
        <div className="track"><i className="r" style={{ left: `${Math.min(100, (s.rival / cfg.distance) * 100)}%` }} /><i className="m" style={{ left: `${Math.min(100, (s.me / cfg.distance) * 100)}%` }} /></div>
        <div className="gauges">
          <div className="gauge cadence"><small>{T.cadence}</small><div className="dial"><b className="zone" /><i style={{ left: `${(ratio / 1.6) * 100}%` }} /></div></div>
          <div className={`gauge breath ${s.breath < 20 ? 'low' : ''}`}><small>{T.breath}</small><div className="bar"><i style={{ width: `${s.breath}%` }} /></div></div>
          <div className="speed"><b>{Math.round(s.speed * 1.8)}</b><small>km/h</small></div>
        </div>
        {s.drafting && <div className="draft-tag">{T.draft}</div>}
      </div>
      <div className="pedals"><span className={s.lastSide === 'l' ? 'on' : ''}><Glyph pad="lt" kbd="◀" /></span><span className={s.lastSide === 'r' ? 'on' : ''}><Glyph pad="rt" kbd="▶" /></span></div>
      <Prompts items={[{ pad: 'lt', kbd: '◀', label: '' }, { pad: 'rt', kbd: '◀ ▶', label: T.pedal }, { pad: 'a', kbd: 'Spazio', label: T.sprint }]} />
    </div>
  );
}
