/** Giro di domande da quiz televisivo: una domanda alla volta, quattro risposte sui quattro pulsanti, tempo che scorre, serie di risposte giuste. */
import { useMemo, useState } from 'react';
import type { Trial } from '../../../schemas';
import { Glyph, fill, fillNodes, usePad, type PadButton } from '../../ui/pad';
import { sfx } from '../../ui/sfx';
import { useAfter, useClock } from '../useClock';
import { useKey } from '../useKey';
import type { StageProps } from './types';
import { Slot, slotsOf } from '../../render/slots';

/** Disposizione come sul joypad: X e Y sopra, A e B sotto. */
export const SLOTS: PadButton[] = ['x', 'y', 'a', 'b'];

export function pickQuestions(trial: Trial, seed: number) {
  const all = [...trial.questions];
  if (trial.shuffle) { let s = seed * 9301 + 49297; for (let i = all.length - 1; i > 0; i--) { s = (s * 233280 + 49297) % 2147483647; const j = s % (i + 1); [all[i], all[j]] = [all[j], all[i]]; } }
  return all.slice(0, Math.min(trial.ask, all.length));
}

/** Tasti dello sfidante in sala quando non ha un joypad: 7 8 9 0, nell'ordine delle risposte. */
const KEYS2 = ['7', '8', '9', '0'];
/** Sfida dal vivo: vince chi ne indovina di più; a pari merito decide la soglia della prova. */
export const duelWon = (right: number, right2: number, passAt: number) => right > right2 || (right === right2 && right >= passAt);

export function Questions({ project, trial, auto, paused, seed, slotMs, live, finish }: StageProps) {
  const T = project.game.trials.labels;
  const list = useMemo(() => pickQuestions(trial, seed), [trial, seed]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string>(); // id della risposta, oppure '@tempo'
  const [picked2, setPicked2] = useState<string>(); // lo sfidante in sala
  const [right, setRight] = useState(0), [right2, setRight2] = useState(0);
  const [streak, setStreak] = useState(0);
  const q = list[i]; const limit = trial.secondsPerQuestion * 1000;
  const shown = !!picked && (!live || !!picked2); // dal vivo la risposta giusta si scopre quando hanno risposto tutti e due
  const t = useClock(paused, `${i}:${shown}`);
  const correct = q.options.find((o) => o.correct)!;
  const who = trial.challenger ? project.characters[trial.challenger] : undefined, me = trial.player ? project.characters[trial.player] : undefined;

  const answer = (id: string, player = 0) => {
    if (player ? picked2 || !live : picked) return;
    const ok = id === correct.id;
    if (player) { setPicked2(id); setRight2((n) => n + (ok ? 1 : 0)); if (picked) sfx(picked === correct.id || ok ? 'ok' : 'ko'); else sfx('click'); return; }
    setPicked(id); setRight((n) => n + (ok ? 1 : 0)); setStreak((n) => (ok ? n + 1 : 0));
    if (!live || picked2) sfx(ok || picked2 === correct.id ? 'ok' : 'ko'); else sfx('click');
  };
  const next = () => {
    if (!shown) return;
    if (i + 1 < list.length) { setI(i + 1); setPicked(undefined); setPicked2(undefined); }
    else finish(live ? duelWon(right, right2, trial.passAt) : right >= trial.passAt, live ? fill(T.tally, { a: right, b: right2 }) : fill(T.scoreOf, { n: right, totale: list.length, testo: T.score }));
  };
  useAfter(t, limit, !shown, () => { answer('@tempo'); answer('@tempo', 1); });
  // In Autoplay risponde da solo e passa oltre, restando nei tempi della scena.
  useAfter(t, Math.min(limit, slotMs / list.length) * 0.45, auto && !picked, () => answer(correct.id));
  useAfter(t, Math.min(limit, slotMs / list.length) * 0.5, auto && shown, next);
  usePad((b, down) => { if (!down) return; const k = SLOTS.indexOf(b); if (!picked && k >= 0 && k < q.options.length) { answer(q.options[k].id); return true; } if (shown && b === 'a') { next(); return true; } });
  usePad((b, down) => { if (!down || !live) return; const k = SLOTS.indexOf(b); if (k >= 0 && k < q.options.length) answer(q.options[k].id, 1); }, 1);
  useKey((e) => { const n = Number(e.key), k2 = KEYS2.indexOf(e.key); if (live && k2 >= 0 && k2 < q.options.length && !e.repeat) answer(q.options[k2].id, 1); else if (!picked && n >= 1 && n <= q.options.length && !(live && n > 4)) answer(q.options[n - 1].id); else if (shown && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); next(); } });

  const left = shown ? 0 : Math.max(0, 1 - t / limit);
  const Q = slotsOf(project, 'questions');
  return (
    <div className={`quizshow ${live ? 'duel' : ''} ${Q ? 'templated' : ''}`} data-testid="trial-questions">
      <Slot at={Q?.intestazione}><header>
        <span className="count">{fillNodes(T.count, { testo: T.question, n: <b>{i + 1}</b>, totale: list.length })}</span>
        <div className="dots">{list.map((x, k) => <i key={x.id} className={k < i ? 'done' : k === i ? 'now' : ''} />)}</div>
        {!live && streak >= 2 && <span className="streak" key={streak}>{streak} {T.streak}</span>}
        {live ? <span className="tally two" data-testid="trial-score"><b className={picked ? 'in' : ''}>{me?.name ?? T.liveP1} {right}</b><i>{T.dash}</i><b className={`p2 ${picked2 ? 'in' : ''}`}>{right2} {who?.name ?? T.liveP2}</b></span>
          : <span className="tally" data-testid="trial-score">{right} {T.score}</span>}
      </header></Slot>
      <Slot at={Q?.tempo}><div className={`timer ${left < 0.3 && !shown ? 'hurry' : ''}`}><i style={{ transform: `scaleX(${left})` }} /></div></Slot>
      <Slot at={Q?.domanda}><h2 key={q.id} data-testid="trial-question">{q.text}</h2></Slot>
      <Slot at={Q?.risposte}><div className={`answers n${q.options.length}`}>
        {q.options.map((o, k) => (
          <button key={o.id} disabled={!!picked} data-testid={`answer-${o.id}`} onClick={() => answer(o.id)}
            className={`answer slot-${SLOTS[k]} ${shown ? (o.correct ? 'ok' : picked === o.id || picked2 === o.id ? 'ko' : 'out') : ''}`}>
            <Glyph pad={SLOTS[k]} kbd={k + 1} /><span>{o.text}</span>
            {live && <small className="keys2"><Glyph pad={SLOTS[k]} kbd={KEYS2[k]} player={1} /></small>}
            {live && shown && (picked === o.id || picked2 === o.id) && <em className="who">{picked === o.id && <b>{me?.name ?? T.liveP1}</b>}{picked2 === o.id && <b className="p2">{who?.name ?? T.liveP2}</b>}</em>}
          </button>
        ))}
      </div></Slot>
      {shown && (
        <Slot at={Q?.verdetto}><div className={`verdict ${picked === correct.id ? 'ok' : 'ko'}`} data-testid="trial-verdict">
          <b>{picked === '@tempo' ? T.timeUp : picked === correct.id ? T.right : T.wrong}</b>
          <span>{q.explain}</span>
          <button className="btn" onClick={next} data-testid="trial-next"><Glyph pad="a" kbd={project.game.ui.pad.enter} />{T.next}</button>
        </div></Slot>
      )}
    </div>
  );
}
