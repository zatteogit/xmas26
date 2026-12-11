import type { Music, Node, Project } from '../../schemas';

/** Copia pubblica (VITE_PUBLIC=1): i file audio «solo in sala» non ci sono, suona la musica di riserva. */
export const PUBLIC_COPY = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_PUBLIC === '1';

/** La musica che suona davvero: quella chiesta, oppure la sua riserva se il file non si può usare qui o manca. */
export function musicOf(project: Project, id: string | null | undefined, publicCopy = PUBLIC_COPY): Music | undefined {
  const seen = new Set<string>();
  let m = id ? project.music[id] : undefined;
  while (m && !seen.has(m.id) && m.asset && ((m.localOnly && publicCopy) || !project.manifest.assets[m.asset])) {
    seen.add(m.id);
    m = m.fallback ? project.music[m.fallback] : { ...m, asset: undefined };
  }
  return m;
}

export function radioMusic(project: Project, node: Node, selected: string | null | undefined) {
  const { radio, scenes } = project.game.audio;
  if (node.type === 'radio') {
    return radio.find(station => station.music === selected)?.music ?? radio[0]?.music;
  }
  if (selected === null || radio.some(station => station.music === selected)) return selected;
  return node.music ?? scenes.drive;
}

export function stationTitle(project: Project, station: Project['game']['audio']['radio'][number] | undefined) {
  if (!station) return undefined;
  if (PUBLIC_COPY && project.music[station.music]?.localOnly) return station.label;
  const resolved = musicOf(project, station.music);
  return resolved && resolved.id !== station.music ? resolved.name : station.label;
}
