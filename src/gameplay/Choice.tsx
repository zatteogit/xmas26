/** Scelta: ogni opzione è un outcome. Nessuna è «sbagliata»: cambiano reazione, effetti ed eventuale diramazione.
 *  Usa lo stesso palco dei dialoghi: chi chiede è in scena, le risposte sono un elenco col cursore. */
import { useMemo } from 'react';
import { Conversation, type Line } from './Dialogue';
import type { ModuleProps } from './types';

export function Choice({ project, node, runner, complete, auto, paused }: ModuleProps) {
  const choice = project.choices[node.content!];
  const half = node.targetDurationSec * 500;
  const lines = useMemo<Line[]>(() => [{
    id: choice.id, speaker: choice.speaker, pose: choice.pose, shot: choice.shot, side: 'right', text: choice.prompt, durationMs: half, replyMs: half,
    fx: 'nessuno', emote: 'nessuna', tone: 'normale', options: choice.options.map((o) => ({ ...o, reply: o.reply || ' ' })),
  }], [choice, half]);
  return <Conversation wear={runner.state.game.wear} project={project} layoutId={node.layout} lines={lines} fallback={node.fallback} counter={false} auto={auto} paused={paused} onPick={(id) => runner.choose(choice.id, id)} onDone={(outcome, effects) => complete(outcome, effects)} />;
}
