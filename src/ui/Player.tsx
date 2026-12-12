/** Host del gioco: sceglie il modulo per la scena corrente e offre la regia. */
import { Fragment, useEffect, useMemo, useState, type ComponentType } from 'react';
import { fill, startPad } from './pad';
import { useStore } from 'zustand';
import type { NodeType, Project } from '../../schemas';
import { musicOf, PUBLIC_COPY, radioMusic } from '../engine/radio';
import { StoryRunner, type Mode } from '../engine/runner';
import { time } from '../engine/time';
import { carScore, type GameState } from '../engine/state';
import { Cutscene } from '../gameplay/Cutscene';
import { Dialogue } from '../gameplay/Dialogue';
import { Choice } from '../gameplay/Choice';
import { Drive } from '../gameplay/Drive';
import { Radio } from '../gameplay/Radio';
import { Gallery } from '../gameplay/Gallery';
import { Puzzle } from '../gameplay/Puzzle';
import { Quiz } from '../gameplay/Quiz';
import { Reward } from '../gameplay/Reward';
import { Shop } from '../gameplay/Shop';
import { Trial } from '../gameplay/Trial';
import type { ModuleProps } from '../gameplay/types';
import { useAfter, useClock } from '../gameplay/useClock';
import { FitBox, Stage } from '../render/Stage';
import { uiPlace } from '../render/slots';
import { Director } from './Director';
import { duckMusic, setLevels, setMusic, setMuted, sfx } from './audio';
import { assetUrl } from '../render/theme';
import { restoreLocalRadio, useLocalRadio } from './localRadio';

/** Registro dei moduli: un tipo di scena = un componente. */
export const MODULES: Record<Exclude<NodeType, 'end'>, ComponentType<ModuleProps>> = {
  cutscene: Cutscene, radio: Radio, drive: Drive, dialogue: Dialogue, quiz: Quiz, puzzle: Puzzle, choice: Choice, shop: Shop, reward: Reward, gallery: Gallery, trial: Trial,
};

function Scene({ runner }: { runner: StoryRunner }) {
  const s = useStore(runner.store);
  const node = runner.node; const project = runner.project;
  if (!node) return <div className="panel">{fill(project.game.ui.player.missing, { scena: s.game.currentNode })}</div>;
  if (s.ended || node.type === 'end') return (
    <Stage project={project} layoutId={node.layout}>
      <div className="end-actions" style={uiPlace(project, 'ricomincia', 'end')}><button className="btn" data-testid="restart" onClick={() => runner.restartGame()}>{project.game.ui.player.restart}</button></div>
    </Stage>
  );
  const Module = MODULES[node.type];
  const visit = s.game.visit;
  const complete: ModuleProps['complete'] = (outcome, effects) => { if (runner.state.game.visit === visit && !runner.state.ended) runner.complete(outcome, effects); };
  return (
    <Fragment key={`${node.id}#${visit}`}>
      <Module project={project} node={node} runner={runner} complete={complete} auto={s.mode === 'autoplay'} paused={s.paused} autopilot={s.autopilot} muted={s.muted} />
      {node.timeoutSec !== undefined && s.mode !== 'play' && node.type !== 'radio' && <Timeout ms={node.timeoutSec * 1000} paused={s.paused} fire={() => complete(node.fallback)} />}
    </Fragment>
  );
}

/** Timeout di sicurezza (Show e Autoplay): una scena interattiva non può bloccare la presentazione. */
function Timeout({ ms, paused, fire }: { ms: number; paused: boolean; fire: () => void }) {
  useAfter(useClock(paused, 'timeout'), ms, true, fire);
  return null;
}

function Hud({ runner }: { runner: StoryRunner }) {
  const g = useStore(runner.store, (s) => s.game);
  if (runner.node?.type === 'radio' || runner.node?.hideHud) return null;
  const mission = runner.project.game.missions.find((m) => m.id === runner.node?.mission);
  const items = Object.values(g.inventory).reduce((a, b) => a + b, 0);
  const p = runner.project, T = p.game.ui.player, score = carScore(p, g), homes = Object.keys(g.inventory).filter((id) => p.items[id]?.kind === 'casa');
  return (
    <div className="hud" data-testid="hud" style={uiPlace(p, 'barra')}>
      {mission && <span className="chip mission">{mission.title}</span>}
      <span className="chip pips" title={T.missions}>{runner.project.game.missions.map((m) => <i key={m.id} className={g.completedMissions.includes(m.id) ? 'done' : m.id === mission?.id ? 'now' : ''} />)}</span>
      <span className="chip" data-testid="hud-credits">{fill(T.credits, { n: g.credits })}</span>
      <span className="chip">{fill(T.xp, { n: g.xp })}</span>
      <span className="chip">{fill(T.bag, { n: items })}</span>
      {score !== 0 && <span className="chip" data-testid="hud-car">{p.game.garage.score} {score}</span>}
      {homes.map((id) => <span key={id} className="chip home" data-testid="hud-home">{fill(T.home, { nome: p.items[id].name })}</span>)}
    </div>
  );
}

/** Cartello d'ingresso in missione: compare quando cambia la missione, non blocca il gioco. */
function MissionBanner({ runner }: { runner: StoryRunner }) {
  const id = useStore(runner.store, (s) => (s.ended ? undefined : runner.project.nodes[s.game.currentNode]?.mission));
  const missions = runner.project.game.missions; const i = missions.findIndex((m) => m.id === id);
  useEffect(() => { if (i >= 0) sfx('whoosh'); }, [i]);
  if (i < 0) return null; const m = missions[i];
  return (
    <div className="mission-banner" key={m.id} data-testid="mission-banner">
      <small>{fill(runner.project.game.ui.player.mission, { n: i + 1, totale: missions.length })}</small><b>{m.title}</b>{m.subtitle && <span>{m.subtitle}</span>}
    </div>
  );
}

/** Colonna sonora: la musica la decide la scena (o il suo tipo), i volumi il gioco. Tutto nei contenuti. */
function Soundtrack({ runner }: { runner: StoryRunner }) {
  const s = useStore(runner.store);
  const project = runner.project; const a = project.game.audio; const node = runner.node;
  const sceneMusic = s.ended ? a.scenes.end : node ? node.music ?? a.scenes[node.type] : undefined;
  const id = !s.ended && node && (node.type === 'drive' || node.type === 'radio') ? radioMusic(project, node, s.game.radio) : sceneMusic;
  useEffect(() => setLevels(a.musicVolume, a.sfxVolume), [a.musicVolume, a.sfxVolume]);
  useEffect(() => setMuted(s.muted), [s.muted]);
  useEffect(() => duckMusic(s.paused), [s.paused]);
  const localUrl = useLocalRadio(state => id ? state.sources[id] : undefined);
  const isRadio = node?.type === 'drive' || node?.type === 'radio';
  useEffect(() => { void restoreLocalRadio(); }, []);
  useEffect(() => {
    const requested = id ? project.music[id] : undefined;
    if (PUBLIC_COPY && isRadio && requested?.localOnly) {
      setMusic(localUrl ? requested : undefined, localUrl);
      return;
    }
    const music = musicOf(project, id);
    setMusic(music, assetUrl(project, music?.asset));
  }, [id, project, isRadio, localUrl]);
  useEffect(() => () => setMusic(undefined), []);
  return null;
}

/** Sipario: una fascia attraversa lo schermo quando cambia l'ambientazione (non a ogni scena dello stesso luogo). */
function Curtain({ runner }: { runner: StoryRunner }) {
  const place = useStore(runner.store, (s) => { const n = runner.project.nodes[s.game.currentNode]; return s.ended ? 'fine' : n?.layout?.replace(/-chiusura$/, '') ?? n?.id; });
  const first = useMemo(() => place, []);
  return place === first ? null : <div className="curtain" key={place} aria-hidden />;
}

export type PlayerProps = { project: Project; mode?: Mode; from?: string; state?: GameState; persist?: boolean; director?: boolean };

export function Player({ project, mode = 'play', from, state, persist = false, director = true }: PlayerProps) {
  const runner = useMemo(() => new StoryRunner(project, { mode, from, state, persist }), [project, mode, from, state]);
  const [, force] = useState(0);
  useEffect(() => startPad(), []);
  useEffect(() => {
    (window as any).__runner = runner; // usato dai test e2e e dal debug
    // Lo schermo non deve spegnersi durante la presentazione.
    const awake = () => { if (document.visibilityState === 'visible') (navigator as any).wakeLock?.request('screen').catch(() => {}); };
    awake(); document.addEventListener('visibilitychange', awake);
    const iv = setInterval(() => runner.tick(0.25 * time.scale), 250);
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', awake); };
  }, [runner]);
  useEffect(() => runner.store.subscribe((s, prev) => { if (s.ended !== prev.ended) force((n) => n + 1); }), [runner]);
  return (
    <FitBox project={project}>
      <Scene runner={runner} />
      <Curtain runner={runner} />
      <MissionBanner runner={runner} />
      <Soundtrack runner={runner} />
      <Hud runner={runner} />
      {director && <Director runner={runner} />}
    </FitBox>
  );
}
