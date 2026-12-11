import type { Project } from '../../schemas';

export const END = '@end';

/** Prossima scena: diramazione esplicita, poi «Poi vai a», altrimenti la successiva nella sequenza. */
export function nextNodeId(p: Project, nodeId: string, outcome: string): string {
  const n = p.nodes[nodeId];
  if (!n || n.type === 'end') return END;
  const explicit = n.outcomes[outcome];
  if (explicit) return explicit;
  if (n.next) return n.next;
  const i = p.game.sequence.indexOf(nodeId);
  return (i >= 0 && p.game.sequence[i + 1]) || END;
}

/** Un varco chiuso manda alla sua scena di recupero: chi punta a una scena con varco può finire anche lì. */
const gateOf = (p: Project, target: string): string[] => { const o = p.nodes[target]?.orElse; return o && p.nodes[o] && p.nodes[target].requires.length ? [target, o] : [target]; };
/** Tutte le scene in cui si può finire uscendo da questa (comprese le scene di recupero dei varchi). */
export const exitsOf = (p: Project, nodeId: string): string[] => {
  const n = p.nodes[nodeId]; if (!n) return [];
  const direct = [nextNodeId(p, nodeId, n.fallback), ...Object.keys(n.outcomes).map((o) => nextNodeId(p, nodeId, o))];
  // La scena di recupero non rimanda a sé stessa passando dal varco: da lì il varco è aperto.
  return [...new Set(direct.flatMap((t) => (p.nodes[t]?.orElse === nodeId ? [t] : gateOf(p, t))))];
};

/** Durata nominale da una scena fino alla fine, seguendo sempre l'outcome di fallback. `timeouts`: conta i timeout al posto delle durate. */
export function nominalFrom(p: Project, nodeId: string, timeouts = false): number {
  let sum = 0, cur = nodeId; const guard = new Set<string>();
  while (cur !== END && p.nodes[cur] && !guard.has(cur)) { guard.add(cur); const n = p.nodes[cur]; sum += timeouts ? n.timeoutSec ?? n.targetDurationSec : n.targetDurationSec; cur = nextNodeId(p, cur, n.fallback); }
  return sum;
}
/** Durate: percorso nominale, massimo (ogni timeout) e con tutte le deviazioni facoltative accettate. */
export function pathDurations(p: Project) {
  const start = p.game.sequence[0] ?? END;
  const memo = new Map<string, number>();
  const longest = (id: string, stack: Set<string>): number => {
    const n = p.nodes[id]; if (id === END || !n || stack.has(id)) return 0;
    if (memo.has(id)) return memo.get(id)!;
    stack.add(id); const rest = Math.max(0, ...exitsOf(p, id).map((t) => longest(t, stack))); stack.delete(id);
    const v = n.targetDurationSec + rest; memo.set(id, v); return v;
  };
  return { nominal: nominalFrom(p, start), max: nominalFrom(p, start, true), detours: longest(start, new Set()) };
}
/** Una deviazione facoltativa si offre solo se, accettandola, la partita finisce ancora entro il limite. */
export function detourFits(p: Project, elapsedSec: number, fromNode: string, outcome: string): boolean {
  const target = p.nodes[fromNode]?.outcomes[outcome]; const extra = target ? p.nodes[target] : undefined;
  if (!extra) return false;
  return elapsedSec + nominalFrom(p, fromNode) + extra.targetDurationSec <= p.game.budget.maxSec;
}
