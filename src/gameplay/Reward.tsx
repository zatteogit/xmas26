import { useEffect } from 'react';
import type { Effect, Project } from '../../schemas';
import { Stage } from '../render/Stage';
import { uiPlace } from '../render/slots';
import { assetUrl } from '../render/theme';
import type { ModuleProps } from './types';
import { useKey } from './useKey';
import { Glyph, fill } from '../ui/pad';
import { sfx } from '../ui/sfx';
import { useAfter, useClock } from './useClock';

export const describeEffect = (p: Project, e: Effect): string => {
  const T = p.game.ui.reward;
  const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`, item = (id: string) => ({ oggetto: p.items[id]?.name ?? id });
  switch (e.type) {
    case 'addCredits': return fill(T.credits, { n: signed(e.amount) });
    case 'addXp': return fill(T.xp, { n: signed(e.amount) });
    case 'addItem': return fill(T.addItem, item(e.item));
    case 'removeItem': return fill(T.removeItem, item(e.item));
    case 'installPart': return fill(T.installPart, item(e.item));
    case 'unwear': return fill(T.unwear, item(e.item));
    case 'wear': return fill(T.wear, item(e.item));
    case 'completeMission': return fill(T.mission, { missione: p.game.missions.find((m) => m.id === e.mission)?.title ?? e.mission });
    case 'setFlag': return '';
  }
};

export function Reward({ project, node, complete, auto, paused }: ModuleProps) {
  const reward = project.rewards[node.content!];
  const done = () => complete(undefined, reward.effects);
  useEffect(() => { if (!paused) sfx('reward'); }, []);
  const t = useClock(paused, 'reward');
  useAfter(t, node.targetDurationSec * 1000, auto, done);
  useKey((e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); done(); } });
  return (
    <Stage project={project} layoutId={node.layout}>
      <div className="confetti" aria-hidden>{Array.from({ length: 36 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.12}s`, background: `var(--c-${['accent', 'accent2', 'ok', 'text'][i % 4]})`, rotate: `${i * 47}deg` }} />)}</div>
      <div className="panel reward" style={uiPlace(project, 'premio')}>
        {reward.image && <img className="pop" src={assetUrl(project, reward.image)} alt="" />}
        <h2>{reward.title}</h2><p>{reward.text}</p>
        <ul>{reward.effects.map((e, i) => { const s = describeEffect(project, e); return s && <li key={i}>{s}</li>; })}</ul>
        <button className="btn" onClick={done} data-testid="reward-continue"><Glyph pad="a" kbd={project.game.ui.pad.enter} />{project.game.ui.common.next}</button>
      </div>
    </Stage>
  );
}
