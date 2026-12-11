import type { Node, Project } from '../../schemas';

export function radioMusic(project: Project, node: Node, selected: string | null | undefined) {
  const { radio, scenes } = project.game.audio;
  if (node.type === 'radio') {
    return radio.find(station => station.music === selected)?.music ?? radio[0]?.music;
  }
  if (selected === null || radio.some(station => station.music === selected)) return selected;
  return node.music ?? scenes.drive;
}
