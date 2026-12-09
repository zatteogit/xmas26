import type { Effect, Node, Project } from '../../schemas';
import type { StoryRunner } from '../engine/runner';

/** Contratto di ogni modulo di gioco. `auto`: la scena deve concludersi da sola (Autoplay). */
export type ModuleProps = {
  project: Project; node: Node; runner: StoryRunner;
  /** Conclude QUESTA visita della scena. Chiamate ripetute o tardive vengono ignorate. */
  complete: (outcome?: string, effects?: Effect[]) => void;
  auto: boolean; paused: boolean; autopilot: boolean; muted: boolean;
};
