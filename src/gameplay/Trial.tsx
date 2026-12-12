/** Prova: chi sfida si presenta, poi una o più fasi (domande, bici, pugilato), poi il verdetto.
 *  Perdere fa ridere ma non blocca: si va avanti con il premio di consolazione. */
import { useState } from 'react';
import type { Trial as TrialDoc } from '../../schemas';
import { Stage } from '../render/Stage';
import { assetUrl } from '../render/theme';
import { Glyph, fill, usePad } from '../ui/pad';
import { sfx } from '../ui/sfx';
import { Bike } from './trial/Bike';
import { Boxing } from './trial/Boxing';
import { Questions } from './trial/Questions';
import { Race } from './trial/Race';
import { Spray } from './trial/Spray';
import { rosterOf, withOpponent } from '../engine/trial';
import { carMods, carPaint } from '../engine/state';
import { Dressed, figureOf } from '../render/look';
import type { ModuleProps } from './types';
import { Slot, slotsOf } from '../render/slots';
import { useAfter, useClock } from './useClock';
import { useKey } from './useKey';

const STAGES = { domande: [Questions], bici: [Bike], pugilato: [Boxing], 'bici-pugilato': [Bike, Boxing], 'gran-premio': [Race], spray: [Spray] } as const;
/** Le fasi in cui una persona in sala può prendere il posto dell'avversario. */
const LIVE_OK = new Set<unknown>([Questions, Bike, Race]);
const INTRO_MS = 2600, OUTRO_MS = 2200;
/** Più fasi: si supera vincendone almeno la metà. */
export const trialPassed = (t: TrialDoc, wins: boolean[]) => t.guaranteed || wins.filter(Boolean).length >= Math.ceil(STAGES[t.kind].length / 2);

export function Trial({ project, node, runner, complete, auto, paused }: ModuleProps) {
  const base = project.trials[node.content!];
  const roster = rosterOf(project, base);
  const [pick, setPick] = useState(0);
  const trial = withOpponent(project, base, roster[pick]);
  const T = project.game.trials, L = T.labels, K = project.game.ui.pad, stages = STAGES[trial.kind];
  const [step, setStep] = useState(-1); // -1 presentazione · 0…n-1 fasi · n verdetto
  const [wins, setWins] = useState<{ won: boolean; summary: string }[]>([]);
  const [live, setLive] = useState(false);
  const canLive = trial.live && !auto && stages.some((x) => LIVE_OK.has(x));
  const join = () => { if (canLive && step === -1) { setLive((v) => !v); sfx('bell'); } };
  const game = runner.state.game;
  const t = useClock(paused, step);
  const who = trial.challenger ? project.characters[trial.challenger] : undefined, me = trial.player ? project.characters[trial.player] : undefined;
  const pose = (c: typeof who, p?: string) => (c ? assetUrl(project, c.poses[p ?? ''] ?? c.poses[c.defaultPose]) : undefined);
  const passed = trialPassed(trial, wins.map((w) => w.won));
  const begin = () => { if (step === -1) { sfx('whoosh'); setStep(0); } };
  const end = () => { if (step >= stages.length) complete(passed ? 'passed' : 'failed', passed ? trial.rewardEffects : trial.consolationEffects); };
  const act = () => (step === -1 ? begin() : end());
  const choose = (i: number) => { if (step !== -1 || roster.length < 2) return; setPick(((i % roster.length) + roster.length) % roster.length); sfx('tick'); };
  useAfter(t, INTRO_MS, auto && step === -1, begin);
  useAfter(t, OUTRO_MS, auto && step >= stages.length, end);
  usePad((b, down) => { if (!down) return; if (b === 'a' && (step === -1 || step >= stages.length)) { act(); return true; } if (step === -1 && roster.length > 1 && (b === 'left' || b === 'right')) { choose(pick + (b === 'left' ? -1 : 1)); return true; } });
  usePad((_, down) => { if (down) join(); }, 1);
  useKey((e) => { if ((e.key === 'Enter' || e.key === ' ') && (step === -1 || step >= stages.length)) { e.preventDefault(); act(); } else if (e.key.toLowerCase() === 'k' && !e.repeat) join(); else if (step === -1 && roster.length > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); choose(pick + (e.key === 'ArrowLeft' ? -1 : 1)); } });
  const slotMs = Math.max(4000, (node.targetDurationSec * 1000 - INTRO_MS - OUTRO_MS) / stages.length);
  const Current = stages[step];
  const V = slotsOf(project, 'versus');
  return (
    <Stage project={project} layoutId={node.layout}>
      <div className={`trial topic-${trial.topic} kind-${trial.kind}`} data-testid="trial" data-step={step} data-pad="keys">
        {step === -1 && (
          <div className={`versus ${V ? 'templated' : ''}`} onClick={begin} data-testid="trial-intro">
            <div className="vs-side a"><Slot at={V?.['chi-gioca']}><Dressed fig={figureOf(project, game.wear, me)} /></Slot><Slot at={V?.['nome-chi-gioca']}><b>{me?.name}</b></Slot></div>
            <div className="vs-mid"><Slot at={V?.argomento}><small>{T.topics[trial.topic]}</small></Slot><Slot at={V?.titolo}><h1>{trial.title}</h1></Slot><Slot at={V?.vs}><strong>{T.labels.versus}</strong></Slot>{trial.intro && <Slot at={V?.frase}><p key={pick}>{fill(L.quote, { testo: trial.intro })}</p></Slot>}
              {roster.length > 1 && (
                <Slot at={V?.scelta}><div className="vs-roster" data-testid="trial-roster" onClick={(e) => e.stopPropagation()}>
                  <em>{L.pick}</em>
                  <div>
                    <button className="arrow" aria-label={L.pickPrev} onClick={() => choose(pick - 1)}><Glyph pad="left" kbd={K.left} /></button>
                    {roster.map((r, i) => { const c = project.characters[r.character]; return (
                      <button key={r.id} className={i === pick ? 'on' : ''} data-testid={`trial-pick-${r.id}`} aria-pressed={i === pick} onClick={() => choose(i)}>
                        <img src={assetUrl(project, c.avatar)} alt="" /><span>{c.name}</span>
                      </button>); })}
                    <button className="arrow" aria-label={L.pickNext} onClick={() => choose(pick + 1)}><Glyph pad="right" kbd={K.right} /></button>
                  </div>
                </div></Slot>
              )}
              <Slot at={V?.via}><button className="btn" data-testid="trial-start"><Glyph pad="a" kbd={K.enter} />{T.labels.start}</button></Slot>
              {canLive && <Slot at={V?.['dal-vivo']}><div className={`live-join ${live ? 'on' : ''}`} data-testid="trial-live" data-live={live} onClick={(e) => { e.stopPropagation(); join(); }}>{live ? <><i>{L.liveDot}</i> {fill(L.liveBanner, { stato: L.liveOn, nome: who?.name, giocatore: L.liveP2 })}</> : <>{T.labels.liveJoin} <span>{T.labels.liveKey}</span></>}</div></Slot>}</div>
            <div className={`vs-side b ${live ? 'live' : ''}`} key={who?.id}>{pose(who, trial.challengerPose) && <Slot at={V?.sfidante}><img src={pose(who, trial.challengerPose)} alt="" /></Slot>}<Slot at={V?.['nome-sfidante']}><b data-testid="trial-challenger">{who?.name}</b></Slot></div>
          </div>
        )}
        {Current && <Current key={step} project={project} trial={trial} auto={auto} paused={paused} seed={game.visit} slotMs={slotMs} live={live && LIVE_OK.has(Current)} car={{ paint: carPaint(project, game), mods: carMods(project, game) }}
          finish={(won: boolean, summary: string) => { setWins((w) => [...w, { won, summary }]); setStep((n) => n + 1); }} />}
        {step >= stages.length && (
          <div className={`trial-result ${passed ? 'ok' : 'ko'}`} data-testid="trial-result" data-passed={passed}>
            {pose(who, trial.challengerPose) && <img src={pose(who, trial.challengerPose)} alt="" />}
            <div><small>{trial.title}</small><h1>{passed ? T.labels.passed : T.labels.failed}</h1>
              <p className="sum">{wins.map((w, i) => <i key={i} className={w.won ? 'ok' : 'ko'}>{w.summary}</i>)}</p>
              <p data-testid="trial-feedback">{passed ? trial.successFeedback : trial.failFeedback}</p>
              <button className="btn" onClick={end} data-testid="trial-continue"><Glyph pad="a" kbd={K.enter} />{T.labels.next}</button></div>
          </div>
        )}
      </div>
    </Stage>
  );
}
