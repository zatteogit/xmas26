import { expect, it } from 'vitest';
import { buildProject } from '../../src/content/project';
import { END, nextNodeId } from '../../src/engine/graph';
import { storyLinks } from '../../src/editor/storyLinks';
import { readContent } from '../helpers';

const { project } = buildProject(readContent());

it('rappresenta sequenza, salti espliciti, esiti e recupero dei varchi', () => {
  const links = storyLinks(project);
  expect(links).toEqual(expect.arrayContaining([
    expect.objectContaining({ from: 'intro-varco', to: nextNodeId(project, 'intro-varco', ''), kind: 'sequence' }),
    expect.objectContaining({ from: 'copy-guida', to: 'strada-lavoro', kind: 'outcome' }),
    expect.objectContaining({ from: 'finale-varco', to: 'varco-chiuso', kind: 'gate' }),
    expect.objectContaining({ from: 'varco-chiuso', to: project.nodes['varco-chiuso'].next, kind: 'jump' }),
  ]));
  for (const node of Object.values(project.nodes).filter(node => node.type === 'end')) {
    expect(links.filter(link => link.from === node.id)).toEqual([
      { from: node.id, to: END, kind: 'sequence', label: 'Fine del gioco' },
    ]);
  }
});

it('mostra un riferimento interrotto e mantiene distinto l’esito di riserva', () => {
  const node = { ...project.nodes['copy-guida'], fallback: 'sfida', outcomes: { sfida: 'scena-mancante' } };
  const draft = { ...project, nodes: { ...project.nodes, [node.id]: node } };
  const exits = storyLinks(draft).filter(link => link.from === node.id);
  expect(exits).toContainEqual({ from: node.id, to: 'scena-mancante', kind: 'outcome', label: 'sfida · esito di riserva' });
  expect(exits).toContainEqual(expect.objectContaining({ to: nextNodeId(draft, node.id, ''), kind: 'sequence' }));
});
