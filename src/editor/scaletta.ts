/** La scaletta a blocchi dello Studio: funzioni pure, usate dal pannello Scene e dai test. */
import type { Project } from '../../schemas';

/** Blocchi della scaletta: apertura, una tappa per missione, finale. Ogni blocco è una fila di scene consecutive. */
export function blocksOf(p: Project): { key: string; mission?: string; title: string; place: string; from: number; to: number; sec: number }[] {
  const seq = p.game.sequence, out: (ReturnType<typeof blocksOf>[number] & { kind: string })[] = [];
  const missionAt = seq.map((id) => p.nodes[id]?.mission);
  const first = missionAt.findIndex(Boolean), last = missionAt.reduce((k, m, i) => (m ? i : k), -1);
  seq.forEach((id, i) => {
    const n = p.nodes[id]; if (!n) return;
    const kind = n.mission ?? (first < 0 || i < first ? '@apertura' : i > last ? '@finale' : '@intermezzo');
    const prev = out.at(-1);
    if (prev && prev.kind === kind) { prev.to = i; prev.sec += n.targetDurationSec; return; }
    const m = p.game.missions.find((x) => x.id === n.mission);
    out.push({ kind, key: out.some((b) => b.key === kind) ? `${kind}#${i}` : kind, mission: n.mission, title: m ? m.title : kind === '@apertura' ? 'Apertura' : kind === '@finale' ? 'Finale' : 'Intermezzo', place: m?.place ?? '', from: i, to: i, sec: n.targetDurationSec });
  });
  return out;
}
/** Sposta un blocco intero (una tappa con tutte le sue scene) prima o dopo il blocco vicino; l'ordine delle missioni segue la scaletta. */
export function moveBlock(p: Project, from: number, dir: -1 | 1): Project {
  const blocks = blocksOf(p), a = blocks[from], b = blocks[from + dir]; if (!a || !b) return p;
  const seq = p.game.sequence, [first, second] = dir < 0 ? [b, a] : [a, b];
  const next = [...seq.slice(0, first.from), ...seq.slice(second.from, second.to + 1), ...seq.slice(first.from, first.to + 1), ...seq.slice(second.to + 1)];
  const order = [...new Set(next.map((id) => p.nodes[id]?.mission).filter((m): m is string => !!m))];
  const missions = [...p.game.missions].sort((x, y) => (order.indexOf(x.id) + 1 || 99) - (order.indexOf(y.id) + 1 || 99));
  return { ...p, game: { ...p.game, sequence: next, missions } };
}
