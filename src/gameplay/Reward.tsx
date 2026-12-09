import { useEffect } from 'react';
import type { Effect, Project } from '../../schemas';
import { Stage } from '../render/Stage';
import { assetUrl } from '../render/theme';
import type { ModuleProps } from './types';
import { useKey } from './useKey';
import { sfx } from '../ui/sfx';
import { useAfter, useClock } from './useClock';

export const describeEffect = (p: Project, e: Effect): string => {
  switch (e.type) {
    case 'addCredits': return `${e.amount > 0 ? '+' : ''}${e.amount} crediti`;
    case 'addXp': return `${e.amount > 0 ? '+' : ''}${e.amount} XP`;
    case 'addItem': return `Ottieni: ${p.items[e.item]?.name ?? e.item}`;
    case 'removeItem': return `Perdi: ${p.items[e.item]?.name ?? e.item}`;
    case 'completeMission': return `Missione completata: ${p.game.missions.find((m) => m.id === e.mission)?.title ?? e.mission}`;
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
      <div className="panel reward">
        {reward.image && <img className="pop" src={assetUrl(project, reward.image)} alt="" />}
        <h2>{reward.title}</h2><p>{reward.text}</p>
        <ul>{reward.effects.map((e, i) => { const s = describeEffect(project, e); return s && <li key={i}>{s}</li>; })}</ul>
        <button className="btn" onClick={done} data-testid="reward-continue">Avanti ▸</button>
      </div>
    </Stage>
  );
}
