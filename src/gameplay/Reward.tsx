import { useEffect } from 'react';
import type { Effect, Project } from '../../schemas';
import { Stage } from '../render/Stage';
import { assetUrl } from '../render/theme';
import type { ModuleProps } from './types';
import { useKey } from './useKey';
import { Glyph } from '../ui/pad';
import { sfx } from '../ui/sfx';
import { useAfter, useClock } from './useClock';

export const describeEffect = (p: Project, e: Effect): string => {
  switch (e.type) {
    case 'addCredits': return `${e.amount > 0 ? '+' : ''}${e.amount} crediti`;
    case 'addXp': return `${e.amount > 0 ? '+' : ''}${e.amount} XP`;
    case 'addItem': return `Ottieni: ${p.items[e.item]?.name ?? e.item}`;
    case 'removeItem': return `Perdi: ${p.items[e.item]?.name ?? e.item}`;
    case 'installPart': return `Montato: ${p.items[e.item]?.name ?? e.item}`;
    case 'unwear': return `Tolto: ${p.items[e.item]?.name ?? e.item}`;
    case 'wear': return `Addosso: ${p.items[e.item]?.name ?? e.item}`;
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
      <div className="confetti" aria-hidden>{Array.from({ length: 36 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.12}s`, background: `var(--c-${['accent', 'accent2', 'ok', 'text'][i % 4]})`, rotate: `${i * 47}deg` }} />)}</div>
      <div className="panel reward">
        {reward.image && <img className="pop" src={assetUrl(project, reward.image)} alt="" />}
        <h2>{reward.title}</h2><p>{reward.text}</p>
        <ul>{reward.effects.map((e, i) => { const s = describeEffect(project, e); return s && <li key={i}>{s}</li>; })}</ul>
        <button className="btn" onClick={done} data-testid="reward-continue"><Glyph pad="a" kbd="Invio" />Avanti</button>
      </div>
    </Stage>
  );
}
