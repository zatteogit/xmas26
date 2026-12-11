import { useEffect, useState } from 'react';
import { Stage } from '../render/Stage';
import type { ModuleProps } from './types';
import { useKey } from './useKey';
import { sfx } from '../ui/sfx';
import { useAfter, useClock } from './useClock';
import { Glyph, usePad } from '../ui/pad';
import { SLOTS } from './trial/Questions';

export function Quiz({ project, node, complete, auto, paused }: ModuleProps) {
  const quiz = project.quizzes[node.content!];
  const [picked, setPickedRaw] = useState<string>();
  const setPicked = (id?: string) => { setPickedRaw(id); const o = quiz.options.find((x) => x.id === id); if (o) sfx(o.correct ? 'ok' : 'ko'); };
  const option = quiz.options.find((o) => o.id === picked);
  // L'errore è comico e non blocca: si va avanti comunque, senza premio.
  const done = () => option && complete(option.correct ? 'correct' : 'wrong', option.correct ? quiz.rewardEffects : []);
  const t = useClock(paused, picked ?? 'q');
  const half = node.targetDurationSec * 500;
  useAfter(t, half, auto && !picked, () => setPicked(quiz.options.find((o) => o.correct)?.id));
  useAfter(picked ? t : 0, half, auto && !!picked, done);
  useKey((e) => {
      const n = Number(e.key);
      if (!picked && n >= 1 && n <= quiz.options.length) setPicked(quiz.options[n - 1].id);
      else if (picked && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); done(); }
    });
  usePad((b, down) => { if (!down) return; const k = SLOTS.indexOf(b); if (!picked && k >= 0 && k < quiz.options.length) { setPicked(quiz.options[k].id); return true; } if (picked && b === 'a') { done(); return true; } });
  return (
    <Stage project={project} layoutId={node.layout}>
      <div className="panel quiz">
        <h2 data-testid="quiz-question">{quiz.question}</h2>
        <div className="options">
          {quiz.options.map((o, i) => (
            <button key={o.id} disabled={!!picked} data-testid={`quiz-${o.id}`} onClick={() => setPicked(o.id)}
              className={`option ${picked === o.id ? (o.correct ? 'ok' : 'ko') : ''} ${picked && o.correct ? 'reveal' : ''}`}>
              <Glyph pad={SLOTS[i]} kbd={i + 1} />{o.text}
            </button>
          ))}
        </div>
        {option && <div className={`feedback ${option.correct ? 'ok' : 'ko'}`}><span>{option.feedback}</span><button className="btn" onClick={done} data-testid="quiz-continue"><Glyph pad="a" kbd={project.game.ui.pad.enter} />{project.game.ui.common.next}</button></div>}
      </div>
    </Stage>
  );
}
