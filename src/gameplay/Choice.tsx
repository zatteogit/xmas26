/** Scelta: ogni opzione è un outcome. Nessuna è «sbagliata»: cambiano reazione, effetti ed eventuale diramazione. */
import { useState } from 'react';
import { Stage } from '../render/Stage';
import { assetUrl } from '../render/theme';
import { sfx } from '../ui/sfx';
import type { ModuleProps } from './types';
import { useAfter, useClock } from './useClock';
import { useKey } from './useKey';

export function Choice({ project, node, runner, complete, auto, paused }: ModuleProps) {
  const choice = project.choices[node.content!];
  const [picked, setPicked] = useState<string>();
  const option = choice.options.find((o) => o.id === picked);
  const pick = (id: string) => { if (!picked) { sfx('click'); setPicked(id); runner.choose(choice.id, id); } };
  const done = () => option && complete(option.id, option.effects);
  const t = useClock(paused, picked ?? 'c');
  const half = node.targetDurationSec * 500;
  useAfter(t, half, auto && !picked, () => pick(choice.options[0].id));
  useAfter(picked ? t : 0, half, auto && !!picked, done);
  useKey((e) => {
    const n = Number(e.key);
    if (!picked && n >= 1 && n <= choice.options.length) pick(choice.options[n - 1].id);
    else if (picked && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); done(); }
  });
  const speaker = choice.speaker ? project.characters[choice.speaker] : undefined;
  return (
    <Stage project={project} layoutId={node.layout}>
      <div className="panel choice" data-testid="choice">
        <header>{speaker && <img className="portrait" src={assetUrl(project, speaker.avatar)} alt="" />}<h2>{choice.prompt}</h2></header>
        <div className="options">
          {choice.options.map((o, i) => <button key={o.id} disabled={!!picked} className={`option ${picked === o.id ? 'ok' : ''}`} onClick={() => pick(o.id)} data-testid={`choice-${o.id}`}><kbd>{i + 1}</kbd>{o.text}</button>)}
        </div>
        {option && <div className="feedback"><span data-testid="choice-reply">{option.reply}</span><button className="btn" onClick={done} data-testid="choice-continue">Avanti ▸</button></div>}
      </div>
    </Stage>
  );
}
