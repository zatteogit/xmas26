/** Giro di domande da quiz televisivo: una domanda alla volta, quattro risposte sui quattro pulsanti, tempo che scorre, serie di risposte giuste. */
import { useMemo, useState } from 'react';
import type { Trial } from '../../../schemas';
import { Glyph, usePad, type PadButton } from '../../ui/pad';
import { sfx } from '../../ui/sfx';
import { useAfter, useClock } from '../useClock';
import { useKey } from '../useKey';
import type { StageProps } from './types';

/** Disposizione come sul joypad: X e Y sopra, A e B sotto. */
export const SLOTS: PadButton[] = ['x', 'y', 'a', 'b'];

export function pickQuestions(trial: Trial, seed: number) {
  const all = [...trial.questions];
  if (trial.shuffle) { let s = seed * 9301 + 49297; for (let i = all.length - 1; i > 0; i--) { s = (s * 233280 + 49297) % 2147483647; const j = s % (i + 1); [all[i], all[j]] = [all[j], all[i]]; } }
  return all.slice(0, Math.min(trial.ask, all.length));
}

export function Questions({ project, trial, auto, paused, seed, slotMs, finish }: StageProps) {
  const T = project.game.trials.labels;
  const list = useMemo(() => pickQuestions(trial, seed), [trial, seed]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string>(); // id della risposta, oppure '@tempo'
  const [right, setRight] = useState(0);
  const [streak, setStreak] = useState(0);
  const q = list[i]; const limit = trial.secondsPerQuestion * 1000;
  const t = useClock(paused, `${i}:${picked ?? ''}`);
  const correct = q.options.find((o) => o.correct)!;

  const answer = (id: string) => {
    if (picked) return;
    const ok = id === correct.id; setPicked(id); sfx(ok ? 'ok' : 'ko');
    setRight((n) => n + (ok ? 1 : 0)); setStreak((n) => (ok ? n + 1 : 0));
  };
  const next = () => {
    if (!picked) return;
    if (i + 1 < list.length) { setI(i + 1); setPicked(undefined); }
    else finish(right >= trial.passAt, `${right}/${list.length} ${T.score}`);
  };
  useAfter(t, limit, !picked, () => answer('@tempo'));
  // In Autoplay risponde da solo e passa oltre, restando nei tempi della scena.
  useAfter(t, Math.min(limit, slotMs / list.length) * 0.45, auto && !picked, () => answer(correct.id));
  useAfter(t, Math.min(limit, slotMs / list.length) * 0.5, auto && !!picked, next);
  usePad((b, down) => { if (!down) return; const k = SLOTS.indexOf(b); if (!picked && k >= 0 && k < q.options.length) { answer(q.options[k].id); return true; } if (picked && b === 'a') { next(); return true; } });
  useKey((e) => { const n = Number(e.key); if (!picked && n >= 1 && n <= q.options.length) answer(q.options[n - 1].id); else if (picked && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); next(); } });

  const left = picked ? 0 : Math.max(0, 1 - t / limit);
  return (
    <div className="quizshow" data-testid="trial-questions">
      <header>
        <span className="count">{T.question} <b>{i + 1}</b>/{list.length}</span>
        <div className="dots">{list.map((x, k) => <i key={x.id} className={k < i ? 'done' : k === i ? 'now' : ''} />)}</div>
        {streak >= 2 && <span className="streak" key={streak}>{streak} {T.streak}</span>}
        <span className="tally" data-testid="trial-score">{right} {T.score}</span>
      </header>
      <div className={`timer ${left < 0.3 && !picked ? 'hurry' : ''}`}><i style={{ transform: `scaleX(${left})` }} /></div>
      <h2 key={q.id} data-testid="trial-question">{q.text}</h2>
      <div className={`answers n${q.options.length}`}>
        {q.options.map((o, k) => (
          <button key={o.id} disabled={!!picked} data-testid={`answer-${o.id}`} onClick={() => answer(o.id)}
            className={`answer slot-${SLOTS[k]} ${picked ? (o.correct ? 'ok' : picked === o.id ? 'ko' : 'out') : ''}`}>
            <Glyph pad={SLOTS[k]} kbd={k + 1} /><span>{o.text}</span>
          </button>
        ))}
      </div>
      {picked && (
        <div className={`verdict ${picked === correct.id ? 'ok' : 'ko'}`} data-testid="trial-verdict">
          <b>{picked === '@tempo' ? T.timeUp : picked === correct.id ? T.right : T.wrong}</b>
          <span>{q.explain}</span>
          <button className="btn" onClick={next} data-testid="trial-next"><Glyph pad="a" kbd="Invio" />{T.next}</button>
        </div>
      )}
    </div>
  );
}
