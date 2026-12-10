/** Prova: chi sfida si presenta, poi una o più fasi (domande, bici, pugilato), poi il verdetto.
 *  Perdere fa ridere ma non blocca: si va avanti con il premio di consolazione. */
import { useState } from 'react';
import type { Trial as TrialDoc } from '../../schemas';
import { Stage } from '../render/Stage';
import { assetUrl } from '../render/theme';
import { Glyph, usePad } from '../ui/pad';
import { sfx } from '../ui/sfx';
import { Bike } from './trial/Bike';
import { Boxing } from './trial/Boxing';
import { Questions } from './trial/Questions';
import { Race } from './trial/Race';
import { carMods, carPaint } from '../engine/state';
import { Dressed, figureOf } from '../render/look';
import type { ModuleProps } from './types';
import { useAfter, useClock } from './useClock';
import { useKey } from './useKey';

const STAGES = { domande: [Questions], bici: [Bike], pugilato: [Boxing], 'bici-pugilato': [Bike, Boxing], 'gran-premio': [Race] } as const;
/** Le fasi in cui una persona in sala può prendere il posto dell'avversario. */
const LIVE_OK = new Set<unknown>([Questions, Bike, Race]);
const INTRO_MS = 2600, OUTRO_MS = 2200;
/** Più fasi: si supera vincendone almeno la metà. */
export const trialPassed = (t: TrialDoc, wins: boolean[]) => wins.filter(Boolean).length >= Math.ceil(STAGES[t.kind].length / 2);

export function Trial({ project, node, runner, complete, auto, paused }: ModuleProps) {
  const trial = project.trials[node.content!];
  const T = project.game.trials, stages = STAGES[trial.kind];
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
  useAfter(t, INTRO_MS, auto && step === -1, begin);
  useAfter(t, OUTRO_MS, auto && step >= stages.length, end);
  usePad((b, down) => { if (down && b === 'a' && (step === -1 || step >= stages.length)) { act(); return true; } });
  usePad((_, down) => { if (down) join(); }, 1);
  useKey((e) => { if ((e.key === 'Enter' || e.key === ' ') && (step === -1 || step >= stages.length)) { e.preventDefault(); act(); } else if (e.key.toLowerCase() === 'k' && !e.repeat) join(); });
  const slotMs = Math.max(4000, (node.targetDurationSec * 1000 - INTRO_MS - OUTRO_MS) / stages.length);
  const Current = stages[step];
  return (
    <Stage project={project} layoutId={node.layout}>
      <div className={`trial topic-${trial.topic} kind-${trial.kind}`} data-testid="trial" data-step={step} data-pad="keys">
        {step === -1 && (
          <div className="versus" onClick={begin} data-testid="trial-intro">
            <div className="vs-side a"><Dressed fig={figureOf(project, game.wear, me)} /><b>{me?.name}</b></div>
            <div className="vs-mid"><small>{T.topics[trial.topic]}</small><h1>{trial.title}</h1><strong>{T.labels.versus}</strong>{trial.intro && <p>«{trial.intro}»</p>}
              <button className="btn" data-testid="trial-start"><Glyph pad="a" kbd="Invio" />{T.labels.start}</button>
              {canLive && <div className={`live-join ${live ? 'on' : ''}`} data-testid="trial-live" data-live={live} onClick={(e) => { e.stopPropagation(); join(); }}>{live ? <><i>●</i> {T.labels.liveOn}: {who?.name} · {T.labels.liveP2}</> : <>{T.labels.liveJoin} <span>{T.labels.liveKey}</span></>}</div>}</div>
            <div className={`vs-side b ${live ? 'live' : ''}`}>{pose(who, trial.challengerPose) && <img src={pose(who, trial.challengerPose)} alt="" />}<b>{who?.name}</b></div>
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
              <button className="btn" onClick={end} data-testid="trial-continue"><Glyph pad="a" kbd="Invio" />{T.labels.next}</button></div>
          </div>
        )}
      </div>
    </Stage>
  );
}
