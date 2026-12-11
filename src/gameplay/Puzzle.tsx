/** Puzzle: ordinare, associare, selezionare. L'errore non blocca: si prosegue senza premio. */
import { useState } from 'react';
import type { Puzzle as PuzzleDoc } from '../../schemas';
import { Stage } from '../render/Stage';
import { sfx } from '../ui/sfx';
import type { ModuleProps } from './types';
import { useAfter, useClock } from './useClock';
import { useKey } from './useKey';
import { Glyph, usePad } from '../ui/pad';

/** Mescolata deterministica: stessa disposizione a ogni partita, mai già risolta. */
export function shuffled<T extends { id: string }>(items: T[]): T[] {
  const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const out = [...items].sort((a, b) => hash(a.id) - hash(b.id));
  return out.every((x, i) => x === items[i]) ? [...out.slice(1), out[0]] : out;
}
export function isSolved(p: PuzzleDoc, order: string[], pairs: Record<string, string>, picked: string[]) {
  if (p.kind === 'order') return order.join() === p.items.map((i) => i.id).join();
  if (p.kind === 'match') return p.items.every((i) => pairs[i.id] === i.id);
  return p.items.every((i) => i.correct === picked.includes(i.id));
}

export function Puzzle({ project, node, complete, auto, paused }: ModuleProps) {
  const puzzle = project.puzzles[node.content!];
  const U = project.game.ui, T = U.puzzle;
  const [order, setOrder] = useState(() => shuffled(puzzle.items).map((i) => i.id));
  const [pairs, setPairs] = useState<Record<string, string>>({}); // sinistra → id dell'elemento a destra
  const [picked, setPicked] = useState<string[]>([]);
  const [hand, setHand] = useState<string>();
  const [result, setResult] = useState<boolean>();
  const rights = useState(() => shuffled([...puzzle.items].reverse()))[0];
  const byId = (id: string) => puzzle.items.find((i) => i.id === id)!;
  const ready = puzzle.kind !== 'match' || Object.keys(pairs).length === puzzle.items.length;

  const confirm = (o = order, pr = pairs, pk = picked) => { const ok = isSolved(puzzle, o, pr, pk); setResult(ok); sfx(ok ? 'ok' : 'ko'); };
  const done = () => complete(result ? 'solved' : 'failed', result ? puzzle.rewardEffects : []);
  const tap = (id: string) => {
    if (result !== undefined) return; sfx('click');
    if (puzzle.kind === 'select') return setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
    if (puzzle.kind === 'order') { // tocca due elementi per scambiarli
      if (!hand) return setHand(id);
      const o = [...order]; const a = o.indexOf(hand), b = o.indexOf(id); [o[a], o[b]] = [o[b], o[a]]; setOrder(o); return setHand(undefined);
    }
    setHand(id);
  };
  const tapRight = (id: string) => { if (result !== undefined || !hand) return; sfx('click'); setPairs({ ...Object.fromEntries(Object.entries(pairs).filter(([, r]) => r !== id)), [hand]: id }); setHand(undefined); };

  const t = useClock(paused, 'puzzle');
  useAfter(t, node.targetDurationSec * 500, auto && result === undefined, () => {
    const o = puzzle.items.map((i) => i.id), pr = Object.fromEntries(o.map((id) => [id, id])), pk = puzzle.items.filter((i) => i.correct).map((i) => i.id);
    setOrder(o); setPairs(pr); setPicked(pk); confirm(o, pr, pk);
  });
  useAfter(t, node.targetDurationSec * 1000, auto, done);
  useKey((e) => { if (e.key === 'Enter') { e.preventDefault(); result === undefined ? ready && confirm() : done(); } });

  usePad((b, down) => { if (down && b === 'y') { result === undefined ? ready && confirm() : done(); return true; } });
  const left = puzzle.kind === 'order' ? order.map(byId) : puzzle.items;
  return (
    <Stage project={project} layoutId={node.layout}>
      <div className={`panel puzzle ${puzzle.kind}`} data-testid="puzzle" data-pad="focus">
        <h2>{puzzle.prompt}</h2>
        <div className="puzzle-board">
          <div className="puzzle-col">
            {left.map((it, i) => (
              <button key={it.id} data-testid={`puzzle-item-${it.id}`} disabled={result !== undefined} onClick={() => tap(it.id)}
                className={`tile ${hand === it.id ? 'held' : ''} ${picked.includes(it.id) ? 'picked' : ''} ${pairs[it.id] ? 'paired' : ''}`}>
                {puzzle.kind === 'order' && <kbd>{i + 1}</kbd>}
                {puzzle.kind === 'match' && <kbd>{pairs[it.id] ? rights.findIndex((r) => r.id === pairs[it.id]) + 1 : T.unpaired}</kbd>}
                {it.text}
              </button>
            ))}
          </div>
          {puzzle.kind === 'match' && (
            <div className="puzzle-col">
              {rights.map((it, i) => (
                <button key={it.id} data-testid={`puzzle-right-${it.id}`} disabled={result !== undefined} onClick={() => tapRight(it.id)} className={`tile right ${Object.values(pairs).includes(it.id) ? 'paired' : ''}`}><kbd>{i + 1}</kbd>{it.match}</button>
              ))}
            </div>
          )}
        </div>
        {result === undefined
          ? <div className="feedback"><span className="muted">{puzzle.kind === 'order' ? T.orderHint : puzzle.kind === 'match' ? T.matchHint : T.selectHint}</span><button className="btn" disabled={!ready} onClick={() => confirm()} data-testid="puzzle-confirm"><Glyph pad="y" kbd={U.pad.enter} />{U.common.confirm}</button></div>
          : <div className={`feedback ${result ? 'ok' : 'ko'}`}><span data-testid="puzzle-feedback">{result ? puzzle.successFeedback : puzzle.failFeedback}</span><button className="btn" onClick={done} data-testid="puzzle-continue"><Glyph pad="y" kbd={U.pad.enter} />{U.common.next}</button></div>}
      </div>
    </Stage>
  );
}
