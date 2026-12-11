import type { Project } from '../../schemas';
import { END, nextNodeId } from '../engine/graph';

export type StoryLink = { from: string; to: string; kind: 'sequence' | 'jump' | 'outcome' | 'gate'; label: string };

export function storyLinks(project: Project): StoryLink[] {
  return Object.values(project.nodes).flatMap((node): StoryLink[] => {
    if (node.type === 'end') return [{ from: node.id, to: END, kind: 'sequence', label: 'Fine del gioco' }];
    // L'esito senza diramazione usa la stessa risoluzione del motore.
    let unlisted = '';
    while (Object.hasOwn(node.outcomes, unlisted)) unlisted += ' ';
    const automatic = nextNodeId(project, node.id, unlisted);
    const links: StoryLink[] = [{
      from: node.id, to: automatic, kind: node.next ? 'jump' : 'sequence',
      label: node.next ? 'Poi vai a' : automatic === END ? 'Fine del gioco' : 'Scena successiva',
    }];
    for (const outcome of Object.keys(node.outcomes)) {
      links.push({ from: node.id, to: nextNodeId(project, node.id, outcome), kind: 'outcome',
        label: outcome + (outcome === node.fallback ? ' · esito di riserva' : '') });
    }
    if (node.skipIf.length) {
      links.push({ from: node.id, to: nextNodeId(project, node.id, node.fallback), kind: 'jump', label: 'Salto condizionale' });
    }
    if (node.requires.length && node.orElse) {
      links.push({ from: node.id, to: node.orElse, kind: 'gate', label: 'Se mancano i requisiti del varco' });
    }
    return links;
  });
}
