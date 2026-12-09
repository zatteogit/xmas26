import type { Project } from '../../schemas';

export const END = '@end';

/** Prossima scena: diramazione esplicita, altrimenti la successiva nella sequenza. */
export function nextNodeId(p: Project, nodeId: string, outcome: string): string {
  const n = p.nodes[nodeId];
  if (!n || n.type === 'end') return END;
  const explicit = n.outcomes[outcome];
  if (explicit) return explicit;
  const i = p.game.sequence.indexOf(nodeId);
  return (i >= 0 && p.game.sequence[i + 1]) || END;
}
